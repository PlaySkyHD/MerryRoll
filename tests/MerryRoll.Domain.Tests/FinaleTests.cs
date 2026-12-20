using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

public class FinaleTests
{
    internal static GameDriver PlayToFinale(GameDriver d)
    {
        d.Start();
        while (d.State.Phase is not (Phase.FinalQuiz or Phase.MissionReveal))
        {
            switch (d.State.Phase)
            {
                case Phase.AwaitRoll: d.PlayTurn(d.Random.RollDie()); break;
                case Phase.MinigameIntro: d.PlayMinigameNeutral(); break;
                case Phase.GiftOpening: d.OpenAllGifts(); break;
            }
        }
        return d;
    }

    [Fact]
    public void Quiz_gives_one_star_per_correct_answer_then_finished()
    {
        var d = PlayToFinale(new GameDriver());
        d.Host(new Continue());
        var before = d.State.StarsOf(0);
        for (var i = 1; i <= 3; i++)
        {
            Assert.Equal($"quiz{i}", d.State.Task!.TaskId);
            Assert.Equal(Phase.GroupInput, d.State.Phase);
            d.Host(new SubmitAnswer($"quiz{i}", 0, i < 3 ? "1" : "0"));
            d.Host(new CloseInput($"quiz{i}"));
            d.Host(new ConfirmMinigame($"quiz{i}"));
        }
        Assert.Equal(Phase.Finished, d.State.Phase);
        Assert.Equal(before + 2, d.State.StarsOf(0));
    }

    [Fact]
    public void Missions_are_assigned_and_revealed_before_quiz()
    {
        var d = PlayToFinale(new GameDriver(missions: true));
        Assert.Equal(Phase.MissionReveal, d.State.Phase);
        Assert.All(d.State.Players, p => Assert.False(string.IsNullOrEmpty(p.MissionText)));
        Assert.Equal(5, d.State.Players.Select(p => p.MissionId).Distinct().Count());
        d.Host(new Continue());
        Assert.Equal(Phase.FinalQuiz, d.State.Phase);
    }

    [Fact]
    public void Pause_keeps_previous_phase_and_submissions()
    {
        var d = new GameDriver();
        d.Start();
        d.PlayRound();
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new SubmitAnswer("mg1", 0, "5"));
        d.Host(new Pause());
        Assert.Equal(Phase.Paused, d.State.Phase);
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new SubmitAnswer("mg1", 1, "5")).Error);
        d.Host(new Resume());
        Assert.Equal(Phase.GroupInput, d.State.Phase);
        Assert.Single(d.State.Task!.Submissions);
    }

    [Fact]
    public void Trial_rules_play_one_stage_and_a_short_finale()
    {
        var d = new GameDriver(rules: GameRules.Trial);
        d.Start();
        d.PlayRound(); d.PlayMinigameNeutral(); d.PlayRound(); d.PlayMinigameNeutral();
        Assert.Equal(5, d.State.Gifting!.Queue.Count);
        d.OpenAllGifts();
        Assert.Equal(Phase.FinalQuiz, d.State.Phase);
        d.Host(new Continue());
        d.PlayMinigameNeutral();
        Assert.Equal(Phase.Finished, d.State.Phase);
    }

    [Fact]
    public void State_round_trips_through_json()
    {
        var d = new GameDriver(missions: true);
        d.Start();
        d.PlayRound();
        var json = d.State.ToJson();
        var back = GameState.FromJson(json);
        Assert.Equal(json, back.ToJson());
        Assert.Equal(Phase.MinigameIntro, back.Phase);
    }
}
