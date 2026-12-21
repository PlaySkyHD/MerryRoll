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
[JsonDerivedType(typeof(SubmitDuelTip), "SubmitDuelTip")]
[JsonDerivedType(typeof(StartDuelRound), "StartDuelRound")]
[JsonDerivedType(typeof(SubmitReaction), "SubmitReaction")]
[JsonDerivedType(typeof(SubmitSnowball), "SubmitSnowball")]
[JsonDerivedType(typeof(ReplayDuelRound), "ReplayDuelRound")]
[JsonDerivedType(typeof(DecideTableDuel), "DecideTableDuel")]
[JsonDerivedType(typeof(SubmitSkillProgress), "SubmitSkillProgress")]
[JsonDerivedType(typeof(SubmitSkillResult), "SubmitSkillResult")]
[JsonDerivedType(typeof(SwapDuel), "SwapDuel")]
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

// ---------- Duels (see openspec/changes/add-duel-minigames/design.md) ----------

/// <summary>A spectator tips which duelist wins. TipSeat null clears the tip. Allowed until the first round starts.</summary>
public sealed record SubmitDuelTip(string TaskId, int Seat, int? TipSeat) : GameCommand
{
    public override bool SkipsVersionCheck => true;
}

/// <summary>Host starts the next duel round (locks tips). Reaction duel: draws a new go delay.</summary>
public sealed record StartDuelRound(string TaskId) : GameCommand;

/// <summary>Reaction measured on the device from its own „JETZT!“. FalseStart = tapped before „JETZT!“ (ReactionMs ignored).</summary>
public sealed record SubmitReaction(string TaskId, int Round, int Seat, int? ReactionMs, bool FalseStart = false) : GameCommand
{
    public override bool SkipsVersionCheck => true;
}

public enum SnowballSpot { Left, Right, Top }

/// <summary>Where the duelist pops out of cover and where they throw (opponent position from the thrower's view).</summary>
public sealed record SubmitSnowball(string TaskId, int Round, int Seat, SnowballSpot Peek, SnowballSpot Throw) : GameCommand
{
    public override bool SkipsVersionCheck => true;
}

/// <summary>Host aborts the open round (no inputs revealed) and immediately starts a new one.</summary>
public sealed record ReplayDuelRound(string TaskId) : GameCommand;

/// <summary>Host decides a table duel; WinnerSeat null = draw („Unentschieden“).</summary>
public sealed record DecideTableDuel(string TaskId, int? WinnerSeat) : GameCommand;

// ---------- Skill duels (see openspec/changes/add-skill-duels/design.md) ----------

/// <summary>Live score of a skill duel game after an attempt (public, display only).</summary>
public sealed record SubmitSkillProgress(string TaskId, int Round, int Seat, int Score, int[] AttemptPoints) : GameCommand
{
    public override bool SkipsVersionCheck => true;
}

/// <summary>Final score of a skill duel game: one value per attempt, Score = sum. The host may send an empty list (manual total).</summary>
public sealed record SubmitSkillResult(string TaskId, int Round, int Seat, int Score, int[] AttemptPoints) : GameCommand
{
    public override bool SkipsVersionCheck => true;
}

/// <summary>Host replaces the current, undecided duel by another duel format („Anderes Duell“).</summary>
public sealed record SwapDuel(string TaskId, TaskKind Kind) : GameCommand;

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
    WrongRound, AlreadySubmitted,
}

public sealed record ApplyResult(GameState? State, ErrorCode? Error, string? Message)
{
    public bool Accepted => Error is null;
    public static ApplyResult Ok(GameState s) => new(s, null, null);
    public static ApplyResult Fail(ErrorCode code, string message) => new(null, code, message);
}
