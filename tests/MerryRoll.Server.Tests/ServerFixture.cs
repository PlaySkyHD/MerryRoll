using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using MerryRoll.Domain;
using MerryRoll.Server.Sessions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;

namespace MerryRoll.Server.Tests;

/// <summary>Starts the real server against a real SQLite file in a temp directory.</summary>
public sealed class TestApp : WebApplicationFactory<Program>
{
    public string DataDir { get; }
    public ScriptedDice Dice { get; } = new();

    public TestApp(string? dataDir = null)
    {
        DataDir = dataDir ?? Path.Combine(Path.GetTempPath(), "merryroll-tests", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(DataDir);
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("MERRYROLL_DATA_DIR", DataDir);
        builder.ConfigureServices(s =>
        {
            s.AddSingleton<IRandom>(Dice);
        });
    }

    public static readonly JsonSerializerOptions Json = CreateJson();

    private static JsonSerializerOptions CreateJson()
    {
        var o = new JsonSerializerOptions(JsonSerializerDefaults.Web) { AllowOutOfOrderMetadataProperties = true };
        o.Converters.Add(new JsonStringEnumConverter());
        return o;
    }

    public async Task<CreatedSession> NewGameAsync(bool replace = false)
    {
        var res = await CreateClient().PostAsJsonAsync("/api/sessions", new { replaceExisting = replace });
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<CreatedSession>(Json))!;
    }

    public async Task<HubConnection> ConnectAsync()
    {
        var conn = new HubConnectionBuilder()
            .WithUrl(new Uri(Server.BaseAddress, "/hub"), o =>
            {
                o.Transports = HttpTransportType.LongPolling;
                o.HttpMessageHandlerFactory = _ => Server.CreateHandler();
            })
            .AddJsonProtocol(o =>
            {
                o.PayloadSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
                o.PayloadSerializerOptions.AllowOutOfOrderMetadataProperties = true;
                o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter());
            })
            .Build();
        await conn.StartAsync();
        return conn;
    }

    public async Task<HostClient> HostAsync(CreatedSession s)
    {
        var conn = await ConnectAsync();
        var host = new HostClient(conn, s.SessionId);
        var attach = await conn.InvokeAsync<AttachResult>("AttachBoard", s.SessionId, s.HostToken);
        Assert.True(attach.Ok);
        await host.WaitForBoardAsync(_ => true);
        return host;
    }

    public async Task<PlayerClient> ControllerAsync(CreatedSession s, int seat)
    {
        var res = await CreateClient().PostAsJsonAsync("/api/join", new { code = s.JoinCode, seat });
        res.EnsureSuccessStatusCode();
        var join = (await res.Content.ReadFromJsonAsync<JsonElement>(Json));
        var conn = await ConnectAsync();
        var pc = new PlayerClient(conn, seat);
        var attach = await conn.InvokeAsync<AttachResult>("AttachController", s.SessionId, join.GetProperty("deviceToken").GetString());
        Assert.True(attach.Ok);
        return pc;
    }
}

public sealed record AttachResult(bool Ok, string? Error, int? Seat);

public sealed class ScriptedDice : IRandom
{
    private readonly Queue<int> _dice = new();
    private readonly Random _r = new(7);
    public void Queue(params int[] v) { lock (_dice) foreach (var x in v) _dice.Enqueue(x); }
    public int RollDie() { lock (_dice) return _dice.Count > 0 ? _dice.Dequeue() : _r.Next(1, 7); }
    public int Next(int maxExclusive) { lock (_dice) return _r.Next(maxExclusive); }
}

public abstract class ClientBase(HubConnection conn)
{
    public HubConnection Connection { get; } = conn;

    public Task<CommandResult> SendAsync(GameCommand cmd, int version, Guid? id = null) =>
        Connection.InvokeAsync<CommandResult>("Send", new CommandEnvelope(id ?? Guid.NewGuid(), version, cmd));
}

public sealed class HostClient : ClientBase
{
    private readonly object _gate = new();
    private JsonElement? _latest;
    public string SessionId { get; }
    public List<string> RawBoards { get; } = [];

    public HostClient(HubConnection conn, string sessionId) : base(conn)
    {
        SessionId = sessionId;
        conn.On<JsonElement>("Board", b => { lock (_gate) { _latest = b; RawBoards.Add(b.GetRawText()); } });
    }

    public JsonElement Board { get { lock (_gate) return _latest!.Value; } }
    public int Version => Board.GetProperty("version").GetInt32();

    public async Task<JsonElement> WaitForBoardAsync(Func<JsonElement, bool> predicate, int timeoutMs = 5000)
    {
        var until = DateTime.UtcNow.AddMilliseconds(timeoutMs);
        while (DateTime.UtcNow < until)
        {
            lock (_gate) if (_latest is { } b && predicate(b)) return b;
            await Task.Delay(20);
        }
        throw new TimeoutException("Board view not received");
    }

    public async Task<CommandResult> DoAsync(GameCommand cmd)
    {
        var r = await SendAsync(cmd, Version);
        Assert.True(r.Accepted, $"{cmd} rejected: {r.Error} {r.Message}");
        await WaitForBoardAsync(b => b.GetProperty("version").GetInt32() >= r.Version);
        return r;
    }
}

public sealed class PlayerClient : ClientBase
{
    private JsonElement? _latest;
    public int Seat { get; }
    public List<string> RawViews { get; } = [];

    public PlayerClient(HubConnection conn, int seat) : base(conn)
    {
        Seat = seat;
        conn.On<JsonElement>("Player", v => { lock (RawViews) { _latest = v; RawViews.Add(v.GetRawText()); } });
    }

    public JsonElement? View { get { lock (RawViews) return _latest; } }
}
