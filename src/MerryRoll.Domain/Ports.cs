namespace MerryRoll.Domain;

/// <summary>Source of randomness. Die rolls are separated from shuffles so tests can script dice only.</summary>
public interface IRandom
{
    /// <summary>Returns a die value 1..6.</summary>
    int RollDie();

    /// <summary>Returns a value in [0, maxExclusive).</summary>
    int Next(int maxExclusive);
}

public interface IClock
{
    long NowMs { get; }
}

public sealed class SystemRandom : IRandom
{
    public int RollDie() => Random.Shared.Next(1, 7);
    public int Next(int maxExclusive) => Random.Shared.Next(maxExclusive);
}

public sealed class SystemClock : IClock
{
    public long NowMs => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
}
