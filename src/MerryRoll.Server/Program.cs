using System.Text.Json;
using System.Text.Json.Serialization;
using MerryRoll.Domain;
using MerryRoll.Server.Content;
using MerryRoll.Server.Hubs;
using MerryRoll.Server.Operations;
using MerryRoll.Server.Persistence;
using MerryRoll.Server.Sessions;
using Microsoft.EntityFrameworkCore;
using QRCoder;

var webDir = Environment.GetEnvironmentVariable("MERRYROLL_WEB_DIR");
var builder = WebApplication.CreateBuilder(new WebApplicationOptions
{
    Args = args,
    WebRootPath = string.IsNullOrEmpty(webDir) ? null : Path.GetFullPath(webDir),
});

var dataDir = builder.Configuration["MERRYROLL_DATA_DIR"] ?? Path.Combine(builder.Environment.ContentRootPath, "data");
Directory.CreateDirectory(dataDir);
var contentDir = builder.Configuration["MERRYROLL_CONTENT_DIR"] ?? FindContentDir(builder.Environment.ContentRootPath);
var publicUrl = builder.Configuration["MERRYROLL_PUBLIC_URL"];
var listenUrls = builder.Configuration["urls"];

// Safari runs plain http pages much slower, so the board can also be opened over https.
var secureUrl = builder.Configuration["MERRYROLL_SECURE_URL"]?.TrimEnd('/');
var tlsProblem = "no secure address configured";
if (Uri.TryCreate(secureUrl, UriKind.Absolute, out var secure) && secure.Scheme == "https" && !string.IsNullOrEmpty(listenUrls)
    && SecureEndpoint.TryLoad(builder.Configuration["MERRYROLL_TLS_DIR"], DateTimeOffset.UtcNow, out var tlsChain, out tlsProblem))
{
    builder.WebHost.UseUrls([.. listenUrls.Split(';', StringSplitOptions.RemoveEmptyEntries), $"https://+:{secure.Port}"]);
    builder.WebHost.ConfigureKestrel(k => k.ConfigureHttpsDefaults(h =>
    {
        h.ServerCertificate = tlsChain[0];
        h.ServerCertificateChain = tlsChain;
    }));
}
else secureUrl = null;

builder.Services.AddDbContextFactory<MerryRollDb>(o => o.UseSqlite($"Data Source={Path.Combine(dataDir, "merryroll.db")}"));
builder.Services.AddSingleton(sp => new ContentLoader(contentDir, sp.GetRequiredService<ILogger<ContentLoader>>()));
builder.Services.AddSingleton<IRandom, SystemRandom>();
builder.Services.AddSingleton<IClock, SystemClock>();
builder.Services.AddSingleton<ConnectionTracker>();
builder.Services.AddSingleton<IViewPublisher, HubViewPublisher>();
builder.Services.AddSingleton<GameSessionService>();
builder.Services.ConfigureHttpJsonOptions(o => ConfigureJson(o.SerializerOptions));
builder.Services.AddSignalR().AddJsonProtocol(o => ConfigureJson(o.PayloadSerializerOptions));
builder.Services.AddHealthChecks();
var backupDir = Path.Combine(dataDir, "backups");
builder.Services.AddSingleton(sp => new BackupService(
    sp.GetRequiredService<IDbContextFactory<MerryRollDb>>(), backupDir, sp.GetRequiredService<ILogger<BackupService>>()));
builder.Services.AddHostedService(sp => sp.GetRequiredService<BackupService>());

var app = builder.Build();

await using (var scope = app.Services.CreateAsyncScope())
{
    var db = await scope.ServiceProvider.GetRequiredService<IDbContextFactory<MerryRollDb>>().CreateDbContextAsync();
    await db.Database.EnsureCreatedAsync();
    await db.Database.ExecuteSqlRawAsync("PRAGMA journal_mode=WAL;");
}
app.Logger.LogInformation("Data directory {DataDir}, content directory {ContentDir}", dataDir, contentDir);

if (secureUrl is null) app.Logger.LogInformation("Serving http only: {Reason}", tlsProblem);

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/health", async (IDbContextFactory<MerryRollDb> f) =>
{
    await using var db = await f.CreateDbContextAsync();
    return await db.Database.CanConnectAsync() ? Results.Ok(new { status = "ok" }) : Results.StatusCode(503);
});

var api = app.MapGroup("/api");

api.MapGet("/secure-address", () => Results.Ok(new { url = secureUrl }));

api.MapGet("/sessions/main", async (GameSessionService s) =>
    await s.GetMainAsync() is { } info ? Results.Ok(info) : Results.NotFound());

api.MapPost("/sessions", async (NewSessionRequest req, GameSessionService s) =>
{
    try { return Results.Ok(await s.CreateMainAsync(req.ReplaceExisting)); }
    catch (SessionException ex) { return Results.Conflict(new { error = ex.Code, message = ex.Message }); }
});

api.MapPost("/sessions/trial", async (GameSessionService s) => Results.Ok(await s.CreateTrialAsync()));

api.MapGet("/sessions/{id}/join-info", async (string id, HttpRequest http, GameSessionService s) =>
{
    if (!await s.IsHostAsync(id, http.Headers["X-Host-Token"])) return Results.StatusCode(403);
    var session = await s.LoadAsync(id);
    if (session is null) return Results.NotFound();
    var baseUrl = LanAddress.BaseUrl(http, publicUrl, listenUrls);
    var joinUrl = $"{baseUrl}/play?code={session.JoinCode}";
    using var qr = QRCodeGenerator.GenerateQrCode(joinUrl, QRCodeGenerator.ECCLevel.M);
    var svg = new SvgQRCode(qr).GetGraphic(8);
    return Results.Ok(new
    {
        joinUrl,
        shortUrl = $"{baseUrl.Replace("http://", "")}/play",
        joinCode = session.JoinCode,
        qrSvg = svg,
        claimedSeats = await s.ClaimedSeatsAsync(id),
        isLocalhost = joinUrl.Contains("localhost") || joinUrl.Contains("127.0.0.1"),
    });
});

api.MapPost("/sessions/{id}/seats/{seat:int}/release", async (string id, int seat, HttpRequest http, GameSessionService s) =>
{
    if (!await s.IsHostAsync(id, http.Headers["X-Host-Token"])) return Results.StatusCode(403);
    await s.ReleaseSeatAsync(id, seat);
    return Results.NoContent();
});

api.MapGet("/join/{code}", async (string code, GameSessionService s) =>
{
    if (await s.FindByJoinCodeAsync(code) is not { } found) return Results.NotFound(new { error = "NotFound", message = "Unbekannter Code." });
    return Results.Ok(new
    {
        sessionId = found.SessionId,
        seats = found.Session.State.Players.Select(p => new
        {
            seat = p.Seat,
            name = p.Name,
            figure = ViewProjector.FigureId(p.Figure),
            taken = found.Taken.Contains(p.Seat),
        }),
    });
});

api.MapPost("/join", async (JoinRequest req, GameSessionService s) =>
{
    try
    {
        var (sessionId, token) = await s.ClaimSeatAsync(req.Code, req.Seat);
        return Results.Ok(new { sessionId, deviceToken = token, seat = req.Seat });
    }
    catch (SessionException ex)
    {
        return ex.Code == "SeatTaken"
            ? Results.Conflict(new { error = ex.Code, message = ex.Message })
            : Results.BadRequest(new { error = ex.Code, message = ex.Message });
    }
});

app.MapHub<GameHub>("/hub");
app.MapFallbackToFile("index.html");

app.Run();

static void ConfigureJson(JsonSerializerOptions o)
{
    o.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    o.AllowOutOfOrderMetadataProperties = true;
    o.Converters.Add(new JsonStringEnumConverter());
}

static string FindContentDir(string start)
{
    for (var dir = new DirectoryInfo(start); dir is not null; dir = dir.Parent)
    {
        var candidate = Path.Combine(dir.FullName, "content");
        if (Directory.Exists(Path.Combine(candidate, "default"))) return candidate;
    }
    return Path.Combine(start, "content");
}

public sealed record NewSessionRequest(bool ReplaceExisting);
public sealed record JoinRequest(string Code, int Seat);

public partial class Program;
