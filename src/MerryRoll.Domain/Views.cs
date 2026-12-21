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

/// <param name="Submitted">Group games: answer status per seat. Duels: true for a duelist who has locked in the open round.</param>
/// <param name="Duel">Only for ReactionDuel, SnowballDuel, TableDuel.</param>
public sealed record MinigameBlock(
    string TaskId, int Number, string Format, string? Question, IReadOnlyList<string>? Options,
    int? PerformerSeat, IReadOnlyList<bool> Submitted, MinigameTimerView? Timer, bool Doubled,
    bool PaperVotes, MinigameReveal? Reveal, DuelBlock? Duel);

// ---------- Duels ----------

public enum DuelRole { Duelist, Spectator }

/// <summary>One duelist's input of a resolved round. Never sent for an open or aborted round.</summary>
/// <param name="Score">Skill duel: final points.</param>
/// <param name="AttemptPoints">Skill duel: points per attempt (empty for a host-entered total).</param>
public sealed record DuelEntryView(int Seat, int? ReactionMs, bool FalseStart, SnowballSpot? Peek, SnowballSpot? Throw, bool HitOpponent,
    int? Score = null, IReadOnlyList<int>? AttemptPoints = null);

public sealed record DuelRoundView(int Round, DuelRoundOutcome Outcome, int? WinnerSeat, IReadOnlyList<DuelEntryView> Entries);

public sealed record DuelTipView(int Seat, int? TipSeat);

public sealed record TableDuelCardView(string CardId, string Title, string Text, string? Material);

/// <summary>Public live score of one duelist in a skill duel.</summary>
/// <param name="Finished">The final result is in (Score/AttemptPoints are final).</param>
public sealed record SkillLaneView(int Seat, int Score, IReadOnlyList<int> AttemptPoints, bool Finished);

/// <summary>Skill duel game for both duelists (public: there is nothing secret in a skill duel).</summary>
/// <param name="Game">Client game id: targetThrow, cookieFlick, baublePong, sledGolf.</param>
/// <param name="Seed">Seed of the open round's game; null when no round is open.</param>
/// <param name="Lanes">Live score per duelist, ordered like the duel seats.</param>
public sealed record SkillDuelView(string Game, int? Seed, int Attempts, IReadOnlyList<SkillLaneView> Lanes);

/// <summary>Public duel state for the iPad. Arrays of length 2 are indexed like <see cref="Seats"/>.</summary>
public sealed record DuelBlock(
    IReadOnlyList<int> Seats, DuelStage Stage, IReadOnlyList<DuelTipView> Tips, bool TipsLocked, int Round,
    IReadOnlyList<bool> Submitted, int? GoDelayMs, IReadOnlyList<int> RoundWins, int? WinsNeeded, int? RoundLimit,
    int NoWinnerRounds, IReadOnlyList<DuelRoundView> Rounds, TableDuelCardView? Card, DuelOutcome? Outcome, int? WinnerSeat,
    SkillDuelView? Skill);

/// <summary>Own input for the open round (only in the submitting seat's PlayerView).</summary>
public sealed record DuelSubmissionView(int Round, int? ReactionMs, bool FalseStart, SnowballSpot? Peek, SnowballSpot? Throw,
    int? Score = null, IReadOnlyList<int>? AttemptPoints = null);

/// <param name="Figures">Figure ids of <c>Seats</c> (phone tip buttons).</param>
/// <param name="OpponentSubmitted">Duelist: the opponent has locked in the open round (never the value).</param>
/// <param name="Card">TableDuel card (public), else null.</param>
/// <param name="MyAward">Stars this seat gets on ConfirmMinigame (incl. snowstorm); null until decided.</param>
public sealed record PlayerDuelView(
    string TaskId, string Format, IReadOnlyList<int> Seats, DuelRole Role, int? OpponentSeat, DuelStage Stage,
    int Round, bool RoundOpen, bool TipsLocked, bool CanTip, int? MyTip, bool CanSubmit, int? GoDelayMs,
    DuelSubmissionView? MySubmission, IReadOnlyList<int> RoundWins, IReadOnlyList<DuelRoundView> Rounds,
    DuelOutcome? Outcome, int? WinnerSeat,
    IReadOnlyList<string> Figures, bool OpponentSubmitted, TableDuelCardView? Card, bool Doubled, int? MyAward,
    SkillDuelView? Skill);

public sealed record GiftOrderItem(string GiftId, int Seat, int Number);

public sealed record GiftOpeningBlock(int Stage, IReadOnlyList<GiftOrderItem> Order, int OpenedCount, string? LastConfirmedGiftId);

/// <param name="MinigameWins">Wins in group minigames only (estimate, would-rather, pantomime).</param>
/// <param name="DuelWins">Won duels (draws do not count).</param>
/// <param name="DuelTipsCorrect">Correct spectator tips.</param>
public sealed record Standing(
    int Seat, int Stars, int Rank, int Sixes, int MinigameWins, int DuelWins, int DuelTipsCorrect, int ElfStarsGiven, int QuizCorrect);

/// <summary>One star booking of a timeline entry; negative for a star taken by a snowball.</summary>
public sealed record StarChange(int Seat, int Amount, ScoreReason Reason, int? FromSeat);

public sealed record GiftView(int Seat, int Number);

/// <summary>Public timeline entry (FR-07/FR-08), see <see cref="TimelineEvent"/> for the field meanings.</summary>
public sealed record TimelineEntry(
    TimelineKind Kind, int Stage, int Round, int? Seat,
    int? Roll, int? From, int? To, FieldKind? Field, FieldOutcome? Outcome, bool? HasSolution, int? TargetSeat,
    string? Text, SnowEffectType? Snow,
    int? Number, string? Format, string? Solution, int? Guesser,
    IReadOnlyList<int>? Duelists, IReadOnlyList<int>? RoundWins, DuelOutcome? DuelOutcome,
    IReadOnlyList<int> Winners, IReadOnlyList<int>? Chosen, bool Doubled,
    int? Lights, IReadOnlyList<GiftView>? Gifts, IReadOnlyList<StarChange> Stars);

/// <param name="Timeline">The whole evening in order (only in Finished, like the whole block).</param>
public sealed record ResultsBlock(IReadOnlyList<Standing> Standings, IReadOnlyList<int> Winners, IReadOnlyList<TimelineEntry> Timeline);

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
    string? PantomimeTerm, string? Mission, IReadOnlyList<string> SeatNames, string? MinigameFormat, PlayerDuelView? Duel);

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
                    TaskKind.Estimate => EstimateSolution(t),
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
            Enumerable.Range(0, s.Rules.SeatCount).Select(seat => t.Duel is { } d ? d.Pending.ContainsKey(seat) : t.Submissions.ContainsKey(seat)).ToList(),
            timer, t.Multiplier > 1, t.ManualVoteTotals is not null, reveal,
            t.Duel is { } duel ? DuelView(s, t, duel) : null);
    }

    /// <summary>„1.440 Minuten“.</summary>
    internal static string EstimateSolution(TaskState t) => $"{t.NumericAnswer:N0}{(t.Unit is null ? "" : " " + t.Unit)}".Replace(',', '.');

    private static IReadOnlyList<DuelRoundView> Rounds(DuelState d) =>
        d.Rounds.Select(r => new DuelRoundView(r.Round, r.Outcome, r.WinnerSeat,
            r.Entries.Select(e => new DuelEntryView(e.Seat, e.ReactionMs, e.FalseStart, e.Peek, e.Throw, e.HitOpponent,
                e.Score, e.AttemptPoints)).ToList())).ToList();

    /// <summary>„TargetThrow“ → „targetThrow“ (id of the web game component).</summary>
    public static string SkillGameId(TaskKind k) => char.ToLowerInvariant(k.ToString()[0]) + k.ToString()[1..];

    private static SkillDuelView? Skill(GameState s, TaskState t, DuelState d)
    {
        if (!GameRules.IsSkillDuel(t.Kind)) return null;
        var open = d.Stage == DuelStage.RoundOpen;
        // Open round: final results, else live progress. Afterwards: the last resolved round.
        var last = open ? null : d.Rounds.LastOrDefault(r => r.Outcome != DuelRoundOutcome.Aborted);
        var lanes = d.Seats.Select(seat =>
        {
            if (open && d.Pending.TryGetValue(seat, out var fin)) return Lane(fin, true);
            if (open && d.Progress.TryGetValue(seat, out var live)) return Lane(live, false);
            if (last?.Entries.FirstOrDefault(e => e.Seat == seat) is { } done) return Lane(done, true);
            return new SkillLaneView(seat, 0, [], false);
        }).ToList();
        return new SkillDuelView(SkillGameId(t.Kind), open ? d.Seed : null, d.Attempts ?? s.Rules.SkillAttempts(t.Kind), lanes);

        static SkillLaneView Lane(DuelEntry e, bool finished) => new(e.Seat, e.Score ?? 0, e.AttemptPoints ?? [], finished);
    }

    private static DuelBlock DuelView(GameState s, TaskState t, DuelState d) => new(
        d.Seats,
        d.Stage,
        Enumerable.Range(0, s.Rules.SeatCount).Where(x => !d.Seats.Contains(x))
            .Select(x => new DuelTipView(x, d.Tips.TryGetValue(x, out var tip) ? tip : null)).ToList(),
        d.TipsLocked,
        d.Round,
        d.Seats.Select(x => d.Pending.ContainsKey(x)).ToList(),
        d.Stage == DuelStage.RoundOpen ? d.GoDelayMs : null,
        d.Seats.Select(d.WinsOf).ToList(),
        t.Kind == TaskKind.ReactionDuel ? s.Rules.ReactionWinsNeeded : null,
        t.Kind == TaskKind.SnowballDuel ? s.Rules.SnowballMaxRounds : null,
        d.NoWinnerRounds,
        Rounds(d),
        TableCard(t, d),
        d.Outcome,
        d.WinnerSeat,
        Skill(s, t, d));

    private static TableDuelCardView? TableCard(TaskState t, DuelState d) =>
        t.Kind == TaskKind.TableDuel ? new TableDuelCardView(t.CardId, t.Prompt, d.CardText ?? "", d.CardMaterial) : null;

    private static PlayerDuelView PlayerDuel(GameState s, TaskState t, DuelState d, int seat)
    {
        var isDuelist = d.Seats.Contains(seat);
        var roundOpen = d.Stage == DuelStage.RoundOpen;
        var inputPhase = s.Phase == Phase.GroupInput;
        var mine = roundOpen && d.Pending.TryGetValue(seat, out var e)
            ? new DuelSubmissionView(d.Round, e.ReactionMs, e.FalseStart, e.Peek, e.Throw, e.Score, e.AttemptPoints)
            : null;
        return new PlayerDuelView(
            t.TaskId, FormatOf(t.Kind), d.Seats,
            isDuelist ? DuelRole.Duelist : DuelRole.Spectator,
            isDuelist ? d.Seats.First(x => x != seat) : null,
            d.Stage, d.Round, roundOpen, d.TipsLocked,
            !isDuelist && !d.TipsLocked && d.Stage == DuelStage.Tipping && s.Phase is Phase.MinigameIntro or Phase.GroupInput,
            d.Tips.TryGetValue(seat, out var tip) ? tip : null,
            isDuelist && inputPhase && roundOpen && t.Kind != TaskKind.TableDuel && mine is null,
            isDuelist && roundOpen ? d.GoDelayMs : null,
            mine,
            d.Seats.Select(d.WinsOf).ToList(),
            Rounds(d),
            d.Outcome,
            d.WinnerSeat,
            d.Seats.Select(x => FigureId(s.Players[x].Figure)).ToList(),
            isDuelist && roundOpen && d.Pending.ContainsKey(d.Seats.First(x => x != seat)),
            TableCard(t, d),
            t.Multiplier > 1,
            d.Stage == DuelStage.Decided && t.Result is { } res ? res.Awards.Where(a => a.Seat == seat).Sum(a => a.Amount) : null,
            Skill(s, t, d));
    }

    public static ResultsBlock Results(GameState s)
    {
        var stars = s.Players.ToDictionary(p => p.Seat, p => s.StarsOf(p.Seat));
        var standings = s.Players.Select(p => new Standing(
                p.Seat, stars[p.Seat],
                1 + stars.Values.Count(v => v > stars[p.Seat]),
                s.Rolls.Count(r => r.Seat == p.Seat && r.Value == 6),
                s.Ledger.Count(e => e.Seat == p.Seat && e.Reason == ScoreReason.Minigame && !IsDuelTask(s, e.SourceId)),
                s.Ledger.Count(e => e.Seat == p.Seat && e.Reason == ScoreReason.Minigame && IsDuelTask(s, e.SourceId)),
                s.Ledger.Count(e => e.Seat == p.Seat && e.Reason == ScoreReason.DuelTip),
                s.Ledger.Where(e => e.Reason == ScoreReason.Elf && e.FromSeat == p.Seat).Sum(e => e.Amount),
                s.Ledger.Count(e => e.Seat == p.Seat && e.Reason == ScoreReason.Quiz)))
            .OrderBy(x => x.Rank).ThenBy(x => x.Seat).ToList();
        var best = stars.Values.DefaultIfEmpty(0).Max();
        return new ResultsBlock(standings, stars.Where(kv => kv.Value == best).Select(kv => kv.Key).Order().ToList(),
            s.Timeline.Select(e => TimelineEntry(s, e)).ToList());
    }

    /// <summary>Minigame task ids are <c>mg&lt;number&gt;</c>; the format follows from the fixed order, so this also works for snapshots without timeline.</summary>
    private static bool IsDuelTask(GameState s, string sourceId) =>
        sourceId.StartsWith("mg", StringComparison.Ordinal) && int.TryParse(sourceId.AsSpan(2), out var n) && n > 0
        && GameRules.IsDuel(s.Rules.MinigameKind(n));

    private static TimelineEntry TimelineEntry(GameState s, TimelineEvent e)
    {
        var stars = e.SourceId is { } id
            ? s.Ledger.Where(x => x.SourceId == id || x.SourceId.StartsWith(id + ":", StringComparison.Ordinal))
                .Select(x => new StarChange(x.Seat, x.Amount, x.Reason, x.FromSeat)).ToList()
            : [];
        return new TimelineEntry(
            e.Kind, e.Stage, e.Round, e.Seat,
            e.Roll, e.From, e.To, e.Field, e.Outcome, e.HasSolution, e.TargetSeat,
            e.Text, e.Snow,
            e.Number, e.Format is { } f ? FormatOf(f) : null, e.Solution, e.Guesser,
            e.Duelists, e.RoundWins, e.DuelOutcome,
            e.Winners, e.Chosen, e.Doubled,
            e.Lights, e.Gifts?.Select(g => new GiftView(g.Seat, g.Number)).ToList(),
            stars);
    }

    public static PlayerView Player(GameState s, string sessionId, int seat)
    {
        var p = s.Players[seat];
        var t = s.Task;
        PlayerInputRequest? input = null;
        MySubmission? mine = null;
        if (s.Phase == Phase.GroupInput && t is { Duel: null } && t.Kind != TaskKind.Pantomime && t.ManualVoteTotals is null)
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
            t is null ? null : FormatOf(t.Kind),
            t?.Duel is { } duel ? PlayerDuel(s, t, duel, seat) : null);
    }

    public static HostSecretView Secret(GameState s, int seat)
    {
        var t = s.Task;
        var term = t is { Kind: TaskKind.Pantomime } && t.Performer == seat ? t.SecretTerm : null;
        return new HostSecretView(seat, term, s.MissionsEnabled ? s.Players[seat].MissionText : null);
    }
}
