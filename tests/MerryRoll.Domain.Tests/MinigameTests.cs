using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

public class MinigameTests
{
    private static GameDriver AtMinigame(int number, ContentLibrary? content = null)
    {
        var d = new GameDriver(content: content);
        d.Start();
        while (true)
        {
            if (d.State.Phase == Phase.AwaitRoll) d.PlayTurn(1);
            else if (d.State.Phase == Phase.MinigameIntro && d.State.Task!.Number == number) break;
            else if (d.State.Phase == Phase.MinigameIntro) d.PlayMinigameNeutral();
            else if (d.State.Phase == Phase.GiftOpening) d.OpenAllGifts();
        }
        d.Host(new OpenMinigameInput(d.State.Task!.TaskId));
        return d;
    }

    private static GameDriver EstimateWith1440()
    {
        var content = TestContent.Library with { Estimates = [new EstimateCard("est-001", "Minuten am 24.12.?", 1440, "Minuten", null)] };
        return AtMinigame(1, content);
    }

    [Fact]
    public void T07_estimate_tie_rewards_all_equally_close_tips()
    {
        var d = EstimateWith1440();
        d.Host(new SubmitAnswer("mg1", 0, "1430"));
        d.Host(new SubmitAnswer("mg1", 1, "1450"));
        d.Host(new SubmitAnswer("mg1", 2, "1000"));
        d.Host(new CloseInput("mg1"));
        Assert.Equal([0, 1], d.State.Task!.Result!.Winners);
        Assert.Equal(10, d.State.Task.Result.Distances[0]);
        d.Host(new ConfirmMinigame("mg1"));
        Assert.Equal(2, d.State.Ledger.Where(e => e.Seat == 0 && e.Reason == ScoreReason.Minigame).Sum(e => e.Amount));
        Assert.Equal(2, d.State.Ledger.Where(e => e.Seat == 1 && e.Reason == ScoreReason.Minigame).Sum(e => e.Amount));
        Assert.DoesNotContain(d.State.Ledger, e => e.Seat == 2 && e.Reason == ScoreReason.Minigame);
    }

    [Theory]
    [InlineData("1440")]
    [InlineData("1.440")]
    [InlineData(" 1 440 ")]
    public void Estimate_accepts_common_number_formats(string raw)
    {
        var d = EstimateWith1440();
        d.Host(new SubmitAnswer("mg1", 3, raw));
        d.Host(new SubmitAnswer("mg1", 4, "1441"));
        d.Host(new CloseInput("mg1"));
        Assert.Equal([3], d.State.Task!.Result!.Winners);
    }

    [Fact]
    public void Estimate_rejects_non_numbers()
    {
        var d = EstimateWith1440();
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitAnswer("mg1", 0, "viele")).Error);
    }

    [Fact]
    public void T06_resubmission_replaces_and_controllers_only_submit_for_themselves()
    {
        var d = EstimateWith1440();
        for (var seat = 0; seat < 5; seat++) d.Do(new SubmitAnswer("mg1", seat, $"{1000 + seat}"), Actor.ForSeat(seat));
        d.Do(new SubmitAnswer("mg1", 2, "1400"), Actor.ForSeat(2));
        Assert.Equal(5, d.State.Task!.Submissions.Count);
        Assert.Equal("1400", d.State.Task.Submissions[2]);
        Assert.Equal(ErrorCode.Forbidden, d.Try(new SubmitAnswer("mg1", 3, "1"), Actor.ForSeat(2)).Error);
    }

    [Fact]
    public void Submissions_do_not_depend_on_each_other_even_from_stale_state()
    {
        // Simulates the server applying concurrent submissions sequentially on the latest state.
        var d = EstimateWith1440();
        var baseState = d.State;
        var a = d.Engine.Apply(baseState, new SubmitAnswer("mg1", 0, "1"), Actor.ForSeat(0), d.Random, d.Clock).State!;
        var b = d.Engine.Apply(a, new SubmitAnswer("mg1", 1, "2"), Actor.ForSeat(1), d.Random, d.Clock).State!;
        Assert.Equal(2, b.Task!.Submissions.Count);
    }

    [Fact]
    public void Would_rather_rewards_majority_voters_but_not_the_chosen_person()
    {
        var d = AtMinigame(3);
        Assert.Equal(TaskKind.WouldRather, d.State.Task!.Kind);
        // Mama (1) gets votes from 0, 1, 2; Papa (0) from 3, 4.
        d.Host(new SubmitAnswer("mg3", 0, "1"));
        d.Host(new SubmitAnswer("mg3", 1, "1"));
        d.Host(new SubmitAnswer("mg3", 2, "1"));
        d.Host(new SubmitAnswer("mg3", 3, "0"));
        d.Host(new SubmitAnswer("mg3", 4, "0"));
        d.Host(new CloseInput("mg3"));
        var r = d.State.Task.Result!;
        Assert.Equal(3, r.VoteTotals[1]);
        Assert.Equal(2, r.VoteTotals[0]);
        Assert.Equal([0, 2], r.Winners);
    }

    [Fact]
    public void Would_rather_paper_mode_uses_totals_and_manual_winners()
    {
        var d = AtMinigame(3);
        d.Host(new SetVoteTotals("mg3", new() { [1] = 3, [0] = 2 }));
        d.Host(new CloseInput("mg3", ManualWinners: [3, 4]));
        Assert.Equal([3, 4], d.State.Task!.Result!.Winners);
        Assert.Equal(3, d.State.Task.Result.VoteTotals[1]);
    }

    [Fact]
    public void Pantomime_rewards_performer_and_first_guesser()
    {
        var d = AtMinigame(5);
        var t = d.State.Task!;
        Assert.Equal(TaskKind.Pantomime, t.Kind);
        Assert.Equal(0, t.Performer);
        Assert.NotNull(t.SecretTerm);
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(new CloseInput("mg5", PantomimeGuesser: 0)).Error);
        d.Host(new CloseInput("mg5", PantomimeGuesser: 2));
        d.Host(new ConfirmMinigame("mg5"));
        Assert.Contains(d.State.Ledger, e => e is { Seat: 0, Reason: ScoreReason.Minigame, Amount: 2 });
        Assert.Contains(d.State.Ledger, e => e is { Seat: 2, Reason: ScoreReason.Minigame, Amount: 2 });
    }

    [Fact]
    public void Pantomime_timer_pauses_and_resumes()
    {
        var d = AtMinigame(5);
        d.Host(new PantomimeTimer("mg5", TimerAction.Start));
        d.Clock.NowMs += 10_000;
        d.Host(new PantomimeTimer("mg5", TimerAction.Pause));
        d.Clock.NowMs += 50_000;
        d.Host(new PantomimeTimer("mg5", TimerAction.Start));
        d.Clock.NowMs += 5_000;
        d.Host(new PantomimeTimer("mg5", TimerAction.Pause));
        Assert.Equal(15_000, d.State.Task!.TimerElapsedMs);
    }

    [Fact]
    public void Confirm_books_exactly_once()
    {
        var d = EstimateWith1440();
        d.Host(new SubmitAnswer("mg1", 0, "1440"));
        d.Host(new CloseInput("mg1"));
        d.Host(new ConfirmMinigame("mg1"));
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new ConfirmMinigame("mg1")).Error);
        Assert.Single(d.State.Ledger, e => e.Reason == ScoreReason.Minigame);
    }

    [Fact]
    public void Blizzard_doubles_exactly_the_next_minigame_once()
    {
        var content = TestContent.Library with
        {
            Snow = [new SnowCard("s-bl", "Schneesturm!", SnowEffectType.Blizzard, 0)],
            Estimates = [new EstimateCard("est-001", "x", 1440, null, null)],
        };
        var rules = GameRules.Default with { MinigameOrder = [TaskKind.Estimate, TaskKind.WouldRather] };
        var d = new GameDriver(rules, content);
        d.Start();
        d.PlayTurn(6); // Papa → 6
        for (var i = 1; i < 5; i++) d.PlayTurn(1);
        d.PlayMinigameNeutral(); // mg1 without blizzard
        d.Random.QueueDice(1);
        d.Host(new Roll("s1-r2-p0")); // → 7 snow, blizzard announced
        Assert.True(d.State.BlizzardAnnounced);
        var starsAfterSnow = d.State.StarsOf(0);
        d.Host(new ResolveField("s1-r2-p0", FieldOutcome.Done));
        for (var i = 1; i < 5; i++) d.PlayTurn(1);
        Assert.Equal(2, d.State.Task!.Multiplier);
        d.Host(new OpenMinigameInput("mg2"));
        d.Host(new SubmitAnswer("mg2", 2, "0"));
        d.Host(new SubmitAnswer("mg2", 3, "0"));
        d.Host(new SubmitAnswer("mg2", 4, "1"));
        d.Host(new CloseInput("mg2"));
        d.Host(new ConfirmMinigame("mg2"));
        Assert.Contains(d.State.Ledger, e => e is { Seat: 2, Reason: ScoreReason.Minigame, Amount: 4 });
        Assert.True(d.State.BlizzardUsed);
        Assert.Equal(starsAfterSnow, d.State.StarsOf(0)); // blizzard itself gives no stars to Papa beyond field
        d.OpenAllGifts();
        // Next snow blizzard card becomes star-for-all; next minigame normal.
        d.PlayRound();
        Assert.Equal(1, d.State.Task!.Multiplier);
    }

    [Fact]
    public void Reopen_input_keeps_submissions()
    {
        var d = EstimateWith1440();
        d.Host(new SubmitAnswer("mg1", 0, "1"));
        d.Host(new CloseInput("mg1"));
        d.Host(new ReopenInput("mg1"));
        Assert.Equal(Phase.GroupInput, d.State.Phase);
        Assert.Single(d.State.Task!.Submissions);
    }
}
