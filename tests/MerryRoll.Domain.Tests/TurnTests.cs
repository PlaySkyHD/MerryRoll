using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

public class TurnTests
{
    [Fact]
    public void Start_puts_everyone_on_field_zero_with_papa_active()
    {
        var d = new GameDriver();
        d.Start();
        Assert.Equal(Phase.AwaitRoll, d.State.Phase);
        Assert.Equal(0, d.State.ActiveSeat);
        Assert.All(d.State.Players, p => Assert.Equal(0, p.Position));
        Assert.Equal("s1-r1-p0", d.State.CurrentTurnId);
    }

    [Fact]
    public void T01_six_moves_six_gives_one_bonus_and_no_extra_turn_even_when_tapped_twice()
    {
        var d = new GameDriver();
        d.Start();
        d.PlayTurn(1); // Papa
        d.PlayTurn(1); // Mama
        Assert.Equal(2, d.State.ActiveSeat);
        d.Random.QueueDice(6, 6);
        var before = d.State;
        var first = d.Engine.Apply(before, new Roll("s1-r1-p2"), Actor.Host, d.Random, d.Clock);
        var second = d.Engine.Apply(first.State!, new Roll("s1-r1-p2"), Actor.Host, d.Random, d.Clock);

        Assert.True(first.Accepted);
        Assert.False(second.Accepted); // same turn cannot be rolled twice
        Assert.Equal(ErrorCode.WrongPhase, second.Error);
        var s = first.State!;
        Assert.Equal(6, s.Players[2].Position);
        Assert.Single(s.Ledger, e => e.Seat == 2 && e.Reason == ScoreReason.Six);
        Assert.Equal(FieldKind.Question, s.Field!.Kind); // field 6
        Assert.Equal(Phase.ResolveField, s.Phase);
        Assert.Single(s.Rolls, r => r.TurnId == "s1-r1-p2");

        // Finish the field: next seat is active, not Nic again.
        var done = d.Engine.Apply(s, new ResolveField("s1-r1-p2", FieldOutcome.Skip), Actor.Host, d.Random, d.Clock);
        Assert.True(done.Accepted);
        Assert.Equal(3, done.State!.ActiveSeat);
        Assert.Equal(Phase.AwaitRoll, done.State.Phase);
    }

    [Fact]
    public void T02_movement_wraps_around_the_loop()
    {
        var d = new GameDriver();
        d.Start();
        // Move Papa to 22: rounds of 6 + 6 + 6 + 4 for Papa only, others roll 1.
        var target = new[] { 6, 6, 6, 4 };
        foreach (var t in target)
        {
            d.PlayTurn(t);
            for (var i = 1; i < 5; i++) d.PlayTurn(1);
            if (d.State.Phase != Phase.AwaitRoll) { d.PlayMinigameNeutral(); }
            if (d.State.Phase == Phase.GiftOpening) d.OpenAllGifts();
        }
        Assert.Equal(22, d.State.Players[0].Position);
        d.PlayTurn(5);
        Assert.Equal(3, d.State.Players[0].Position);
        Assert.Equal(5, d.State.LastRoll!.Value);
        Assert.Equal(22, d.State.LastRoll.From);
        Assert.Equal(3, d.State.LastRoll.To);
    }

    [Fact]
    public void Controller_cannot_roll()
    {
        var d = new GameDriver();
        d.Start();
        var r = d.Try(new Roll("s1-r1-p0"), Actor.ForSeat(0));
        Assert.Equal(ErrorCode.Forbidden, r.Error);
    }

    [Fact]
    public void Roll_for_wrong_turn_is_rejected()
    {
        var d = new GameDriver();
        d.Start();
        Assert.Equal(ErrorCode.WrongTurn, d.Try(new Roll("s1-r1-p3")).Error);
    }

    [Fact]
    public void Duplicate_figure_is_rejected()
    {
        var d = new GameDriver();
        var setups = d.State.Players.Select(p => new PlayerSetup(p.Name, Figure.Santa, 5)).ToArray();
        Assert.Equal(ErrorCode.DuplicateFigure, d.Try(new ConfigurePlayers(setups)).Error);
    }

    [Theory]
    [InlineData(1, FieldKind.Question)]
    [InlineData(2, FieldKind.Star)]
    [InlineData(3, FieldKind.Action)]
    [InlineData(4, FieldKind.Elf)]
    public void Landing_sets_pending_field(int steps, FieldKind expected)
    {
        var d = new GameDriver();
        d.Start();
        d.Random.QueueDice(steps);
        d.Host(new Roll(d.State.CurrentTurnId));
        Assert.Equal(expected, d.State.Field!.Kind);
    }
}
