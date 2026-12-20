namespace MerryRoll.Domain;

public enum FieldKind { Star, Question, Action, Elf, Snow }

public enum TaskKind { Estimate, WouldRather, Pantomime, Quiz }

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

    public FieldKind[] Board { get; init; } = DefaultBoard;

    /// <summary>Minigame format per minigame number (index 0 = first minigame of the evening).</summary>
    public TaskKind[] MinigameOrder { get; init; } =
    [
        TaskKind.Estimate, TaskKind.WouldRather, TaskKind.Pantomime,
        TaskKind.Estimate, TaskKind.WouldRather, TaskKind.Pantomime,
        TaskKind.Estimate, TaskKind.WouldRather, TaskKind.Pantomime,
        TaskKind.Estimate,
    ];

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
        MinigameOrder = [TaskKind.Estimate, TaskKind.Pantomime],
    };
}
