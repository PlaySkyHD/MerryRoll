using System.Collections.Concurrent;
using System.Text.Json;
using MerryRoll.Domain;
using MerryRoll.Server.Content;
using MerryRoll.Server.Persistence;
using Microsoft.EntityFrameworkCore;

namespace MerryRoll.Server.Sessions;

public sealed record CommandEnvelope(Guid CommandId, int ExpectedVersion, GameCommand Command);

public sealed record CommandResult(bool Accepted, string? Error, string? Message, int Version);

public sealed record CreatedSession(string SessionId, string HostToken, string JoinCode, SessionKind Kind);

public sealed record SessionInfo(string SessionId, SessionKind Kind, Phase Phase, int Version, DateTime UpdatedAt);

public sealed record LoadedSession(string Id, SessionKind Kind, string JoinCode, GameState State);

public interface IViewPublisher
{
    Task PublishAsync(LoadedSession session);
}

public sealed class SessionException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

/// <summary>
/// Serializes commands per session, enforces roles and versions, stores snapshot + processed command
/// atomically, and publishes views only after the commit.
/// </summary>
public sealed class GameSessionService(
    IDbContextFactory<MerryRollDb> dbFactory,
    ContentLoader contentLoader,
    IRandom random,
    IClock clock,
    IViewPublisher publisher,
    ILogger<GameSessionService> logger)
{
    private readonly ConcurrentDictionary<string, SemaphoreSlim> _locks = new();
    private static readonly SemaphoreSlim CreateLock = new(1, 1);

    private SemaphoreSlim LockFor(string sessionId) => _locks.GetOrAdd(sessionId, _ => new SemaphoreSlim(1, 1));

    public async Task<SessionInfo?> GetMainAsync(CancellationToken ct = default)
    {
        await using var db = await dbFactory.CreateDbContextAsync(ct);
        var row = await db.Sessions.AsNoTracking()
            .Where(s => s.Kind == nameof(SessionKind.Main) && s.ArchivedAt == null)
            .OrderByDescending(s => s.CreatedAt).FirstOrDefaultAsync(ct);
        if (row is null) return null;
        var state = GameState.FromJson(row.StateJson);
        return new SessionInfo(row.Id, SessionKind.Main, state.Phase, row.Version, row.UpdatedAt);
    }

    public async Task<CreatedSession> CreateMainAsync(bool replaceExisting, CancellationToken ct = default)
    {
        await CreateLock.WaitAsync(ct);
        try
        {
            await using var db = await dbFactory.CreateDbContextAsync(ct);
            var active = await db.Sessions.Where(s => s.Kind == nameof(SessionKind.Main) && s.ArchivedAt == null).ToListAsync(ct);
            var running = active.Where(r => GameState.FromJson(r.StateJson).Phase is not (Phase.Lobby or Phase.Finished)).ToList();
            if (running.Count > 0 && !replaceExisting)
                throw new SessionException(nameof(ErrorCode.ActiveGameExists), "Es läuft bereits ein Spiel.");
            foreach (var r in active) r.ArchivedAt = DateTime.UtcNow;
            var created = NewRow(SessionKind.Main, GameState.NewLobby(GameRules.Default, missions: true), out var token);
            db.Sessions.Add(created);
            await db.SaveChangesAsync(ct);
            logger.LogInformation("Main session {SessionId} created (archived {Count})", created.Id, active.Count);
            return new CreatedSession(created.Id, token, created.JoinCode, SessionKind.Main);
        }
        finally { CreateLock.Release(); }
    }

    /// <summary>Trial run: separate row, fixed sample names, one stage, one gift each, starts immediately.</summary>
    public async Task<CreatedSession> CreateTrialAsync(CancellationToken ct = default)
    {
        var state = GameState.NewLobby(GameRules.Trial);
        var engine = new GameEngine(contentLoader.Load());
        state = engine.Apply(state, new StartGame(), Actor.Host, random, clock).State!;
        await using var db = await dbFactory.CreateDbContextAsync(ct);
        var row = NewRow(SessionKind.Trial, state, out var token);
        db.Sessions.Add(row);
        await db.SaveChangesAsync(ct);
        return new CreatedSession(row.Id, token, row.JoinCode, SessionKind.Trial);
    }

    private static SessionRow NewRow(SessionKind kind, GameState state, out string hostToken)
    {
        hostToken = Tokens.NewToken();
        var now = DateTime.UtcNow;
        return new SessionRow
        {
            Id = Guid.NewGuid().ToString("N"),
            Kind = kind.ToString(),
            JoinCode = Tokens.NewJoinCode(),
            HostTokenHash = Tokens.Hash(hostToken),
            Version = state.Version,
            StateJson = state.ToJson(),
            CreatedAt = now,
            UpdatedAt = now,
        };
    }

    public async Task<LoadedSession?> LoadAsync(string sessionId, CancellationToken ct = default)
    {
        await using var db = await dbFactory.CreateDbContextAsync(ct);
        var row = await db.Sessions.AsNoTracking().FirstOrDefaultAsync(s => s.Id == sessionId, ct);
        return row is null ? null : ToLoaded(row);
    }

    private static LoadedSession ToLoaded(SessionRow row) =>
        new(row.Id, Enum.Parse<SessionKind>(row.Kind), row.JoinCode, GameState.FromJson(row.StateJson));

    public async Task<bool> IsHostAsync(string sessionId, string? hostToken, CancellationToken ct = default)
    {
        await using var db = await dbFactory.CreateDbContextAsync(ct);
        var hash = await db.Sessions.AsNoTracking().Where(s => s.Id == sessionId).Select(s => s.HostTokenHash).FirstOrDefaultAsync(ct);
        return hash is not null && Tokens.Matches(hostToken, hash);
    }

    public async Task<int?> SeatForDeviceAsync(string sessionId, string? deviceToken, CancellationToken ct = default)
    {
        if (string.IsNullOrEmpty(deviceToken)) return null;
        var hash = Tokens.Hash(deviceToken);
        await using var db = await dbFactory.CreateDbContextAsync(ct);
        var device = await db.Devices.AsNoTracking().FirstOrDefaultAsync(d => d.SessionId == sessionId && d.DeviceTokenHash == hash, ct);
        return device?.Seat;
    }

    public async Task<(string SessionId, LoadedSession Session, HashSet<int> Taken)?> FindByJoinCodeAsync(string joinCode, CancellationToken ct = default)
    {
        var code = joinCode.Trim().ToUpperInvariant();
        await using var db = await dbFactory.CreateDbContextAsync(ct);
        var row = await db.Sessions.AsNoTracking()
            .Where(s => s.JoinCode == code && s.ArchivedAt == null).OrderByDescending(s => s.CreatedAt).FirstOrDefaultAsync(ct);
        if (row is null) return null;
        var taken = (await db.Devices.AsNoTracking().Where(d => d.SessionId == row.Id).Select(d => d.Seat).ToListAsync(ct)).ToHashSet();
        return (row.Id, ToLoaded(row), taken);
    }

    /// <summary>Binds a device to a free seat. A seat can only be held by one device until the host releases it.</summary>
    public async Task<(string SessionId, string DeviceToken)> ClaimSeatAsync(string joinCode, int seat, CancellationToken ct = default)
    {
        var found = await FindByJoinCodeAsync(joinCode, ct) ?? throw new SessionException(nameof(ErrorCode.NotFound), "Unbekannter Code.");
        var sessionId = found.SessionId;
        if (seat < 0 || seat >= found.Session.State.Rules.SeatCount) throw new SessionException(nameof(ErrorCode.InvalidPayload), "Unbekannter Platz.");
        var gate = LockFor(sessionId);
        await gate.WaitAsync(ct);
        try
        {
            await using var db = await dbFactory.CreateDbContextAsync(ct);
            if (await db.Devices.AnyAsync(d => d.SessionId == sessionId && d.Seat == seat, ct))
                throw new SessionException("SeatTaken", "Dieser Platz ist schon mit einem Handy verbunden. Die Spielleitung kann ihn freigeben.");
            var token = Tokens.NewToken();
            db.Devices.Add(new DeviceRow { SessionId = sessionId, Seat = seat, DeviceTokenHash = Tokens.Hash(token), ClaimedAt = DateTime.UtcNow });
            await db.SaveChangesAsync(ct);
            return (sessionId, token);
        }
        finally { gate.Release(); }
    }

    public async Task ReleaseSeatAsync(string sessionId, int seat, CancellationToken ct = default)
    {
        await using var db = await dbFactory.CreateDbContextAsync(ct);
        await db.Devices.Where(d => d.SessionId == sessionId && d.Seat == seat).ExecuteDeleteAsync(ct);
        if (await LoadAsync(sessionId, ct) is { } s) await publisher.PublishAsync(s);
    }

    public async Task<IReadOnlySet<int>> ClaimedSeatsAsync(string sessionId, CancellationToken ct = default)
    {
        await using var db = await dbFactory.CreateDbContextAsync(ct);
        return (await db.Devices.AsNoTracking().Where(d => d.SessionId == sessionId).Select(d => d.Seat).ToListAsync(ct)).ToHashSet();
    }

    public async Task<CommandResult> ExecuteAsync(string sessionId, CommandEnvelope envelope, Actor actor, CancellationToken ct = default)
    {
        var gate = LockFor(sessionId);
        await gate.WaitAsync(ct);
        try
        {
            await using var db = await dbFactory.CreateDbContextAsync(ct);
            var known = await db.ProcessedCommands.AsNoTracking()
                .FirstOrDefaultAsync(p => p.SessionId == sessionId && p.CommandId == envelope.CommandId, ct);
            if (known is not null) return JsonSerializer.Deserialize<CommandResult>(known.ResultJson, GameState.Json)!;

            var row = await db.Sessions.FirstOrDefaultAsync(s => s.Id == sessionId, ct)
                ?? throw new SessionException(nameof(ErrorCode.NotFound), "Unbekannte Sitzung.");
            if (row.ArchivedAt is not null) return new CommandResult(false, nameof(ErrorCode.WrongPhase), "Dieses Spiel wurde ersetzt.", row.Version);

            CommandResult result;
            GameState? next = null;
            if (!envelope.Command.SkipsVersionCheck && envelope.ExpectedVersion != row.Version)
            {
                result = new CommandResult(false, nameof(ErrorCode.StaleVersion), "Der Spielstand hat sich geändert.", row.Version);
            }
            else
            {
                var state = GameState.FromJson(row.StateJson);
                var engine = new GameEngine(state.Phase == Phase.Lobby ? contentLoader.Load() : ContentLibrary.Empty);
                var applied = engine.Apply(state, envelope.Command, actor, random, clock);
                if (applied.Accepted)
                {
                    next = applied.State!;
                    row.StateJson = next.ToJson();
                    row.Version = next.Version;
                    row.UpdatedAt = DateTime.UtcNow;
                    result = new CommandResult(true, null, null, next.Version);
                }
                else
                {
                    result = new CommandResult(false, applied.Error.ToString(), applied.Message, row.Version);
                }
            }

            db.ProcessedCommands.Add(new ProcessedCommandRow
            {
                SessionId = sessionId,
                CommandId = envelope.CommandId,
                ResultJson = JsonSerializer.Serialize(result, GameState.Json),
                CreatedAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync(ct); // snapshot + processed command in one transaction

            if (!result.Accepted)
                logger.LogInformation("Command {Type} rejected: {Error}", envelope.Command.GetType().Name, result.Error);
            if (next is not null)
                await publisher.PublishAsync(new LoadedSession(row.Id, Enum.Parse<SessionKind>(row.Kind), row.JoinCode, next));
            return result;
        }
        finally { gate.Release(); }
    }
}
