namespace MerryRoll.Domain;

public sealed record QuestionCard(string Id, string Text, string? Answer);
public sealed record ActionCard(string Id, string Text, string? Alternative);

public enum SnowEffectType { None, StarsAll, StarsSelf, StarsLowest, Blizzard, StealFromLeader }
public sealed record SnowCard(string Id, string Text, SnowEffectType Effect, int Amount);

public sealed record EstimateCard(string Id, string Question, long Answer, string? Unit, string? Explanation);
public sealed record WouldRatherCard(string Id, string Text);
public sealed record PantomimeCard(string Id, string Term);
public sealed record QuizCard(string Id, string Question, string[] Options, int CorrectIndex);
public sealed record MissionCard(string Id, string Text);
/// <summary>Analog duel played at the table; the host picks the winner.</summary>
public sealed record TableDuelCard(string Id, string Title, string Text, string? Material);

/// <summary>Validated content available when a game starts. The engine copies shuffled cards into the game state.</summary>
public sealed record ContentLibrary
{
    public IReadOnlyList<QuestionCard> Questions { get; init; } = [];
    public IReadOnlyList<ActionCard> Actions { get; init; } = [];
    public IReadOnlyList<SnowCard> Snow { get; init; } = [];
    public IReadOnlyList<EstimateCard> Estimates { get; init; } = [];
    public IReadOnlyList<WouldRatherCard> WouldRather { get; init; } = [];
    public IReadOnlyList<PantomimeCard> Pantomime { get; init; } = [];
    public IReadOnlyList<QuizCard> FinalQuiz { get; init; } = [];
    public IReadOnlyList<MissionCard> Missions { get; init; } = [];
    public IReadOnlyList<TableDuelCard> TableDuels { get; init; } = [];

    public static ContentLibrary Empty { get; } = new();

    // Fallbacks keep the evening running when a deck is empty.
    public static QuestionCard FallbackQuestion { get; } = new("fallback-question", "Freie Frage: Was war dein schönster Moment in diesem Jahr?", null);
    public static ActionCard FallbackAction { get; } = new("fallback-action", "Freie Aufgabe: Stoßt gemeinsam an!", null);
    public static SnowCard FallbackSnow { get; } = new("fallback-snow", "Es schneit Sterne – ein Stern für alle!", SnowEffectType.StarsAll, 1);
    public static EstimateCard FallbackEstimate { get; } = new("fallback-estimate", "Wie viele Minuten hat der 24. Dezember?", 1440, "Minuten", "24 × 60 = 1.440");
    public static WouldRatherCard FallbackWouldRather { get; } = new("fallback-wouldrather", "Wer würde eher das letzte Plätzchen essen?");
    public static PantomimeCard FallbackPantomime { get; } = new("fallback-pantomime", "Einen Schneemann bauen");
    public static TableDuelCard FallbackTableDuel { get; } = new("fallback-tableduel", "Schnick-Schnack-Schnuck",
        "Schere, Stein, Papier – wer zuerst zwei Runden gewinnt, gewinnt das Duell.", null);
    public static QuizCard FallbackQuiz { get; } = new("fallback-quiz", "An welchem Tag ist Heiligabend?", ["23. Dezember", "24. Dezember", "25. Dezember"], 1);
}
