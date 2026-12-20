using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

/// <summary>Snow card „Schneeball“: the active seat takes 1 star from the leader among the others.</summary>
public class SnowballTests
{
    private static GameDriver Driver() => new(content: TestContent.Library with
    {
        Snow = [new SnowCard("s-ball", "Schneeballtreffer!", SnowEffectType.StealFromLeader, 1)],
    });

    /// <summary>Round 1: Papa (seat 0) lands on the elf field 4 and gives `elfTarget` a star; the others skip or score.
    /// Round 2: Papa rolls 3 → snow field 7.</summary>
    private static GameDriver PapaHitsSnow(int elfTarget, params int[] correctSeats)
    {
        var d = Driver();
        d.Start();
        d.PlayTurn(4, FieldOutcome.Done, elfTarget);
        for (var seat = 1; seat < 5; seat++)
            d.PlayTurn(1, correctSeats.Contains(seat) ? FieldOutcome.Correct : FieldOutcome.Skip);
        d.PlayMinigameNeutral();
        d.Random.QueueDice(3);
        d.Host(new Roll(d.State.CurrentTurnId));
        Assert.Equal(FieldKind.Snow, d.State.Field!.Kind);
        return d;
    }

    [Fact]
    public void Takes_one_star_from_the_leader_and_gives_it_to_the_active_seat()
    {
        var d = PapaHitsSnow(elfTarget: 1); // Mama 1, everyone else 0
        Assert.Equal(1, d.State.StarsOf(0));
        Assert.Equal(0, d.State.StarsOf(1));
        Assert.Contains(d.State.Ledger, e => e.Seat == 1 && e.Amount == -1 && e.Reason == ScoreReason.Snow && e.FromSeat == 0);
        Assert.Contains(d.State.Ledger, e => e.Seat == 0 && e.Amount == 1 && e.Reason == ScoreReason.Snow && e.FromSeat == 1);
        Assert.Equal(0, StealFromLeaderSum(d));
    }

    [Fact]
    public void On_a_tie_the_next_seat_in_turn_order_after_the_active_one_is_hit()
    {
        var d = PapaHitsSnow(elfTarget: 3, correctSeats: [4]); // Bruder 1, Schwester 1
        Assert.Equal(0, d.State.StarsOf(3));
        Assert.Equal(1, d.State.StarsOf(4));
        Assert.Equal(1, d.State.StarsOf(0));
    }

    [Fact]
    public void Nobody_ahead_means_the_snowball_misses_and_no_star_moves()
    {
        var d = Driver();
        d.Start();
        d.PlayTurn(6); // Papa → 6 (question, skipped) and the bonus star for the six: Papa leads
        for (var seat = 1; seat < 5; seat++) d.PlayTurn(1);
        d.PlayMinigameNeutral();
        var before = d.State.Players.Select(p => d.State.StarsOf(p.Seat)).ToArray();
        d.Random.QueueDice(1);
        d.Host(new Roll(d.State.CurrentTurnId)); // Papa → 7 snow
        Assert.Equal(FieldKind.Snow, d.State.Field!.Kind);
        Assert.Equal(before, d.State.Players.Select(p => d.State.StarsOf(p.Seat)).ToArray());
        Assert.Empty(d.State.Field.AutoAwards);
        Assert.Contains("ins Leere", d.State.Field.Text);
    }

    [Fact]
    public void The_board_view_shows_both_star_movements()
    {
        var d = PapaHitsSnow(elfTarget: 1);
        var board = ViewProjector.Board(d.State, "s", SessionKind.Main, "ABCDEF", 0, new HashSet<int>());
        Assert.Equal("StealFromLeader", board.FieldCard!.SnowEffect);
        Assert.Contains(board.FieldCard.Awards, a => a.Seat == 1 && a.Amount == -1);
        Assert.Contains(board.FieldCard.Awards, a => a.Seat == 0 && a.Amount == 1);
    }

    private static int StealFromLeaderSum(GameDriver d) =>
        d.State.Ledger.Where(e => e.Reason == ScoreReason.Snow).Sum(e => e.Amount);
}
