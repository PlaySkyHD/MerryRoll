namespace MerryRoll.Domain;

// View DTOs mirrored by web/src/types/views.ts. Serialized as camelCase JSON, enums as strings,
// figures as lowercase ids. BoardView never contains secrets (votes, missions, pantomime terms,
// estimate tips before reveal).

public enum SessionKind { Main, Trial }

public sealed record BoardField(int Index, FieldKind Kind);

public sealed record PlayerSummary(int Seat, string Name, string Figure, int Position, int Stars, int GiftsOpened, int GiftsTotal, bool Connected);

public sealed record LastRollView(string TurnId, int Seat, int Value, int From, int To, bool IsBonus);

/// <param name="Answer">Solution of a trivia question. The iPad hides it until the host taps „Lösung zeigen“.</param>
public sealed record FieldCardView(
    string TurnId, FieldKind Kind, string? CardId, string? Text, string? Answer, string? Alternative,
    string? SnowEffect, IReadOnlyList<Award> Awards);

public sealed record MinigameTimerView(int DurationSeconds, int RemainingSeconds, bool Running);

public sealed record SeatValue(int Seat, long Value, long Distance);
public sealed record SeatCount(int Seat, int Count);

public sealed record MinigameReveal(
    IReadOnlyList<SeatValue>? Estimates,
    IReadOnlyList<SeatCount>? VoteTotals,
    string? Solution,
    string? Explanation,
    int? GuesserSeat,
    IReadOnlyList<int>? CorrectSeats,
    IReadOnlyList<int> Winners,
    IReadOnlyList<Award> Points);

public sealed record MinigameBlock(
    string TaskId, int Number, string Format, string? Question, IReadOnlyList<string>? Options,
    int? PerformerSeat, IReadOnlyList<bool> Submitted, MinigameTimerView? Timer, bool Doubled,
    bool PaperVotes, MinigameReveal? Reveal);

public sealed record GiftOrderItem(string GiftId, int Seat, int Number);

public sealed record GiftOpeningBlock(int Stage, IReadOnlyList<GiftOrderItem> Order, int OpenedCount, string? LastConfirmedGiftId);

public sealed record Standing(int Seat, int Stars, int Rank, int Sixes, int MinigameWins, int ElfStarsGiven, int QuizCorrect);

public sealed record ResultsBlock(IReadOnlyList<Standing> Standings, IReadOnlyList<int> Winners);

public sealed record BoardView(
    string SessionId, SessionKind SessionKind, int Version, Phase Phase, Phase? PreviousPhase,
    int Stage, int StageCount, int Round, string? TurnId, int? ActiveSeat,
    IReadOnlyList<PlayerSummary> Players, IReadOnlyList<BoardField> Fields,
    LastRollView? LastRoll, FieldCardView? FieldCard, int LightsLit, bool SnowstormActive,
    MinigameBlock? Minigame, GiftOpeningBlock? Gifts, bool MissionsEnabled, ResultsBlock? Results, string JoinCode);

public sealed record PlayerInputRequest(string TaskId, string Format, string InputKind, string? Question, IReadOnlyList<string>? Options);

public sealed record MySubmission(string TaskId, string Value);

public sealed record PlayerView(
    string SessionId, int Version, int Seat, string Name, string Figure, int Stars, int GiftsOpened, int GiftsTotal,
    Phase Phase, Phase? PreviousPhase, int? ActiveSeat, PlayerInputRequest? Input, MySubmission? MySubmission,
    string? PantomimeTerm, string? Mission, IReadOnlyList<string> SeatNames, string? MinigameFormat);

/// <summary>Only for the host's protected hand-over screen, requested explicitly per seat.</summary>
public sealed record HostSecretView(int Seat, string? PantomimeTerm, string? Mission);

public static class ViewProjector
{
    public static string FigureId(Figure f) => f.ToString().ToLowerInvariant();

    private static string FormatOf(TaskKind k) => k == TaskKind.Quiz ? "FinalQuiz" : k.ToString();

    private static bool InTurns(Phase p) => p is Phase.AwaitRoll or Phase.ResolveField;

    public static BoardView Board(GameState s, string sessionId, SessionKind kind, string joinCode, long nowMs, IReadOnlySet<int> connectedSeats)
    {
        var phase = s.Phase;
        var effective = phase == Phase.Paused ? s.PausedFrom ?? phase : phase;
        var inGame = phase != Phase.Lobby;
        var turns = InTurns(effective);
        return new BoardView(
            sessionId, kind, s.Version, phase, phase == Phase.Paused ? s.PausedFrom : null,
            inGame ? s.Stage : 0, s.Rules.Stages, inGame ? s.Round : 0,
            turns ? s.CurrentTurnId : null, turns ? s.ActiveSeat : null,
            s.Players.Select(p => new PlayerSummary(p.Seat, p.Name, FigureId(p.Figure), p.Position, s.StarsOf(p.Seat),
                p.GiftsOpened, p.GiftCount, connectedSeats.Contains(p.Seat))).ToList(),
            s.Rules.Board.Select((k, i) => new BoardField(i, k)).ToList(),
            s.LastRoll is { } r ? new LastRollView(r.TurnId, r.Seat, r.Value, r.From, r.To, r.IsBonus) : null,
            s.Field is { } f ? new FieldCardView(f.TurnId, f.Kind, f.CardId, f.Text, f.Answer, f.Alternative,
                f.SnowEffect?.ToString(), f.AutoAwards.Select(a => new Award(a.Seat, a.Amount)).ToList()) : null,
            s.LightsLit, s.BlizzardAnnounced,
            s.Task is { } t ? Minigame(s, t, nowMs) : null,
            s.Gifting is { } g ? new GiftOpeningBlock(g.Stage, g.Queue.Select(x => new GiftOrderItem(x.GiftId, x.Seat, x.Number)).ToList(),
                g.Index, g.Index > 0 ? g.Queue[g.Index - 1].GiftId : null) : null,
            s.MissionsEnabled,
            effective == Phase.Finished ? Results(s) : null,
            joinCode);
    }

    private static MinigameBlock Minigame(GameState s, TaskState t, long nowMs)
    {
        MinigameTimerView? timer = null;
        if (t.Kind == TaskKind.Pantomime)
        {
            var elapsed = t.TimerElapsedMs + (t.TimerRunning ? Math.Max(0, nowMs - t.TimerStartedAtMs) : 0);
            var remaining = (int)Math.Max(0, Math.Ceiling((s.Rules.PantomimeSeconds * 1000 - elapsed) / 1000.0));
            timer = new MinigameTimerView(s.Rules.PantomimeSeconds, remaining, t.TimerRunning);
        }
        MinigameReveal? reveal = null;
        if (t.Result is { } r)
        {
            reveal = new MinigameReveal(
                t.Kind == TaskKind.Estimate
                    ? t.Submissions.OrderBy(kv => kv.Key).Select(kv => new SeatValue(kv.Key, long.Parse(kv.Value), r.Distances[kv.Key])).ToList()
                    : null,
                t.Kind == TaskKind.WouldRather
                    ? r.VoteTotals.OrderByDescending(kv => kv.Value).ThenBy(kv => kv.Key).Select(kv => new SeatCount(kv.Key, kv.Value)).ToList()
                    : null,
                t.Kind switch
                {
                    TaskKind.Estimate => $"{t.NumericAnswer:N0}{(t.Unit is null ? "" : " " + t.Unit)}".Replace(',', '.'),
                    TaskKind.Pantomime => t.SecretTerm,
                    TaskKind.Quiz => t.Options![t.CorrectIndex!.Value],
                    _ => null,
                },
                t.Explanation,
                r.Guesser,
                t.Kind == TaskKind.Quiz ? r.Correct.Where(kv => kv.Value).Select(kv => kv.Key).Order().ToList() : null,
                r.Winners,
                r.Awards);
        }
        return new MinigameBlock(
            t.TaskId, t.Number, FormatOf(t.Kind),
            t.Kind == TaskKind.Pantomime ? null : t.Prompt,
            t.Options,
            t.Performer,
            Enumerable.Range(0, s.Rules.SeatCount).Select(seat => t.Submissions.ContainsKey(seat)).ToList(),
            timer, t.Multiplier > 1, t.ManualVoteTotals is not null, reveal);
    }

    public static ResultsBlock Results(GameState s)
    {
        var stars = s.Players.ToDictionary(p => p.Seat, p => s.StarsOf(p.Seat));
        var standings = s.Players.Select(p => new Standing(
                p.Seat, stars[p.Seat],
                1 + stars.Values.Count(v => v > stars[p.Seat]),
                s.Rolls.Count(r => r.Seat == p.Seat && r.Value == 6),
                s.Ledger.Count(e => e.Seat == p.Seat && e.Reason == ScoreReason.Minigame),
                s.Ledger.Where(e => e.Reason == ScoreReason.Elf && e.FromSeat == p.Seat).Sum(e => e.Amount),
                s.Ledger.Count(e => e.Seat == p.Seat && e.Reason == ScoreReason.Quiz)))
            .OrderBy(x => x.Rank).ThenBy(x => x.Seat).ToList();
        var best = stars.Values.DefaultIfEmpty(0).Max();
        return new ResultsBlock(standings, stars.Where(kv => kv.Value == best).Select(kv => kv.Key).Order().ToList());
    }

    public static PlayerView Player(GameState s, string sessionId, int seat)
    {
        var p = s.Players[seat];
        var t = s.Task;
        PlayerInputRequest? input = null;
        MySubmission? mine = null;
        if (s.Phase == Phase.GroupInput && t is not null && t.Kind != TaskKind.Pantomime && t.ManualVoteTotals is null)
        {
            var inputKind = t.Kind switch { TaskKind.Estimate => "Number", TaskKind.WouldRather => "Seat", _ => "Choice" };
            input = new PlayerInputRequest(t.TaskId, FormatOf(t.Kind), inputKind, t.Prompt, t.Options);
        }
        if (t is not null && t.Submissions.TryGetValue(seat, out var v)) mine = new MySubmission(t.TaskId, v);
        var term = t is { Kind: TaskKind.Pantomime } && t.Performer == seat && s.Phase is Phase.GroupInput or Phase.MinigameIntro
            ? t.SecretTerm : null;
        var effective = s.Phase == Phase.Paused ? s.PausedFrom ?? s.Phase : s.Phase;
        return new PlayerView(
            sessionId, s.Version, seat, p.Name, FigureId(p.Figure), s.StarsOf(seat), p.GiftsOpened, p.GiftCount,
            s.Phase, s.Phase == Phase.Paused ? s.PausedFrom : null, InTurns(effective) ? s.ActiveSeat : null,
            input, mine, term, s.MissionsEnabled ? p.MissionText : null,
            s.Players.Select(x => x.Name).ToList(),
            t is null ? null : FormatOf(t.Kind));
    }

    public static HostSecretView Secret(GameState s, int seat)
    {
        var t = s.Task;
        var term = t is { Kind: TaskKind.Pantomime } && t.Performer == seat ? t.SecretTerm : null;
        return new HostSecretView(seat, term, s.MissionsEnabled ? s.Players[seat].MissionText : null);
    }
}
