using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

public sealed class ScriptedRandom(int seed = 1, params int[] dice) : IRandom
{
    private readonly Queue<int> _dice = new(dice);
    private readonly Random _random = new(seed);

    public void QueueDice(params int[] values) { foreach (var v in values) _dice.Enqueue(v); }

    public int RollDie() => _dice.Count > 0 ? _dice.Dequeue() : _random.Next(1, 7);
    public int Next(int maxExclusive) => _random.Next(maxExclusive);
}

public sealed class FakeClock : IClock
{
    public long NowMs { get; set; } = 1_000_000;
}

public static class TestContent
{
    public static ContentLibrary Library { get; } = new()
    {
        Questions = Enumerable.Range(1, 6).Select(i => new QuestionCard($"q-{i}", $"Frage {i}?", $"Antwort {i}")).ToList(),
        Actions = Enumerable.Range(1, 4).Select(i => new ActionCard($"a-{i}", $"Aufgabe {i}", null)).ToList(),
        Snow = [new SnowCard("s-1", "Stern für alle", SnowEffectType.StarsAll, 1)],
        Estimates = [
            new EstimateCard("est-001", "Wie viele Minuten hat der 24. Dezember?", 1440, "Minuten", null),
            new EstimateCard("est-002", "Schätze 100", 100, null, null),
            new EstimateCard("est-003", "Schätze 200", 200, null, null),
            new EstimateCard("est-004", "Schätze 300", 300, null, null),
        ],
        WouldRather = Enumerable.Range(1, 3).Select(i => new WouldRatherCard($"wr-{i}", $"Wer würde eher {i}?")).ToList(),
        Pantomime = Enumerable.Range(1, 3).Select(i => new PantomimeCard($"p-{i}", $"Begriff {i}")).ToList(),
        FinalQuiz = Enumerable.Range(1, 3).Select(i => new QuizCard($"fq-{i}", $"Quiz {i}?", ["A", "B", "C"], 1)).ToList(),
        Missions = Enumerable.Range(1, 5).Select(i => new MissionCard($"m-{i}", $"Mission {i}")).ToList(),
    };
}

/// <summary>Drives a game through the engine like the host would.</summary>
public sealed class GameDriver
{
    public GameEngine Engine { get; }
    public ScriptedRandom Random { get; }
    public FakeClock Clock { get; } = new();
    public GameState State { get; private set; }

    public GameDriver(GameRules? rules = null, ContentLibrary? content = null, int seed = 1, int[]? gifts = null, bool missions = false)
    {
        Engine = new GameEngine(content ?? TestContent.Library);
        Random = new ScriptedRandom(seed);
        State = GameState.NewLobby(rules ?? GameRules.Default);
        if (gifts is not null || missions)
        {
            var setups = State.Players.Select(p => new PlayerSetup(p.Name, p.Figure, gifts?[p.Seat] ?? p.GiftCount)).ToArray();
            Host(new ConfigurePlayers(setups, missions));
        }
    }

    public ApplyResult Try(GameCommand cmd, Actor? actor = null) =>
        Engine.Apply(State, cmd, actor ?? Actor.Host, Random, Clock);

    public GameState Host(GameCommand cmd) => Do(cmd, Actor.Host);

    public GameState Do(GameCommand cmd, Actor actor)
    {
        var result = Try(cmd, actor);
        Assert.True(result.Accepted, $"{cmd} rejected: {result.Error} {result.Message}");
        State = result.State!;
        return State;
    }

    public void Start() => Host(new StartGame());

    /// <summary>Rolls the given value for the active player and resolves the field neutrally (Skip where possible).</summary>
    public void PlayTurn(int die, FieldOutcome outcome = FieldOutcome.Skip, int? target = null)
    {
        Random.QueueDice(die);
        Host(new Roll(State.CurrentTurnId));
        var kind = State.Field!.Kind;
        var o = kind is FieldKind.Star or FieldKind.Snow ? FieldOutcome.Done : outcome;
        Host(new ResolveField(State.CurrentTurnId, o, kind == FieldKind.Elf && o != FieldOutcome.Skip ? target : null));
    }

    public void PlayRound(int die = 1)
    {
        for (var i = 0; i < State.Rules.SeatCount; i++) PlayTurn(die);
    }

    /// <summary>Plays the current minigame with no winners.</summary>
    public void PlayMinigameNeutral()
    {
        var id = State.Task!.TaskId;
        if (State.Phase == Phase.MinigameIntro) Host(new OpenMinigameInput(id));
        Host(new CloseInput(id));
        Host(new ConfirmMinigame(id));
    }

    public void OpenAllGifts()
    {
        while (State.Gifting!.Index < State.Gifting.Queue.Count)
            Host(new ConfirmGift(State.Gifting.Queue[State.Gifting.Index].GiftId));
        Host(new FinishGifting());
    }
}
