using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

public class RoundTests
{
    [Fact]
    public void T03_one_stage_has_two_minigames_one_light_and_one_gifting()
    {
        var d = new GameDriver();
        d.Start();
        d.PlayRound();
        Assert.Equal(Phase.MinigameIntro, d.State.Phase);
        Assert.Equal("mg1", d.State.Task!.TaskId);
        d.PlayMinigameNeutral();
        Assert.Equal(Phase.AwaitRoll, d.State.Phase);
        Assert.Equal(2, d.State.Round);
        Assert.Equal(0, d.State.LightsLit);
        d.PlayRound();
        d.PlayMinigameNeutral();
        Assert.Equal(10, d.State.TurnsPlayed);
        Assert.Equal(2, d.State.MinigamesPlayed);
        Assert.Equal(1, d.State.LightsLit);
        Assert.Equal(Phase.GiftOpening, d.State.Phase);
        Assert.Equal(5, d.State.Gifting!.Queue.Count);
    }

    [Fact]
    public void Gifting_rotates_start_per_stage()
    {
        var d = new GameDriver();
        d.Start();
        for (var stage = 1; stage <= 2; stage++)
        {
            d.PlayRound(); d.PlayMinigameNeutral(); d.PlayRound(); d.PlayMinigameNeutral();
            var order = d.State.Gifting!.Queue.Select(g => g.Seat).ToArray();
            var start = stage - 1;
            Assert.Equal(Enumerable.Range(0, 5).Select(i => (start + i) % 5).ToArray(), order);
            d.OpenAllGifts();
        }
    }

    [Fact]
    public void Finish_gifting_requires_all_gifts_and_has_no_timeout()
    {
        var d = new GameDriver();
        d.Start();
        d.PlayRound(); d.PlayMinigameNeutral(); d.PlayRound(); d.PlayMinigameNeutral();
        Assert.Equal(ErrorCode.GiftsPending, d.Try(new FinishGifting()).Error);
        d.Clock.NowMs += 3_600_000;
        Assert.Equal(Phase.GiftOpening, d.State.Phase);
    }

    [Fact]
    public void Gifts_must_be_confirmed_in_order_and_last_one_can_be_undone()
    {
        var d = new GameDriver();
        d.Start();
        d.PlayRound(); d.PlayMinigameNeutral(); d.PlayRound(); d.PlayMinigameNeutral();
        var q = d.State.Gifting!.Queue;
        Assert.Equal(ErrorCode.WrongGift, d.Try(new ConfirmGift(q[1].GiftId)).Error);
        d.Host(new ConfirmGift(q[0].GiftId));
        Assert.Equal(1, d.State.Players[q[0].Seat].GiftsOpened);
        Assert.Equal(ErrorCode.WrongGift, d.Try(new ConfirmGift(q[0].GiftId)).Error);
        d.Host(new UndoGift(q[0].GiftId));
        Assert.Equal(0, d.State.Players[q[0].Seat].GiftsOpened);
    }

    [Fact]
    public void T04_full_game_with_5_6_5_6_5_gifts()
    {
        var d = new GameDriver(gifts: [5, 6, 5, 6, 5], seed: 42);
        d.Start();
        var giftings = 0;
        var confirmed = 0;
        while (d.State.Phase != Phase.FinalQuiz)
        {
            switch (d.State.Phase)
            {
                case Phase.AwaitRoll: d.PlayTurn(d.Random.RollDie()); break;
                case Phase.MinigameIntro: d.PlayMinigameNeutral(); break;
                case Phase.GiftOpening:
                    giftings++;
                    confirmed += d.State.Gifting!.Queue.Count;
                    d.OpenAllGifts();
                    break;
                default: throw new Xunit.Sdk.XunitException($"Unexpected phase {d.State.Phase}");
            }
        }
        Assert.Equal(50, d.State.TurnsPlayed);
        Assert.Equal(50, d.State.Rolls.Count);
        Assert.Equal(10, d.State.MinigamesPlayed);
        Assert.Equal(5, giftings);
        Assert.Equal(5, d.State.LightsLit);
        Assert.Equal(27, confirmed);
        Assert.Equal(27, d.State.Players.Sum(p => p.GiftsOpened));
        Assert.All(d.State.Players, p => Assert.Equal(p.GiftCount, p.GiftsOpened));
    }

    [Fact]
    public void Sixth_gift_comes_after_the_first_pass_in_the_last_stage()
    {
        var d = new GameDriver(gifts: [5, 6, 5, 6, 5]);
        d.Start();
        for (var stage = 1; stage < 5; stage++)
        {
            d.PlayRound(); d.PlayMinigameNeutral(); d.PlayRound(); d.PlayMinigameNeutral(); d.OpenAllGifts();
        }
        d.PlayRound(); d.PlayMinigameNeutral(); d.PlayRound(); d.PlayMinigameNeutral();
        var q = d.State.Gifting!.Queue.Select(g => g.GiftId).ToArray();
        Assert.Equal(["g4-5", "g0-5", "g1-5", "g2-5", "g3-5", "g1-6", "g3-6"], q);
    }

    /// <summary>Gifts per stage for a person with <paramref name="count"/> gifts (RG-05).</summary>
    [Theory]
    [InlineData(4, new[] { 1, 1, 1, 1, 0 })]
    [InlineData(5, new[] { 1, 1, 1, 1, 1 })]
    [InlineData(6, new[] { 1, 1, 1, 1, 2 })]
    [InlineData(7, new[] { 1, 1, 1, 2, 2 })]
    [InlineData(9, new[] { 1, 2, 2, 2, 2 })]
    [InlineData(12, new[] { 2, 2, 2, 3, 3 })]
    [InlineData(15, new[] { 3, 3, 3, 3, 3 })]
    public void Many_gifts_are_spread_over_the_evening(int count, int[] expected)
    {
        var d = new GameDriver(gifts: [count, 5, 4, 6, 5]);
        d.Start();
        var perStage = new List<int>();
        for (var stage = 1; stage <= 5; stage++)
        {
            d.PlayRound(); d.PlayMinigameNeutral(); d.PlayRound(); d.PlayMinigameNeutral();
            var q = d.State.Gifting!.Queue;
            perStage.Add(q.Count(g => g.Seat == 0));
            // In passes: nobody opens a second gift before everybody else had a turn.
            var pass = new int[5];
            var lastPass = 0;
            foreach (var g in q)
            {
                pass[g.Seat]++;
                Assert.True(pass[g.Seat] >= lastPass);
                lastPass = pass[g.Seat];
            }
            d.OpenAllGifts();
        }
        Assert.Equal(expected, perStage);
        Assert.All(d.State.Players, p => Assert.Equal(p.GiftCount, p.GiftsOpened));
    }

    [Theory]
    [InlineData(3)]
    [InlineData(16)]
    public void Gift_counts_outside_4_to_15_are_rejected(int count)
    {
        var d = new GameDriver();
        var setups = d.State.Players.Select(p => new PlayerSetup(p.Name, p.Figure, count)).ToArray();
        Assert.Equal(ErrorCode.InvalidPayload, d.Try(new ConfigurePlayers(setups, false)).Error);
    }

    [Fact]
    public void Lobby_saved_with_the_old_limit_accepts_more_gifts()
    {
        var old = GameState.NewLobby(GameRules.Default with { MaxGifts = 6 });
        Assert.Equal(15, GameState.FromJson(old.ToJson()).Rules.MaxGifts);
        Assert.Equal(1, GameState.FromJson(GameState.NewLobby(GameRules.Trial).ToJson()).Rules.MaxGifts);
    }
}
