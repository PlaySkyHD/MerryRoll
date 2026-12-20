using System.Text.Json.Serialization;

namespace MerryRoll.Domain;

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(ConfigurePlayers), "ConfigurePlayers")]
[JsonDerivedType(typeof(StartGame), "StartGame")]
[JsonDerivedType(typeof(Roll), "Roll")]
[JsonDerivedType(typeof(ResolveField), "ResolveField")]
[JsonDerivedType(typeof(OpenMinigameInput), "OpenMinigameInput")]
[JsonDerivedType(typeof(SubmitAnswer), "SubmitAnswer")]
[JsonDerivedType(typeof(SetVoteTotals), "SetVoteTotals")]
[JsonDerivedType(typeof(PantomimeTimer), "PantomimeTimer")]
[JsonDerivedType(typeof(CloseInput), "CloseInput")]
[JsonDerivedType(typeof(ReopenInput), "ReopenInput")]
[JsonDerivedType(typeof(ConfirmMinigame), "ConfirmMinigame")]
[JsonDerivedType(typeof(ConfirmGift), "ConfirmGift")]
[JsonDerivedType(typeof(UndoGift), "UndoGift")]
[JsonDerivedType(typeof(FinishGifting), "FinishGifting")]
[JsonDerivedType(typeof(Continue), "Continue")]
[JsonDerivedType(typeof(Pause), "Pause")]
[JsonDerivedType(typeof(Resume), "Resume")]
public abstract record GameCommand
{
    /// <summary>Submissions are keyed by (taskId, seat) and must not be lost to a global version check.</summary>
    [JsonIgnore] public virtual bool SkipsVersionCheck => false;
}

public sealed record PlayerSetup(string Name, Figure Figure, int GiftCount);

public sealed record ConfigurePlayers(PlayerSetup[] Players, bool MissionsEnabled = false) : GameCommand;
public sealed record StartGame : GameCommand;
public sealed record Roll(string TurnId) : GameCommand;

public enum FieldOutcome { Done, Correct, Wrong, Skip }
public sealed record ResolveField(string TurnId, FieldOutcome Outcome, int? TargetSeat = null) : GameCommand;

public sealed record OpenMinigameInput(string TaskId) : GameCommand;

public sealed record SubmitAnswer(string TaskId, int Seat, string Value) : GameCommand
{
    public override bool SkipsVersionCheck => true;
}

public sealed record SetVoteTotals(string TaskId, Dictionary<int, int> Totals) : GameCommand;

public enum TimerAction { Start, Pause, Reset }
public sealed record PantomimeTimer(string TaskId, TimerAction Action) : GameCommand;

/// <param name="PantomimeGuesser">First correct guesser; null = not guessed.</param>
/// <param name="ManualWinners">Paper mode for would-rather when only totals are known.</param>
public sealed record CloseInput(string TaskId, int? PantomimeGuesser = null, int[]? ManualWinners = null) : GameCommand;
public sealed record ReopenInput(string TaskId) : GameCommand;
public sealed record ConfirmMinigame(string TaskId) : GameCommand;
public sealed record ConfirmGift(string GiftId) : GameCommand;
public sealed record UndoGift(string GiftId) : GameCommand;
public sealed record FinishGifting : GameCommand;
public sealed record Continue : GameCommand;
public sealed record Pause : GameCommand;
public sealed record Resume : GameCommand;

/// <summary>Who sends a command: the host (iPad) or a controller bound to a seat.</summary>
public sealed record Actor(bool IsHost, int? Seat)
{
    public static Actor Host { get; } = new(true, null);
    public static Actor ForSeat(int seat) => new(false, seat);
}

public enum ErrorCode
{
    Forbidden, WrongPhase, WrongTurn, WrongTask, StaleVersion, InvalidPayload,
    DuplicateFigure, InvalidTarget, InvalidAnswer, GiftsPending, WrongGift, ActiveGameExists, NotFound,
}

public sealed record ApplyResult(GameState? State, ErrorCode? Error, string? Message)
{
    public bool Accepted => Error is null;
    public static ApplyResult Ok(GameState s) => new(s, null, null);
    public static ApplyResult Fail(ErrorCode code, string message) => new(null, code, message);
}
