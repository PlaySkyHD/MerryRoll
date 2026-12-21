using System.Text.Json;
using System.Text.Json.Nodes;
using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

/// <summary>Siegerehrung: duel stats (FR-02, MG-11) and the public evening timeline (FR-07–FR-09).</summary>
public class ResultsTimelineTests
{
    private static Standing StandingOf(GameState s, int seat) => ViewProjector.Results(s).Standings.Single(x => x.Seat == seat);
    private static IReadOnlyList<TimelineEntry> Timeline(GameState s) => ViewProjector.Results(s).Timeline;

    private static string BoardJson(GameState s) => JsonSerializer.Serialize(
        ViewProjector.Board(s, "s", SessionKind.Main, "C", 0, new HashSet<int>()), GameState.Json);

    /// <summary>Round 1 (die 1 → question field 1, skipped) and stop at minigame 1.</summary>
    private static GameDriver AtFirstMinigame(params TaskKind[] order)
    {
        var d = new GameDriver(GameRules.Default with { MinigameOrder = order });
        d.Start();
        d.PlayRound(1);
        Assert.Equal(Phase.MinigameIntro, d.State.Phase);
        return d;
    }

    private static int[] Spectators(DuelState duel) => Enumerable.Range(0, 5).Except(duel.Seats).ToArray();

    // ---------- Stats (FR-02) ----------

    [Fact]
    public void Duel_wins_and_correct_tips_are_counted_apart_from_minigame_wins()
    {
        var d = AtFirstMinigame(TaskKind.Estimate, TaskKind.TableDuel);
        d.Host(new OpenMinigameInput("mg1"));
        var answer = d.State.Task!.NumericAnswer!.Value;
        d.Host(new SubmitAnswer("mg1", 0, answer.ToString()));
        d.Host(new CloseInput("mg1"));
        d.Host(new ConfirmMinigame("mg1"));
        d.PlayRound(1);

        var duel = d.State.Task!.Duel!;
        var (a, b) = (duel.Seats[0], duel.Seats[1]);
        var tipper = Spectators(duel)[0];
        d.Host(new OpenMinigameInput("mg2"));
        d.Host(new SubmitDuelTip("mg2", tipper, a));
        d.Host(new DecideTableDuel("mg2", a));
        d.Host(new ConfirmMinigame("mg2"));

        var winner = StandingOf(d.State, a);
        Assert.Equal(1, winner.DuelWins);
        Assert.Equal(a == 0 ? 1 : 0, winner.MinigameWins);
        Assert.Equal(0, StandingOf(d.State, b).DuelWins);
        var tip = StandingOf(d.State, tipper);
        Assert.Equal(1, tip.DuelTipsCorrect);
        Assert.Equal(0, tip.DuelWins);
        Assert.Equal(tipper == 0 ? 1 : 0, tip.MinigameWins);
        if (a != 0 && b != 0) Assert.Equal((1, 0), (StandingOf(d.State, 0).MinigameWins, StandingOf(d.State, 0).DuelWins));
    }

    [Fact]
    public void A_duel_draw_counts_neither_as_duel_win_nor_as_correct_tip()
    {
        var d = AtFirstMinigame(TaskKind.TableDuel);
        var duel = d.State.Task!.Duel!;
        d.Host(new OpenMinigameInput("mg1"));
        foreach (var s in Spectators(duel)) d.Host(new SubmitDuelTip("mg1", s, duel.Seats[0]));
        d.Host(new DecideTableDuel("mg1", null));
        d.Host(new ConfirmMinigame("mg1"));
        Assert.All(ViewProjector.Results(d.State).Standings, x => Assert.Equal((0, 0, 0), (x.DuelWins, x.DuelTipsCorrect, x.MinigameWins)));
    }

    // ---------- Turns (FR-07) ----------

    [Fact]
    public void Turn_entries_carry_roll_field_result_and_star_changes_including_a_snowball()
    {
        var d = new GameDriver(content: TestContent.Library with
        {
            Snow = [new SnowCard("s-ball", "Schneeballtreffer!", SnowEffectType.StealFromLeader, 1)],
        });
        d.Start();
        d.PlayTurn(4, FieldOutcome.Done, target: 1);   // Papa: elf field 4 → star to Mama
        d.PlayTurn(1, FieldOutcome.Wrong);             // Mama: question field 1, wrong
        for (var seat = 2; seat < 5; seat++) d.PlayTurn(1);
        d.PlayMinigameNeutral();
        d.PlayTurn(3);                                 // Papa: 4 → 7 snow field, snowball hits Mama

        var t = Timeline(d.State);
        Assert.Equal(7, t.Count);

        var elf = t[0];
        Assert.Equal((TimelineKind.Turn, 1, 1, 0), (elf.Kind, elf.Stage, elf.Round, elf.Seat));
        Assert.Equal((4, 0, 4, FieldKind.Elf, 1), (elf.Roll, elf.From, elf.To, elf.Field, elf.TargetSeat));
        Assert.Equal([new StarChange(1, 1, ScoreReason.Elf, 0)], elf.Stars);

        var question = t[1];
        Assert.Equal((1, FieldKind.Question, FieldOutcome.Wrong, true), (question.Seat, question.Field, question.Outcome, question.HasSolution));
        Assert.StartsWith("Frage", question.Text);
        Assert.Empty(question.Stars);

        Assert.Equal((TimelineKind.Minigame, 1, 1, "Estimate"), (t[5].Kind, t[5].Number, t[5].Round, t[5].Format));

        var snow = t[6];
        Assert.Equal((TimelineKind.Turn, 1, 2, 0), (snow.Kind, snow.Stage, snow.Round, snow.Seat));
        Assert.Equal((3, 4, 7, FieldKind.Snow, SnowEffectType.StealFromLeader), (snow.Roll, snow.From, snow.To, snow.Field, snow.Snow));
        Assert.Equal("Schneeballtreffer!", snow.Text);
        Assert.Equal(
            new[] { new StarChange(1, -1, ScoreReason.Snow, 0), new StarChange(0, 1, ScoreReason.Snow, 1) }.OrderBy(x => x.Seat),
            snow.Stars.OrderBy(x => x.Seat));

        // Field solutions are never part of the timeline.
        var json = JsonSerializer.Serialize(t, GameState.Json);
        Assert.DoesNotContain("Antwort", json);
    }

    [Fact]
    public void A_six_shows_its_bonus_star_with_the_turn()
    {
        var d = new GameDriver();
        d.Start();
        d.PlayTurn(6); // field 6: question, skipped
        var turn = Assert.Single(Timeline(d.State));
        Assert.Equal((6, 0, 6), (turn.Roll, turn.From, turn.To));
        Assert.Equal([new StarChange(0, 1, ScoreReason.Six, null)], turn.Stars);
    }

    // ---------- Minigames and duels (FR-07) ----------

    [Fact]
    public void Duel_entry_shows_duelists_winner_and_stars_and_a_corrected_decision_is_not_logged()
    {
        var d = AtFirstMinigame(TaskKind.TableDuel);
        var duel = d.State.Task!.Duel!;
        var (a, b) = (duel.Seats[0], duel.Seats[1]);
        var s = Spectators(duel);
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new SubmitDuelTip("mg1", s[0], b));
        d.Host(new SubmitDuelTip("mg1", s[1], a));
        d.Host(new DecideTableDuel("mg1", a));
        d.Host(new ReopenInput("mg1"));
        Assert.DoesNotContain(Timeline(d.State), e => e.Kind == TimelineKind.Minigame);
        d.Host(new DecideTableDuel("mg1", b));
        d.Host(new ConfirmMinigame("mg1"));

        var entry = Assert.Single(Timeline(d.State), e => e.Kind == TimelineKind.Minigame);
        Assert.Equal(("TableDuel", 1, 1, 1), (entry.Format, entry.Number, entry.Stage, entry.Round));
        Assert.Equal([a, b], entry.Duelists);
        Assert.Equal(DuelOutcome.Winner, entry.DuelOutcome);
        Assert.Equal([b], entry.Winners);
        Assert.False(string.IsNullOrEmpty(entry.Text));
        Assert.Equal(
            new[] { new StarChange(b, 2, ScoreReason.Minigame, null), new StarChange(s[0], 1, ScoreReason.DuelTip, null) }.OrderBy(x => x.Seat),
            entry.Stars.OrderBy(x => x.Seat));
    }

    [Fact]
    public void Snowball_duel_entry_has_round_wins_but_no_throws()
    {
        var d = AtFirstMinigame(TaskKind.SnowballDuel);
        var duel = d.State.Task!.Duel!;
        var (a, b) = (duel.Seats[0], duel.Seats[1]);
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new StartDuelRound("mg1"));
        d.Host(new SubmitSnowball("mg1", 1, a, SnowballSpot.Left, SnowballSpot.Top));
        d.Host(new SubmitSnowball("mg1", 1, b, SnowballSpot.Top, SnowballSpot.Right)); // a hits, b misses
        d.Host(new ConfirmMinigame("mg1"));

        var entry = Assert.Single(Timeline(d.State), e => e.Kind == TimelineKind.Minigame);
        Assert.Equal([1, 0], entry.RoundWins);
        Assert.Equal([a], entry.Winners);
        var json = JsonSerializer.Serialize(entry, GameState.Json);
        Assert.DoesNotContain("peek", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("throw", json, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Pantomime_entry_names_performer_guesser_and_the_revealed_term()
    {
        var d = AtFirstMinigame(TaskKind.Pantomime);
        var term = d.State.Task!.SecretTerm;
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new CloseInput("mg1", PantomimeGuesser: 2));
        d.Host(new ConfirmMinigame("mg1"));
        var entry = Assert.Single(Timeline(d.State), e => e.Kind == TimelineKind.Minigame);
        Assert.Equal(("Pantomime", 0, 2, term), (entry.Format, entry.Seat, entry.Guesser, entry.Solution));
        Assert.Equal([0, 2], entry.Winners);
        Assert.Equal(2, entry.Stars.Count);
    }

    [Fact]
    public void Would_rather_entry_shows_the_majority_but_no_single_votes()
    {
        var d = AtFirstMinigame(TaskKind.WouldRather);
        d.Host(new OpenMinigameInput("mg1"));
        int[] votes = [2, 2, 2, 0, 1];
        for (var seat = 0; seat < 5; seat++) d.Do(new SubmitAnswer("mg1", seat, votes[seat].ToString()), Actor.ForSeat(seat));
        d.Host(new CloseInput("mg1"));
        d.Host(new ConfirmMinigame("mg1"));
        var entry = Assert.Single(Timeline(d.State), e => e.Kind == TimelineKind.Minigame);
        Assert.Equal([2], entry.Chosen);
        Assert.Equal([0, 1], entry.Winners);
        var json = JsonSerializer.Serialize(entry, GameState.Json);
        Assert.DoesNotContain("submission", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("vote", json, StringComparison.OrdinalIgnoreCase);
    }

    // ---------- Stage end (FR-07) ----------

    [Fact]
    public void Stage_end_logs_the_lights_and_the_gifts_in_order_without_undone_confirmations()
    {
        var d = new GameDriver();
        d.Start();
        d.PlayRound(1);
        d.PlayMinigameNeutral();
        d.PlayRound(1);
        d.PlayMinigameNeutral();
        Assert.Equal(Phase.GiftOpening, d.State.Phase);
        var first = d.State.Gifting!.Queue[0].GiftId;
        d.Host(new ConfirmGift(first));
        d.Host(new UndoGift(first));
        d.OpenAllGifts();

        var t = Timeline(d.State);
        Assert.Equal(10 + 2 + 2, t.Count);
        var lights = t[^2];
        Assert.Equal((TimelineKind.Lights, 1, 1), (lights.Kind, lights.Stage, lights.Lights));
        var gifts = t[^1];
        Assert.Equal((TimelineKind.Gifts, 1), (gifts.Kind, gifts.Stage));
        Assert.Equal(Enumerable.Range(0, 5).Select(seat => new GiftView(seat, 1)), gifts.Gifts);
    }

    // ---------- Finale (FR-07, FR-08) ----------

    [Fact]
    public void Whole_evening_is_in_the_finished_board_view_without_secrets()
    {
        var d = FinaleTests.PlayToFinale(new GameDriver(missions: true));
        Assert.Null(ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>()).Results);
        while (d.State.Phase is Phase.MissionReveal or Phase.FinalQuiz) d.Host(new Continue());
        for (var i = 1; i <= 3; i++)
        {
            d.Host(new SubmitAnswer($"quiz{i}", 0, "1"));
            d.Host(new SubmitAnswer($"quiz{i}", 1, "2"));
            d.Host(new CloseInput($"quiz{i}"));
            d.Host(new ConfirmMinigame($"quiz{i}"));
        }
        Assert.Equal(Phase.Finished, d.State.Phase);

        var board = ViewProjector.Board(d.State, "s", SessionKind.Main, "C", 0, new HashSet<int>());
        var t = board.Results!.Timeline;
        Assert.Equal(50, t.Count(e => e.Kind == TimelineKind.Turn));
        Assert.Equal(10, t.Count(e => e.Kind == TimelineKind.Minigame));
        Assert.Equal([1, 2, 3, 4, 5], t.Where(e => e.Kind == TimelineKind.Lights).Select(e => e.Lights!.Value));
        Assert.Equal(5, t.Count(e => e.Kind == TimelineKind.Gifts));
        Assert.Equal(d.State.Players.Sum(p => p.GiftCount), t.Where(e => e.Kind == TimelineKind.Gifts).Sum(e => e.Gifts!.Count));

        var quiz = t.Where(e => e.Kind == TimelineKind.Quiz).ToList();
        Assert.Equal([1, 2, 3], quiz.Select(q => q.Number!.Value));
        Assert.All(quiz, q =>
        {
            Assert.Equal("B", q.Solution);
            Assert.Equal([0], q.Winners);
            Assert.Equal([new StarChange(0, 1, ScoreReason.Quiz, null)], q.Stars);
            Assert.StartsWith("Quiz", q.Text);
        });

        // Chronological: stage never decreases.
        Assert.Equal(t.Select(e => e.Stage).Order(), t.Select(e => e.Stage));
        // Every star of the evening appears exactly once in the timeline.
        Assert.Equal(d.State.Ledger.Sum(e => e.Amount), t.Sum(e => e.Stars.Sum(x => x.Amount)));
        Assert.Equal(d.State.Ledger.Count, t.Sum(e => e.Stars.Count));

        var json = BoardJson(d.State);
        foreach (var p in d.State.Players) Assert.DoesNotContain(p.MissionText!, json);
        Assert.DoesNotContain("\"timeline\"", JsonSerializer.Serialize(ViewProjector.Player(d.State, "s", 0), GameState.Json));
    }

    [Fact]
    public void Board_view_has_no_timeline_before_the_finale()
    {
        var d = new GameDriver();
        d.Start();
        d.PlayRound(1);
        Assert.NotEmpty(d.State.Timeline);
        Assert.DoesNotContain("\"timeline\"", BoardJson(d.State));
    }

    // ---------- Compatibility (FR-09) ----------

    [Fact]
    public void Snapshot_without_timeline_loads_and_keeps_playing()
    {
        var d = AtFirstMinigame(TaskKind.TableDuel, TaskKind.Estimate);
        var duel = d.State.Task!.Duel!;
        var tipper = Spectators(duel)[0];
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new SubmitDuelTip("mg1", tipper, duel.Seats[1]));
        d.Host(new DecideTableDuel("mg1", duel.Seats[1]));
        d.Host(new ConfirmMinigame("mg1"));

        var node = JsonNode.Parse(d.State.ToJson())!.AsObject();
        Assert.True(node.Remove("timeline"));
        var old = GameState.FromJson(node.ToJsonString());
        Assert.Empty(old.Timeline);
        Assert.Equal(1, StandingOf(old, duel.Seats[1]).DuelWins);
        Assert.Equal(1, StandingOf(old, tipper).DuelTipsCorrect);

        var next = d.Engine.Apply(old, new Roll(old.CurrentTurnId), Actor.Host, d.Random, d.Clock);
        Assert.True(next.Accepted);
        Assert.Empty(Timeline(next.State!)); // the turn is logged once it is resolved
    }
}
