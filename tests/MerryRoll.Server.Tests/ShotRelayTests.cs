using System.Net.Http.Json;
using System.Text.Json;
using MerryRoll.Domain;
using MerryRoll.Server.Hubs;
using MerryRoll.Server.Sessions;
using Microsoft.AspNetCore.SignalR.Client;

namespace MerryRoll.Server.Tests;

/// <summary>TU-33: shots of a skill duel are relayed to the board only, never stored, never trusted.</summary>
public class ShotRelayTests
{
    private sealed record Duel(CreatedSession Session, HostClient Host, PlayerClient A, PlayerClient B, PlayerClient Watcher, string TaskId, List<JsonElement> Shots)
    {
        public int Round => Host.Board.GetProperty("minigame").GetProperty("duel").GetProperty("round").GetInt32();

        public object Shot(string? taskId = null, string game = "targetThrow", int? round = null, int attempt = 0, int step = 0, int v = 1, object? input = null) =>
            new { v, taskId = taskId ?? TaskId, game, round = round ?? Round, attempt, step, input = input ?? new[] { 0.0123456789012345, -0.36, 150.5 } };

        public static Task<bool> ShareAsync(ClientBase client, object shot) => client.Connection.InvokeAsync<bool>("ShareShot", shot);
    }

    private static async Task<Duel> OpenDuelAsync(TestApp app, bool start = true)
    {
        var res = await app.CreateClient().PostAsync("/api/sessions/trial", null);
        var s = (await res.Content.ReadFromJsonAsync<CreatedSession>(TestApp.Json))!;
        var host = await app.HostAsync(s);
        for (var i = 0; i < 5; i++)
        {
            app.Dice.Queue(1);
            var turnId = host.Board.GetProperty("turnId").GetString()!;
            await host.DoAsync(new Roll(turnId));
            var kind = host.Board.GetProperty("fieldCard").GetProperty("kind").GetString();
            await host.DoAsync(new ResolveField(turnId, kind is "Star" or "Snow" ? FieldOutcome.Done : FieldOutcome.Skip));
        }
        var mg = host.Board.GetProperty("minigame");
        Assert.Equal("TargetThrow", mg.GetProperty("format").GetString());
        var taskId = mg.GetProperty("taskId").GetString()!;
        var seats = mg.GetProperty("duel").GetProperty("seats").EnumerateArray().Select(x => x.GetInt32()).ToArray();
        var watcher = Enumerable.Range(0, 5).First(x => !seats.Contains(x));
        var shots = new List<JsonElement>();
        host.Connection.On<JsonElement>("Shot", x => { lock (shots) shots.Add(x); });
        var duel = new Duel(s, host, await app.ControllerAsync(s, seats[0]), await app.ControllerAsync(s, seats[1]), await app.ControllerAsync(s, watcher), taskId, shots);
        await host.DoAsync(new OpenMinigameInput(taskId));
        if (start) await host.DoAsync(new StartDuelRound(taskId));
        return duel;
    }

    private static async Task<JsonElement> ReceivedAsync(Duel d, int count = 1)
    {
        for (var i = 0; i < 200; i++)
        {
            lock (d.Shots) if (d.Shots.Count >= count) return d.Shots[count - 1];
            await Task.Delay(20);
        }
        throw new TimeoutException("Shot not received");
    }

    [Fact]
    public async Task Shot_reaches_only_the_board_with_the_seat_of_the_connection_and_exact_numbers()
    {
        await using var app = new TestApp();
        var d = await OpenDuelAsync(app);
        var leaked = 0;
        foreach (var p in new[] { d.A, d.B, d.Watcher }) p.Connection.On<JsonElement>("Shot", _ => Interlocked.Increment(ref leaked));
        var version = d.Host.Version;
        var boards = d.Host.RawBoards.Count;

        // A forged seat in the payload is ignored.
        double[] input = [0.1 + 0.2, -1.0 / 3, 1e-7];
        Assert.True(await Duel.ShareAsync(d.B, new { v = 1, taskId = d.TaskId, game = "targetThrow", round = d.Round, attempt = 1, step = 0, input, seat = d.A.Seat }));
        var shot = await ReceivedAsync(d);
        Assert.Equal(d.B.Seat, shot.GetProperty("seat").GetInt32());
        Assert.Equal(input, shot.GetProperty("input").EnumerateArray().Select(x => x.GetDouble()));
        Assert.Equal((1, 0, "targetThrow", d.TaskId), (shot.GetProperty("attempt").GetInt32(), shot.GetProperty("step").GetInt32(), shot.GetProperty("game").GetString(), shot.GetProperty("taskId").GetString()));
        Assert.Equal(["v", "seat", "taskId", "game", "round", "attempt", "step", "input"], shot.EnumerateObject().Select(x => x.Name));

        await Task.Delay(150);
        Assert.Equal(0, leaked);
        // No game state behind it: no new version, no new view.
        Assert.Equal((version, boards), (d.Host.Version, d.Host.RawBoards.Count));
    }

    [Fact]
    public async Task Strangers_host_and_spectators_are_rejected()
    {
        await using var app = new TestApp();
        var d = await OpenDuelAsync(app);
        await using var stranger = await app.ConnectAsync();
        Assert.False(await stranger.InvokeAsync<bool>("ShareShot", d.Shot()));
        Assert.False(await Duel.ShareAsync(d.Watcher, d.Shot()));
        Assert.False(await Duel.ShareAsync(d.Host, d.Shot()));
        await Task.Delay(100);
        Assert.Empty(d.Shots);
    }

    [Fact]
    public async Task Wrong_context_is_rejected()
    {
        await using var app = new TestApp();
        var d = await OpenDuelAsync(app);
        foreach (var bad in new[]
        {
            d.Shot(taskId: "mg9"), d.Shot(round: d.Round + 1), d.Shot(round: 0), d.Shot(attempt: 3), d.Shot(attempt: -1),
            d.Shot(game: "cookieFlick", input: new[] { 1.0, 2.0 }),
        })
            Assert.False(await Duel.ShareAsync(d.A, bad));
        await Task.Delay(100);
        Assert.Empty(d.Shots);
    }

    [Fact]
    public async Task Closed_round_and_finished_duelist_are_rejected()
    {
        await using var app = new TestApp();
        var d = await OpenDuelAsync(app, start: false);
        Assert.False(await Duel.ShareAsync(d.A, d.Shot(round: 0)));
        await d.Host.DoAsync(new StartDuelRound(d.TaskId));
        Assert.True((await d.A.SendAsync(new SubmitSkillResult(d.TaskId, d.Round, d.A.Seat, 18, [10, 5, 3]), 0)).Accepted);
        Assert.False(await Duel.ShareAsync(d.A, d.Shot()));
        Assert.True(await Duel.ShareAsync(d.B, d.Shot()));
        // A restarted round has a new number: shots of the old one are late.
        var old = d.Round;
        await d.Host.WaitForBoardAsync(b => b.GetProperty("minigame").GetProperty("duel").GetProperty("submitted").EnumerateArray().Any(x => x.GetBoolean()));
        await d.Host.DoAsync(new ReplayDuelRound(d.TaskId));
        Assert.False(await Duel.ShareAsync(d.B, d.Shot(round: old)));
        Assert.True(await Duel.ShareAsync(d.B, d.Shot()));
    }

    [Fact]
    public async Task Malformed_payload_neither_passes_nor_breaks_the_connection()
    {
        await using var app = new TestApp();
        var d = await OpenDuelAsync(app);
        foreach (var bad in new object?[] { null, "x", d.Shot(input: "NaN"), d.Shot(input: new object[] { "NaN", 1, 2 }), d.Shot(input: new double?[] { null, 1, 2 }), d.Shot(input: new double[3000]) })
        {
            try { Assert.False(await d.A.Connection.InvokeAsync<bool>("ShareShot", bad)); }
            catch (Microsoft.AspNetCore.SignalR.HubException) { /* refused while binding */ }
        }
        Assert.True(await Duel.ShareAsync(d.A, d.Shot()));
        Assert.True((await d.A.SendAsync(new SubmitSkillProgress(d.TaskId, d.Round, d.A.Seat, 10, [10]), 0)).Accepted);
        await ReceivedAsync(d);
        Assert.Single(d.Shots);
    }

    [Fact]
    public async Task A_flood_is_cut_off_but_commands_still_count()
    {
        await using var app = new TestApp();
        var d = await OpenDuelAsync(app);
        var accepted = 0;
        for (var i = 0; i < 40; i++) if (await Duel.ShareAsync(d.A, d.Shot())) accepted++;
        Assert.InRange(accepted, 1, 2 * ShotLimiter.Burst);
        Assert.True((await d.A.SendAsync(new SubmitSkillProgress(d.TaskId, d.Round, d.A.Seat, 10, [10]), 0)).Accepted);
    }

    [Theory]
    [InlineData("targetThrow", 3, 0, true)]
    [InlineData("targetThrow", 2, 0, false)]
    [InlineData("targetThrow", 3, 1, false)]
    [InlineData("cookieFlick", 2, 0, true)]
    [InlineData("baublePong", 2, 0, true)]
    [InlineData("baublePong", 3, 0, false)]
    [InlineData("sledGolf", 2, 3, true)]
    [InlineData("sledGolf", 2, 4, false)]
    [InlineData("chess", 2, 0, false)]
    [InlineData("sledGolf", 0, 0, false)]
    [InlineData("sledGolf", 500, 0, false)]
    public void Shape_is_fixed_per_game(string game, int numbers, int step, bool ok) =>
        Assert.Equal(ok, SkillShot.IsWellFormed(new SkillShot(1, "mg1", game, 1, 0, step, new double[numbers])));

    [Fact]
    public void Numbers_must_be_finite_and_small()
    {
        static bool Ok(double x, int v = 1, string? task = "mg1") => SkillShot.IsWellFormed(new SkillShot(v, task, "sledGolf", 1, 0, 0, [x, 1]));
        Assert.True(Ok(-94.5));
        Assert.False(Ok(double.NaN));
        Assert.False(Ok(double.PositiveInfinity));
        Assert.False(Ok(double.NegativeInfinity));
        Assert.False(Ok(1e9));
        Assert.False(Ok(1, v: 2));
        Assert.False(Ok(1, task: null));
        Assert.False(Ok(1, task: new string('x', 100)));
        Assert.False(SkillShot.IsWellFormed(null));
        Assert.False(SkillShot.IsWellFormed(new SkillShot(1, "mg1", "sledGolf", 1, 0, 0, null)));
    }

    [Fact]
    public void Limiter_recovers_after_its_window()
    {
        var l = new ShotLimiter();
        for (var i = 0; i < ShotLimiter.Burst; i++) Assert.True(l.Allow(1000));
        Assert.False(l.Allow(1000));
        Assert.True(l.Allow(1000 + ShotLimiter.WindowMs));
    }
}
