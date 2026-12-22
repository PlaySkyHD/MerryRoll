using MerryRoll.Domain;

namespace MerryRoll.Server.Hubs;

/// <summary>
/// Input of one shot in a skill duel, so that the board can replay it. Purely cosmetic: it carries no points,
/// is never stored and never logged. <paramref name="Input"/> = the numbers the physics of the game takes.
/// </summary>
public sealed record SkillShot(int V, string? TaskId, string? Game, int Round, int Attempt, int Step, double[]? Input)
{
    /// <summary>Checks that need no game state: version, known game, exact size, finite numbers.</summary>
    public static bool IsWellFormed(SkillShot? s)
    {
        if (s is not { V: 1, TaskId.Length: > 0 and <= 16, Round: > 0, Attempt: >= 0, Step: >= 0, Input: { } input }) return false;
        var (numbers, steps) = s.Game switch
        {
            "targetThrow" => (3, 1),
            "cookieFlick" or "baublePong" => (2, 1),
            "sledGolf" => (2, 4),
            _ => (0, 0),
        };
        return numbers > 0 && input.Length == numbers && s.Step < steps && input.All(x => double.IsFinite(x) && Math.Abs(x) <= 1e6);
    }

    /// <summary>True if <paramref name="seat"/> is still playing exactly this game in the open round.</summary>
    public bool Fits(GameState state, int seat) =>
        state is { Phase: Phase.GroupInput, Task: { Duel: { Stage: DuelStage.RoundOpen } duel } task }
        && GameRules.IsSkillDuel(task.Kind)
        && task.TaskId == TaskId && ViewProjector.SkillGameId(task.Kind) == Game
        && duel.Round == Round && Attempt < (duel.Attempts ?? 0)
        && duel.Seats.Contains(seat) && !duel.Pending.ContainsKey(seat);
}

/// <summary>What the board receives; the seat comes from the sender's connection.</summary>
public sealed record SkillShotView(int V, int Seat, string TaskId, string Game, int Round, int Attempt, int Step, double[] Input);

/// <summary>Per connection: a real game needs well over half a second per shot.</summary>
public sealed class ShotLimiter
{
    public const int Burst = 8;
    public const int WindowMs = 4000;
    private readonly Queue<long> _recent = new();

    public bool Allow(long nowMs)
    {
        while (_recent.TryPeek(out var t) && nowMs - t >= WindowMs) _recent.Dequeue();
        if (_recent.Count >= Burst) return false;
        _recent.Enqueue(nowMs);
        return true;
    }
}
