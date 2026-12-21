using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

public class ViewTests
{
    private static GameDriver AtWouldRather()
    {
        var d = new GameDriver();
        d.Start();
        while (!(d.State.Phase == Phase.MinigameIntro && d.State.Task!.Number == 3))
        {
            if (d.State.Phase == Phase.AwaitRoll) d.PlayTurn(1);
            else if (d.State.Phase == Phase.GiftOpening) d.OpenAllGifts();
            else d.PlayMinigameNeutral();
        }
        d.Host(new OpenMinigameInput("mg3"));
        return d;
    }

    [Fact]
    public void Phones_get_no_vote_input_once_paper_totals_are_entered()
    {
        var d = AtWouldRather();
        Assert.NotNull(ViewProjector.Player(d.State, "s", 1).Input);
        d.Host(new SetVoteTotals("mg3", new() { [0] = 3, [1] = 2 }));
        Assert.Null(ViewProjector.Player(d.State, "s", 1).Input);
        Assert.True(ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()).Minigame!.PaperVotes);
    }

    [Fact]
    public void Board_view_never_contains_votes_missions_or_terms()
    {
        var d = new GameDriver(missions: true);
        d.Start();
        var json = System.Text.Json.JsonSerializer.Serialize(
            ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()), GameState.Json);
        foreach (var p in d.State.Players) Assert.DoesNotContain(p.MissionText!, json);
    }

    private static GameDriver AtOpenDuelRound(TaskKind kind)
    {
        var d = new GameDriver(GameRules.Default with { MinigameOrder = [kind] });
        d.Start();
        d.PlayRound(1);
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new StartDuelRound("mg1"));
        return d;
    }

    private static string BoardJson(GameDriver d) => System.Text.Json.JsonSerializer.Serialize(
        ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()), GameState.Json);

    private static string PlayerJson(GameDriver d, int seat) =>
        System.Text.Json.JsonSerializer.Serialize(ViewProjector.Player(d.State, "s", seat), GameState.Json);

    [Fact]
    public void T09_snowball_choice_stays_secret_until_the_round_resolves()
    {
        var d = AtOpenDuelRound(TaskKind.SnowballDuel);
        var (a, b) = (d.State.Task!.Duel!.Seats[0], d.State.Task.Duel.Seats[1]);
        d.Do(new SubmitSnowball("mg1", 1, a, SnowballSpot.Top, SnowballSpot.Right), Actor.ForSeat(a));

        var board = ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()).Minigame!.Duel!;
        Assert.Equal([true, false], board.Submitted);
        Assert.Empty(board.Rounds);
        foreach (var json in new[] { BoardJson(d), PlayerJson(d, b) }.Concat(Enumerable.Range(0, 5).Where(x => x != a).Select(x => PlayerJson(d, x))))
        {
            Assert.DoesNotContain("\"Top\"", json);
            Assert.DoesNotContain("\"Right\"", json);
        }
        var mine = ViewProjector.Player(d.State, "s", a).Duel!;
        Assert.Equal(SnowballSpot.Top, mine.MySubmission!.Peek);
        Assert.Equal(SnowballSpot.Right, mine.MySubmission.Throw);
        Assert.False(mine.CanSubmit);
        Assert.Null(ViewProjector.Player(d.State, "s", b).Duel!.MySubmission);
        Assert.True(ViewProjector.Player(d.State, "s", b).Duel!.CanSubmit);

        d.Do(new SubmitSnowball("mg1", 1, b, SnowballSpot.Left, SnowballSpot.Left), Actor.ForSeat(b));
        var round = ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()).Minigame!.Duel!.Rounds.Single();
        Assert.Equal(SnowballSpot.Top, round.Entries.Single(e => e.Seat == a).Peek);
        Assert.Equal(SnowballSpot.Right, round.Entries.Single(e => e.Seat == a).Throw);
        Assert.Contains("\"Top\"", PlayerJson(d, b));
    }

    [Fact]
    public void Pending_reaction_time_stays_secret_until_both_submitted()
    {
        var d = AtOpenDuelRound(TaskKind.ReactionDuel);
        var (a, b) = (d.State.Task!.Duel!.Seats[0], d.State.Task.Duel.Seats[1]);
        d.Do(new SubmitReaction("mg1", 1, a, 4321, false), Actor.ForSeat(a));
        Assert.DoesNotContain("4321", BoardJson(d));
        foreach (var seat in Enumerable.Range(0, 5).Where(x => x != a)) Assert.DoesNotContain("4321", PlayerJson(d, seat));
        Assert.Equal(4321, ViewProjector.Player(d.State, "s", a).Duel!.MySubmission!.ReactionMs);

        var block = ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()).Minigame!.Duel!;
        Assert.Equal(d.State.Task.Duel.GoDelayMs, block.GoDelayMs);
        Assert.Equal(1, block.Round);
        Assert.Equal(DuelStage.RoundOpen, block.Stage);

        d.Do(new SubmitReaction("mg1", 1, b, 500, false), Actor.ForSeat(b));
        Assert.Contains("4321", BoardJson(d));
        var after = ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()).Minigame!.Duel!;
        Assert.Equal([0, 1], after.RoundWins);
        Assert.Null(after.GoDelayMs);
        Assert.Equal(2, after.WinsNeeded);
    }

    [Fact]
    public void Duel_views_expose_roles_tips_and_controls()
    {
        var d = new GameDriver(GameRules.Default with { MinigameOrder = [TaskKind.TableDuel] },
            TestContent.Library with { TableDuels = [new TableDuelCard("td-1", "Plätzchen-Turm", "Stapelt!", null)] });
        d.Start();
        d.PlayRound(1);
        var duel = d.State.Task!.Duel!;
        var (a, b) = (duel.Seats[0], duel.Seats[1]);
        var spectator = Enumerable.Range(0, 5).First(x => x != a && x != b);

        var pa = ViewProjector.Player(d.State, "s", a).Duel!;
        Assert.Equal(DuelRole.Duelist, pa.Role);
        Assert.Equal(b, pa.OpponentSeat);
        Assert.False(pa.CanTip);
        Assert.Equal("TableDuel", pa.Format);
        var ps = ViewProjector.Player(d.State, "s", spectator).Duel!;
        Assert.Equal(DuelRole.Spectator, ps.Role);
        Assert.True(ps.CanTip);
        Assert.Null(ps.OpponentSeat);
        Assert.False(ps.CanSubmit);
        Assert.Null(ViewProjector.Player(d.State, "s", spectator).Input);

        d.Do(new SubmitDuelTip("mg1", spectator, b), Actor.ForSeat(spectator));
        Assert.Equal(b, ViewProjector.Player(d.State, "s", spectator).Duel!.MyTip);
        var block = ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()).Minigame!;
        Assert.Equal("TableDuel", block.Format);
        Assert.Equal("Plätzchen-Turm", block.Question);
        Assert.Equal(new TableDuelCardView("td-1", "Plätzchen-Turm", "Stapelt!", null), block.Duel!.Card);
        Assert.Equal(3, block.Duel.Tips.Count);
        Assert.Equal(b, block.Duel.Tips.Single(t => t.Seat == spectator).TipSeat);
        Assert.Null(block.Duel.WinsNeeded);

        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new DecideTableDuel("mg1", b));
        block = ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()).Minigame!;
        Assert.Equal(DuelOutcome.Winner, block.Duel!.Outcome);
        Assert.Equal(b, block.Duel.WinnerSeat);
        Assert.Equal([b], block.Reveal!.Winners);
        Assert.False(ViewProjector.Player(d.State, "s", spectator).Duel!.CanTip);
    }
    [Fact]
    public void Player_duel_view_carries_phone_display_data()
    {
        // CO-05/CO-07: figures for the tip buttons, "<Name> hat gewählt", table card, own stars at the reveal.
        var d = AtOpenDuelRound(TaskKind.SnowballDuel);
        var (a, b) = (d.State.Task!.Duel!.Seats[0], d.State.Task.Duel.Seats[1]);
        var spectator = Enumerable.Range(0, 5).First(x => x != a && x != b);
        var pb = ViewProjector.Player(d.State, "s", b).Duel!;
        Assert.Equal(new[] { ViewProjector.FigureId(d.State.Players[a].Figure), ViewProjector.FigureId(d.State.Players[b].Figure) }, pb.Figures);
        Assert.False(pb.OpponentSubmitted);
        Assert.Null(pb.Card);
        Assert.False(pb.Doubled);
        Assert.Null(pb.MyAward);

        d.Do(new SubmitSnowball("mg1", 1, a, SnowballSpot.Top, SnowballSpot.Right), Actor.ForSeat(a));
        Assert.True(ViewProjector.Player(d.State, "s", b).Duel!.OpponentSubmitted);
        Assert.False(ViewProjector.Player(d.State, "s", a).Duel!.OpponentSubmitted);
        Assert.False(ViewProjector.Player(d.State, "s", spectator).Duel!.OpponentSubmitted);

        // a hits b (b peeks Right), b misses: a wins.
        d.Do(new SubmitSnowball("mg1", 1, b, SnowballSpot.Right, SnowballSpot.Left), Actor.ForSeat(b));
        Assert.Equal(Phase.GroupReveal, d.State.Phase);
        Assert.Equal(d.State.Rules.MinigameStarsPerWinner, ViewProjector.Player(d.State, "s", a).Duel!.MyAward);
        Assert.Equal(0, ViewProjector.Player(d.State, "s", b).Duel!.MyAward);
        Assert.Equal(0, ViewProjector.Player(d.State, "s", spectator).Duel!.MyAward);
    }

    [Fact]
    public void Player_duel_view_shows_the_table_card()
    {
        var d = new GameDriver(GameRules.Default with { MinigameOrder = [TaskKind.TableDuel] },
            TestContent.Library with { TableDuels = [new TableDuelCard("td-1", "Plätzchen-Turm", "Stapelt!", "Plätzchen")] });
        d.Start();
        d.PlayRound(1);
        var a = d.State.Task!.Duel!.Seats[0];
        Assert.Equal(new TableDuelCardView("td-1", "Plätzchen-Turm", "Stapelt!", "Plätzchen"), ViewProjector.Player(d.State, "s", a).Duel!.Card);
    }
}
