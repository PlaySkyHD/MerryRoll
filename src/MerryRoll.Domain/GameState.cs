using System.Text.Json;
using System.Text.Json.Serialization;

namespace MerryRoll.Domain;

public enum Phase
{
    Lobby, AwaitRoll, ResolveField, MinigameIntro, GroupInput, GroupReveal,
    GiftOpening, MissionReveal, FinalQuiz, Finished, Paused,
}

public enum ScoreReason { Six, Field, Elf, Snow, Minigame, Quiz }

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
}

public sealed record GiftSlot(string GiftId, int Seat, int Number);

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

    public static GameState FromJson(string json) =>
        JsonSerializer.Deserialize<GameState>(json, Json) ?? throw new InvalidOperationException("Invalid state JSON");

    public GameState Clone() => FromJson(ToJson());

    public static readonly string[] DefaultNames = ["Papa", "Mama", "Nic", "Bruder", "Schwester"];

    public static GameState NewLobby(GameRules rules)
    {
        var figures = Enum.GetValues<Figure>();
        var gifts = rules.MaxGifts == rules.MinGifts ? rules.MinGifts : 5;
        return new GameState
        {
            Rules = rules,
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
