using System.Text.Json;
using System.Text.Json.Serialization;

namespace MerryRoll.Domain;

public enum Phase
{
    Lobby, AwaitRoll, ResolveField, MinigameIntro, GroupInput, GroupReveal,
    GiftOpening, MissionReveal, FinalQuiz, Finished, Paused,
}

/// <summary>Minigame = won a minigame or duel (the results split it into „Minispielsiege“ and „Duellsiege“ by task kind);
/// DuelTip = correct tip; DuelDraw = duel draw.</summary>
public enum ScoreReason { Six, Field, Elf, Snow, Minigame, Quiz, DuelTip, DuelDraw }

/// <summary>A single star booking. (Reason, SourceId, Seat) is unique, which rules out double bookings.</summary>
public sealed record ScoreEntry(int Seat, int Amount, ScoreReason Reason, string SourceId, int? FromSeat = null);

public sealed class Player
{
    public int Seat { get; set; }
    public string Name { get; set; } = "";
    public Figure Figure { get; set; }
    public int GiftCount { get; set; }
    public int Position { get; set; }
    public int GiftsOpened { get; set; }
    public string? MissionId { get; set; }
    public string? MissionText { get; set; }
    public int DuelsPlayed { get; set; }
}

public sealed record RollInfo(string TurnId, int Seat, int Value, int From, int To, bool IsBonus);

/// <summary>Field action waiting for the host after a roll.</summary>
public sealed class PendingField
{
    public string TurnId { get; set; } = "";
    public FieldKind Kind { get; set; }
    public string? CardId { get; set; }
    public string? Text { get; set; }
    /// <summary>Visible to the table because the host reads it out loud after answering.</summary>
    public string? Answer { get; set; }
    public string? Alternative { get; set; }
    public SnowEffectType? SnowEffect { get; set; }
    /// <summary>Stars already booked automatically when landing (star field, snow card).</summary>
    public List<ScoreEntry> AutoAwards { get; set; } = [];
}

public sealed record Award(int Seat, int Amount);

public sealed class TaskResult
{
    public List<int> Winners { get; set; } = [];
    public List<Award> Awards { get; set; } = [];
    /// <summary>Estimate: seat → distance. Only set after input closed.</summary>
    public Dictionary<int, long> Distances { get; set; } = [];
    /// <summary>Would-rather: seat → number of votes received (never who voted).</summary>
    public Dictionary<int, int> VoteTotals { get; set; } = [];
    public int? Guesser { get; set; }
    /// <summary>Quiz: seat → correct?</summary>
    public Dictionary<int, bool> Correct { get; set; } = [];
}

public sealed class TaskState
{
    public string TaskId { get; set; } = "";
    public TaskKind Kind { get; set; }
    public int Number { get; set; }
    public string CardId { get; set; } = "";
    public string Prompt { get; set; } = "";
    public long? NumericAnswer { get; set; }
    public string? Unit { get; set; }
    public string? Explanation { get; set; }
    public string? SecretTerm { get; set; }
    public int? Performer { get; set; }
    public string[]? Options { get; set; }
    public int? CorrectIndex { get; set; }
    public int Multiplier { get; set; } = 1;
    /// <summary>Seat → raw answer. Private until reveal; votes stay private forever.</summary>
    public Dictionary<int, string> Submissions { get; set; } = [];
    public Dictionary<int, int>? ManualVoteTotals { get; set; }
    public bool TimerRunning { get; set; }
    public long TimerStartedAtMs { get; set; }
    public long TimerElapsedMs { get; set; }
    public TaskResult? Result { get; set; }
    public DuelState? Duel { get; set; }
}

public enum DuelStage { Tipping, RoundOpen, BetweenRounds, Decided }
public enum DuelRoundOutcome { Win, NoWinner, Aborted }
public enum DuelOutcome { Winner, Draw, Cancelled }

/// <summary>One duelist's input of a round. Secret while the round is open.</summary>
public sealed class DuelEntry
{
    public int Seat { get; set; }
    public int? ReactionMs { get; set; }
    public bool FalseStart { get; set; }
    public SnowballSpot? Peek { get; set; }
    public SnowballSpot? Throw { get; set; }
    /// <summary>Snowball: this duelist's throw hit the opponent.</summary>
    public bool HitOpponent { get; set; }
    /// <summary>Skill duel: points (sum of <see cref="AttemptPoints"/>, or a host-entered total).</summary>
    public int? Score { get; set; }
    /// <summary>Skill duel: points per finished attempt; empty for a host-entered total.</summary>
    public int[]? AttemptPoints { get; set; }
}

public sealed class DuelRound
{
    public int Round { get; set; }
    public DuelRoundOutcome Outcome { get; set; }
    public int? WinnerSeat { get; set; }
    /// <summary>Both entries ordered like the duel seats; empty for aborted rounds.</summary>
    public List<DuelEntry> Entries { get; set; } = [];
}

public sealed class DuelState
{
    /// <summary>The two duelists, ascending.</summary>
    public int[] Seats { get; set; } = [];
    public DuelStage Stage { get; set; }
    /// <summary>Spectator seat → tipped duelist seat. Public.</summary>
    public Dictionary<int, int> Tips { get; set; } = [];
    public bool TipsLocked { get; set; }
    /// <summary>Number of the current (or last) round attempt; 0 before the first round. Every start increments it.</summary>
    public int Round { get; set; }
    /// <summary>Reaction duel: delay until „JETZT!“ for the open round.</summary>
    public int? GoDelayMs { get; set; }
    /// <summary>Inputs of the open round. Secret until the round resolves.</summary>
    public Dictionary<int, DuelEntry> Pending { get; set; } = [];
    /// <summary>Resolved (and aborted) rounds in order.</summary>
    public List<DuelRound> Rounds { get; set; } = [];
    public DuelOutcome? Outcome { get; set; }
    public int? WinnerSeat { get; set; }
    /// <summary>Stage before CloseInput cancelled the duel, so ReopenInput can return there.</summary>
    public DuelStage? StageBeforeCancel { get; set; }
    public string? CardText { get; set; }
    public string? CardMaterial { get; set; }
    /// <summary>Skill duel: seed of the open round's game (same for both duelists), drawn on every round start.</summary>
    public int? Seed { get; set; }
    /// <summary>Skill duel: attempts per game.</summary>
    public int? Attempts { get; set; }
    /// <summary>Skill duel: latest public live score per duelist in the open round (final results are in <see cref="Pending"/>).</summary>
    public Dictionary<int, DuelEntry> Progress { get; set; } = [];

    public int WinsOf(int seat) => Rounds.Count(r => r.Outcome == DuelRoundOutcome.Win && r.WinnerSeat == seat);
    public int NoWinnerRounds => Rounds.Count(r => r.Outcome == DuelRoundOutcome.NoWinner);
}

public sealed record GiftSlot(string GiftId, int Seat, int Number);

public enum TimelineKind { Turn, Minigame, Lights, Gifts, Quiz }

/// <summary>
/// One finished, public event of the evening (FR-07). Appended by the engine once a result is final, never changed.
/// Holds only what the iPad already showed publicly – no missions, single votes or answers, field solutions or duel inputs.
/// Stars are not copied here: the results projection joins the ledger via <see cref="SourceId"/>.
/// </summary>
public sealed class TimelineEvent
{
    public TimelineKind Kind { get; set; }
    public int Stage { get; set; }
    /// <summary>Round within the stage for turns and minigames; 0 for lights, gifts and quiz.</summary>
    public int Round { get; set; }
    /// <summary>Ledger source of this event's stars (turn id or task id); null for lights and gifts.</summary>
    public string? SourceId { get; set; }
    /// <summary>Turn: rolling seat. Pantomime: performer.</summary>
    public int? Seat { get; set; }

    // Turn
    public int? Roll { get; set; }
    public int? From { get; set; }
    public int? To { get; set; }
    public FieldKind? Field { get; set; }
    public FieldOutcome? Outcome { get; set; }
    /// <summary>Question field: the card had a solution (false = tell question „Erzähl …“).</summary>
    public bool? HasSolution { get; set; }
    /// <summary>Elf field: who got the star.</summary>
    public int? TargetSeat { get; set; }
    /// <summary>Public card text (question, action, snow), minigame prompt or table duel title, quiz question.</summary>
    public string? Text { get; set; }
    public SnowEffectType? Snow { get; set; }

    // Minigame / quiz
    public int? Number { get; set; }
    public TaskKind? Format { get; set; }
    /// <summary>Publicly revealed solution: estimate answer, pantomime term, correct quiz option.</summary>
    public string? Solution { get; set; }
    public int? Guesser { get; set; }
    public int[]? Duelists { get; set; }
    /// <summary>Round wins per duelist (ordered like <see cref="Duelists"/>).</summary>
    public int[]? RoundWins { get; set; }
    public DuelOutcome? DuelOutcome { get; set; }
    public List<int> Winners { get; set; } = [];
    /// <summary>Would-rather: the most voted seat(s) (vote totals are public, single votes are not).</summary>
    public List<int>? Chosen { get; set; }
    public bool Doubled { get; set; }

    // Stage end
    public int? Lights { get; set; }
    public List<GiftSlot>? Gifts { get; set; }
}

public sealed class GiftingState
{
    public int Stage { get; set; }
    public List<GiftSlot> Queue { get; set; } = [];
    public int Index { get; set; }
}

public sealed class Deck<T>
{
    public List<T> Cards { get; set; } = [];
    public int Next { get; set; }
}

public sealed class Decks
{
    public Deck<QuestionCard> Questions { get; set; } = new();
    public Deck<ActionCard> Actions { get; set; } = new();
    public Deck<SnowCard> Snow { get; set; } = new();
    public Deck<EstimateCard> Estimates { get; set; } = new();
    public Deck<WouldRatherCard> WouldRather { get; set; } = new();
    public Deck<PantomimeCard> Pantomime { get; set; } = new();
    public Deck<QuizCard> FinalQuiz { get; set; } = new();
    public Deck<TableDuelCard> TableDuels { get; set; } = new();
}

public sealed class GameState
{
    public int Version { get; set; }
    public GameRules Rules { get; set; } = GameRules.Default;
    public Phase Phase { get; set; } = Phase.Lobby;
    public Phase? PausedFrom { get; set; }
    public List<Player> Players { get; set; } = [];
    public bool MissionsEnabled { get; set; }

    public int Stage { get; set; } = 1;
    public int Round { get; set; } = 1;
    /// <summary>Index of the active seat within the current round (0..SeatCount-1).</summary>
    public int TurnInRound { get; set; }
    public int TurnsPlayed { get; set; }
    public int MinigamesPlayed { get; set; }
    public int PantomimesPlayed { get; set; }
    public int LightsLit { get; set; }
    public int GiftingsCompleted { get; set; }
    public int QuizIndex { get; set; }

    public RollInfo? LastRoll { get; set; }
    public PendingField? Field { get; set; }
    public TaskState? Task { get; set; }
    public GiftingState? Gifting { get; set; }

    public bool BlizzardAnnounced { get; set; }
    public bool BlizzardUsed { get; set; }

    public Decks Decks { get; set; } = new();
    public List<ScoreEntry> Ledger { get; set; } = [];
    public List<RollInfo> Rolls { get; set; } = [];
    /// <summary>Append-only public event log for the results timeline. Missing in older snapshots → empty.</summary>
    public List<TimelineEvent> Timeline { get; set; } = [];

    [JsonIgnore] public int ActiveSeat => TurnInRound;
    [JsonIgnore] public string CurrentTurnId => $"s{Stage}-r{Round}-p{TurnInRound}";

    public int StarsOf(int seat) => Ledger.Where(e => e.Seat == seat).Sum(e => e.Amount);

    public static readonly JsonSerializerOptions Json = CreateJsonOptions();

    private static JsonSerializerOptions CreateJsonOptions()
    {
        var o = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        o.Converters.Add(new JsonStringEnumConverter());
        return o;
    }

    public string ToJson() => JsonSerializer.Serialize(this, Json);

    public static GameState FromJson(string json)
    {
        var state = JsonSerializer.Deserialize<GameState>(json, Json) ?? throw new InvalidOperationException("Invalid state JSON");
        // Evenings saved while the limit was still 6 gifts accept the wider range, too.
        if (state.Rules.MaxGifts == 6) state.Rules = state.Rules with { MaxGifts = GameRules.Default.MaxGifts };
        return state;
    }

    public GameState Clone() => FromJson(ToJson());

    public static readonly string[] DefaultNames = ["Papa", "Mama", "Nic", "Bruder", "Schwester"];

    /// <param name="missions">Secret missions preset in the lobby (on for the evening, off for the trial).</param>
    public static GameState NewLobby(GameRules rules, bool missions = false)
    {
        var figures = Enum.GetValues<Figure>();
        var gifts = rules.MaxGifts == rules.MinGifts ? rules.MinGifts : 5;
        return new GameState
        {
            Rules = rules,
            MissionsEnabled = missions,
            Players = Enumerable.Range(0, rules.SeatCount).Select(i => new Player
            {
                Seat = i,
                Name = i < DefaultNames.Length ? DefaultNames[i] : $"Platz {i + 1}",
                Figure = figures[i % figures.Length],
                GiftCount = gifts,
            }).ToList(),
        };
    }
}
