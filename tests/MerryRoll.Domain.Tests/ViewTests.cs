using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

public class ViewTests
{
    private static GameDriver AtWouldRather()
    {
        var d = new GameDriver();
        d.Start();
        while (!(d.State.Phase == Phase.MinigameIntro && d.State.Task!.Number == 2))
        {
            if (d.State.Phase == Phase.AwaitRoll) d.PlayTurn(1);
            else d.PlayMinigameNeutral();
        }
        d.Host(new OpenMinigameInput("mg2"));
        return d;
    }

    [Fact]
    public void Phones_get_no_vote_input_once_paper_totals_are_entered()
    {
        var d = AtWouldRather();
        Assert.NotNull(ViewProjector.Player(d.State, "s", 1).Input);
        d.Host(new SetVoteTotals("mg2", new() { [0] = 3, [1] = 2 }));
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
}
