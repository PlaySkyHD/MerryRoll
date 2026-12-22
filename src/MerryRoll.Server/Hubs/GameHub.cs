using System.Collections.Concurrent;
using MerryRoll.Domain;
using MerryRoll.Server.Sessions;
using Microsoft.AspNetCore.SignalR;

namespace MerryRoll.Server.Hubs;

/// <summary>Tracks which seats currently have a connected controller (in memory only).</summary>
public sealed class ConnectionTracker
{
    private readonly ConcurrentDictionary<string, (string SessionId, int Seat)> _controllers = new();

    public void Add(string connectionId, string sessionId, int seat) => _controllers[connectionId] = (sessionId, seat);

    public (string SessionId, int Seat)? Remove(string connectionId) =>
        _controllers.TryRemove(connectionId, out var v) ? v : null;

    public IReadOnlySet<int> ConnectedSeats(string sessionId) =>
        _controllers.Values.Where(v => v.SessionId == sessionId).Select(v => v.Seat).ToHashSet();
}

public sealed class HubViewPublisher(IHubContext<GameHub> hub, ConnectionTracker tracker, IClock clock) : IViewPublisher
{
    public static string BoardGroup(string sessionId) => $"board:{sessionId}";
    public static string SeatGroup(string sessionId, int seat) => $"seat:{sessionId}:{seat}";

    public async Task PublishAsync(LoadedSession s)
    {
        var board = ViewProjector.Board(s.State, s.Id, s.Kind, s.JoinCode, clock.NowMs, tracker.ConnectedSeats(s.Id));
        await hub.Clients.Group(BoardGroup(s.Id)).SendAsync("Board", board);
        foreach (var p in s.State.Players)
            await hub.Clients.Group(SeatGroup(s.Id, p.Seat)).SendAsync("Player", ViewProjector.Player(s.State, s.Id, p.Seat));
    }
}

public sealed record AttachResult(bool Ok, string? Error, int? Seat);

/// <summary>
/// Board (host) and controllers attach with their token; commands go through <see cref="Send"/>.
/// Role is taken from the connection, never from the payload.
/// </summary>
public sealed class GameHub(GameSessionService sessions, ConnectionTracker tracker, IClock clock, ILogger<GameHub> logger) : Hub
{
    private const string SessionKey = "sessionId";
    private const string HostKey = "isHost";
    private const string SeatKey = "seat";
    private const string ShotsKey = "shots";

    public async Task<AttachResult> AttachBoard(string sessionId, string hostToken)
    {
        if (!await sessions.IsHostAsync(sessionId, hostToken)) return new AttachResult(false, nameof(ErrorCode.Forbidden), null);
        Context.Items[SessionKey] = sessionId;
        Context.Items[HostKey] = true;
        await Groups.AddToGroupAsync(Context.ConnectionId, HubViewPublisher.BoardGroup(sessionId));
        var s = await sessions.LoadAsync(sessionId);
        if (s is not null)
            await Clients.Caller.SendAsync("Board", ViewProjector.Board(s.State, s.Id, s.Kind, s.JoinCode, clock.NowMs, tracker.ConnectedSeats(s.Id)));
        return new AttachResult(true, null, null);
    }

    public async Task<AttachResult> AttachController(string sessionId, string deviceToken)
    {
        var seat = await sessions.SeatForDeviceAsync(sessionId, deviceToken);
        if (seat is null) return new AttachResult(false, nameof(ErrorCode.Forbidden), null);
        Context.Items[SessionKey] = sessionId;
        Context.Items[SeatKey] = seat.Value;
        tracker.Add(Context.ConnectionId, sessionId, seat.Value);
        await Groups.AddToGroupAsync(Context.ConnectionId, HubViewPublisher.SeatGroup(sessionId, seat.Value));
        var s = await sessions.LoadAsync(sessionId);
        if (s is not null)
        {
            await Clients.Caller.SendAsync("Player", ViewProjector.Player(s.State, s.Id, seat.Value));
            await BroadcastBoard(s);
        }
        return new AttachResult(true, null, seat);
    }

    public async Task<CommandResult> Send(CommandEnvelope envelope)
    {
        if (Context.Items[SessionKey] is not string sessionId)
            return new CommandResult(false, nameof(ErrorCode.Forbidden), "Nicht verbunden.", 0);
        var actor = Context.Items[HostKey] is true
            ? Actor.Host
            : Context.Items[SeatKey] is int seat ? Actor.ForSeat(seat) : null;
        if (actor is null) return new CommandResult(false, nameof(ErrorCode.Forbidden), "Nicht verbunden.", 0);
        if (envelope.Command is null) return new CommandResult(false, nameof(ErrorCode.InvalidPayload), "Befehl fehlt.", 0);
        try
        {
            return await sessions.ExecuteAsync(sessionId, envelope, actor);
        }
        catch (SessionException ex)
        {
            return new CommandResult(false, ex.Code, ex.Message, 0);
        }
    }

    /// <summary>
    /// Ephemeral relay of a duelist's shot to the board, for the live replay (TU-33). No game state: points come only
    /// from <see cref="Send"/>. Anything unexpected is dropped silently; the content is never logged.
    /// </summary>
    public async Task<bool> ShareShot(SkillShot? shot)
    {
        if (Context.Items[SessionKey] is not string sessionId || Context.Items[SeatKey] is not int seat) return false;
        if (Context.Items[ShotsKey] is not ShotLimiter limiter) Context.Items[ShotsKey] = limiter = new ShotLimiter();
        if (!limiter.Allow(clock.NowMs) || !SkillShot.IsWellFormed(shot)) return false;
        if (await sessions.LoadAsync(sessionId) is not { } s || !shot!.Fits(s.State, seat)) return false;
        await Clients.Group(HubViewPublisher.BoardGroup(sessionId))
            .SendAsync("Shot", new SkillShotView(shot.V, seat, shot.TaskId!, shot.Game!, shot.Round, shot.Attempt, shot.Step, shot.Input!));
        return true;
    }

    /// <summary>Host-only: secret of one seat for the protected hand-over screen.</summary>
    public async Task<HostSecretView?> RequestSecret(int seat)
    {
        if (Context.Items[HostKey] is not true || Context.Items[SessionKey] is not string sessionId) return null;
        var s = await sessions.LoadAsync(sessionId);
        if (s is null || seat < 0 || seat >= s.State.Players.Count) return null;
        logger.LogInformation("Host requested hand-over view for seat {Seat}", seat);
        return ViewProjector.Secret(s.State, seat);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        if (tracker.Remove(Context.ConnectionId) is { } c && await sessions.LoadAsync(c.SessionId) is { } s)
            await BroadcastBoard(s);
        await base.OnDisconnectedAsync(exception);
    }

    private Task BroadcastBoard(LoadedSession s) =>
        Clients.Group(HubViewPublisher.BoardGroup(s.Id))
            .SendAsync("Board", ViewProjector.Board(s.State, s.Id, s.Kind, s.JoinCode, clock.NowMs, tracker.ConnectedSeats(s.Id)));
}
