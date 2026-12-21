namespace MerryRoll.Domain;

public enum FieldKind { Star, Question, Action, Elf, Snow }

public enum TaskKind { Estimate, WouldRather, Pantomime, Quiz, ReactionDuel, SnowballDuel, TableDuel }

public enum Figure { Santa, Elf, Reindeer, Snowman, Gingerbread }

/// <summary>All tunable rule values in one place (see docs/game-design.md).</summary>
public sealed record GameRules
{
    public int SeatCount { get; init; } = 5;
    public int Stages { get; init; } = 5;
    public int RoundsPerStage { get; init; } = 2;
    public int BonusStarsOnSix { get; init; } = 1;
    public int FieldStars { get; init; } = 1;
    public int MinigameStarsPerWinner { get; init; } = 2;
    public int QuizStarsPerCorrect { get; init; } = 1;
    public int QuizQuestions { get; init; } = 3;
    public int PantomimeSeconds { get; init; } = 45;
    public int BlizzardMultiplier { get; init; } = 2;
    public int MinGifts { get; init; } = 4;
    public int MaxGifts { get; init; } = 6;
    public int MaxNameLength { get; init; } = 20;

    // Duels: winner gets MinigameStarsPerWinner, each correct spectator tip DuelTipStars, a draw DuelDrawStars per duelist.
    public int DuelTipStars { get; init; } = 1;
    public int DuelDrawStars { get; init; } = 1;
    public int ReactionWinsNeeded { get; init; } = 2;
    public int ReactionMinDelayMs { get; init; } = 2000;
    public int ReactionMaxDelayMs { get; init; } = 5000;
    public int ReactionMaxMs { get; init; } = 60_000;
    /// <summary>Snowball duel ends in a draw after this many rounds without a decision.</summary>
    public int SnowballMaxRounds { get; init; } = 5;

    public FieldKind[] Board { get; init; } = DefaultBoard;

    /// <summary>Minigame format per minigame number (index 0 = first minigame of the evening).</summary>
    public TaskKind[] MinigameOrder { get; init; } =
    [
        TaskKind.Estimate, TaskKind.SnowballDuel,
        TaskKind.WouldRather, TaskKind.ReactionDuel,
        TaskKind.Pantomime, TaskKind.TableDuel,
        TaskKind.Estimate, TaskKind.SnowballDuel,
        TaskKind.Pantomime, TaskKind.ReactionDuel,
    ];

    /// <summary>Format of minigame <paramref name="number"/> (1-based, task id <c>mg&lt;number&gt;</c>); the order repeats.</summary>
    public TaskKind MinigameKind(int number) => MinigameOrder[(number - 1) % MinigameOrder.Length];

    public static bool IsDuel(TaskKind kind) => kind is TaskKind.ReactionDuel or TaskKind.SnowballDuel or TaskKind.TableDuel;

    public int BoardSize => Board.Length;
    public int TotalTurns => Stages * RoundsPerStage * SeatCount;
    public int TotalMinigames => Stages * RoundsPerStage;

    public static FieldKind[] DefaultBoard =>
    [
        FieldKind.Star, FieldKind.Question, FieldKind.Star, FieldKind.Action, FieldKind.Elf, FieldKind.Star,
        FieldKind.Question, FieldKind.Snow, FieldKind.Star, FieldKind.Action, FieldKind.Question, FieldKind.Elf,
        FieldKind.Star, FieldKind.Question, FieldKind.Action, FieldKind.Star, FieldKind.Elf, FieldKind.Question,
        FieldKind.Star, FieldKind.Snow, FieldKind.Action, FieldKind.Star, FieldKind.Question, FieldKind.Elf,
    ];

    public static GameRules Default { get; } = new();

    /// <summary>Trial run: one stage, two minigames, one gift each, one quiz question.</summary>
    public static GameRules Trial { get; } = new()
    {
        Stages = 1,
        QuizQuestions = 1,
        MinGifts = 1,
        MaxGifts = 1,
        MinigameOrder = [TaskKind.SnowballDuel, TaskKind.Estimate],
    };
}
