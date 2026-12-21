using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

public class DuelTests
{
    /// <summary>Plays one round (die 1 → question fields, skipped: nobody earns stars) and stops at the duel intro.</summary>
    private static GameDriver AtDuel(TaskKind kind, ContentLibrary? content = null, int seed = 1)
    {
        var rules = GameRules.Default with { MinigameOrder = [kind, TaskKind.Estimate] };
        var d = new GameDriver(rules, content, seed);
        d.Start();
        d.PlayRound(1);
        Assert.Equal(Phase.MinigameIntro, d.State.Phase);
        Assert.Equal(kind, d.State.Task!.Kind);
        return d;
    }

    private static GameDriver Playing(TaskKind kind, ContentLibrary? content = null)
    {
        var d = AtDuel(kind, content);
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new StartDuelRound("mg1"));
        return d;
    }

    private static DuelState Duel(GameDriver d) => d.State.Task!.Duel!;
    private static int A(GameDriver d) => Duel(d).Seats[0];
    private static int B(GameDriver d) => Duel(d).Seats[1];
    private static int[] Spectators(GameDriver d) => Enumerable.Range(0, 5).Except(Duel(d).Seats).ToArray();

    private static void React(GameDriver d, int seat, int? ms, bool falseStart = false) =>
        d.Do(new SubmitReaction("mg1", Duel(d).Round, seat, ms, falseStart), Actor.ForSeat(seat));

    private static void Snow(GameDriver d, int seat, SnowballSpot peek, SnowballSpot thr) =>
        d.Do(new SubmitSnowball("mg1", Duel(d).Round, seat, peek, thr), Actor.ForSeat(seat));

    // ---------- Order and pairing ----------

    [Fact]
    public void Default_order_alternates_group_games_and_duels()
    {
        Assert.Equal(
            [TaskKind.Estimate, TaskKind.SnowballDuel, TaskKind.WouldRather, TaskKind.ReactionDuel, TaskKind.Pantomime,
             TaskKind.TableDuel, TaskKind.Estimate, TaskKind.SnowballDuel, TaskKind.Pantomime, TaskKind.ReactionDuel],
            GameRules.Default.MinigameOrder);
        Assert.Equal([TaskKind.SnowballDuel, TaskKind.Estimate], GameRules.Trial.MinigameOrder);
    }

    [Fact]
    public void Duel_starts_with_two_distinct_duelists_and_tipping_stage()
    {
        var d = AtDuel(TaskKind.ReactionDuel);
        var duel = Duel(d);
        Assert.Equal(2, duel.Seats.Length);
        Assert.True(duel.Seats[0] < duel.Seats[1]);
        Assert.Equal(DuelStage.Tipping, duel.Stage);
        Assert.Equal(0, duel.Round);
        Assert.All(duel.Seats, s => Assert.Equal(1, d.State.Players[s].DuelsPlayed));
    }

    [Fact]
    public void Pairing_prefers_fewer_stars_when_duel_counts_are_equal()
    {
        var rules = GameRules.Default with { MinigameOrder = [TaskKind.TableDuel] };
        var d = new GameDriver(rules);
        d.Start();
        // Seats 0, 1, 2 land on star field 2; seats 3 and 4 on a question (skipped).
        d.PlayTurn(2); d.PlayTurn(2); d.PlayTurn(2); d.PlayTurn(1); d.PlayTurn(1);
        Assert.Equal([3, 4], Duel(d).Seats);
    }

    [Fact]
    public void Pairing_prefers_fewer_duels_over_fewer_stars()
    {
        var rules = GameRules.Default with { MinigameOrder = [TaskKind.TableDuel] };
        var d = new GameDriver(rules);
        d.Start();
        d.PlayTurn(2); d.PlayTurn(2); d.PlayTurn(2); d.PlayTurn(1); d.PlayTurn(1);
        d.PlayMinigameNeutral(); // 3 and 4 dueled
        d.PlayRound(1);
        Assert.DoesNotContain(3, Duel(d).Seats);
        Assert.DoesNotContain(4, Duel(d).Seats);
    }

    [Theory]
    [InlineData(1)] [InlineData(2)] [InlineData(3)] [InlineData(42)]
    public void Every_person_duels_exactly_twice_over_the_evening(int seed)
    {
        var d = new GameDriver(seed: seed);
        d.Start();
        var kinds = new List<TaskKind>();
        while (d.State.Phase != Phase.FinalQuiz)
        {
            switch (d.State.Phase)
            {
                case Phase.AwaitRoll: d.PlayTurn(1 + d.Random.Next(6)); break;
                case Phase.MinigameIntro: kinds.Add(d.State.Task!.Kind); d.PlayMinigameNeutral(); break;
                case Phase.GiftOpening: d.OpenAllGifts(); break;
                default: throw new Xunit.Sdk.XunitException($"Unexpected {d.State.Phase}");
            }
        }
        Assert.Equal(GameRules.Default.MinigameOrder, kinds);
        Assert.All(d.State.Players, p => Assert.Equal(2, p.DuelsPlayed));
    }

    // ---------- Tips ----------

    [Fact]
    public void Spectators_tip_from_phone_or_host_and_may_change_until_locked()
    {
        var d = AtDuel(TaskKind.ReactionDuel);
        var (a, b, s) = (A(d), B(d), Spectators(d));
        d.Do(new SubmitDuelTip("mg1", s[0], a), Actor.ForSeat(s[0])); // allowed already in the intro
        d.Host(new OpenMinigameInput("mg1"));
        d.Do(new SubmitDuelTip("mg1", s[0], b), Actor.ForSeat(s[0]));
        d.Host(new SubmitDuelTip("mg1", s[1], a));
        d.Host(new SubmitDuelTip("mg1", s[2], a));
        d.Host(new SubmitDuelTip("mg1", s[2], null)); // cleared again
        Assert.Equal(new Dictionary<int, int> { [s[0]] = b, [s[1]] = a }, Duel(d).Tips);

        d.Host(new StartDuelRound("mg1"));
        Assert.True(Duel(d).TipsLocked);
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new SubmitDuelTip("mg1", s[2], a), Actor.ForSeat(s[2])).Error);
    }

    [Fact]
    public void Tips_are_rejected_for_wrong_actor_duelist_or_target()
    {
        var d = AtDuel(TaskKind.ReactionDuel);
        var (a, b, s) = (A(d), B(d), Spectators(d));
        Assert.Equal(ErrorCode.Forbidden, d.Try(new SubmitDuelTip("mg1", s[0], a), Actor.ForSeat(s[1])).Error);
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(new SubmitDuelTip("mg1", a, b), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(new SubmitDuelTip("mg1", s[0], s[1])).Error);
        Assert.Equal(ErrorCode.WrongTask, d.Try(new SubmitDuelTip("mg9", s[0], a)).Error);
        Assert.True(new SubmitDuelTip("mg1", 0, 1).SkipsVersionCheck);
    }

    // ---------- Reaction duel ----------

    [Fact]
    public void Reaction_round_has_a_go_delay_between_2_and_5_seconds_and_locks_tips()
    {
        var d = Playing(TaskKind.ReactionDuel);
        var duel = Duel(d);
        Assert.Equal(DuelStage.RoundOpen, duel.Stage);
        Assert.Equal(1, duel.Round);
        Assert.InRange(duel.GoDelayMs!.Value, 2000, 5000);
        Assert.True(duel.TipsLocked);
    }

    [Fact]
    public void Faster_reaction_wins_the_round_and_two_round_wins_decide()
    {
        var d = Playing(TaskKind.ReactionDuel);
        var (a, b) = (A(d), B(d));
        React(d, a, 320);
        Assert.Equal(DuelStage.RoundOpen, Duel(d).Stage);
        React(d, b, 410);
        var r1 = Duel(d).Rounds.Single();
        Assert.Equal(DuelRoundOutcome.Win, r1.Outcome);
        Assert.Equal(a, r1.WinnerSeat);
        Assert.Equal(DuelStage.BetweenRounds, Duel(d).Stage);
        Assert.Null(Duel(d).GoDelayMs);

        d.Host(new StartDuelRound("mg1"));
        React(d, a, 500);
        React(d, b, 300);
        d.Host(new StartDuelRound("mg1"));
        React(d, b, 250);
        Assert.Equal(Phase.GroupInput, d.State.Phase);
        React(d, a, 251);

        Assert.Equal(Phase.GroupReveal, d.State.Phase);
        Assert.Equal(DuelStage.Decided, Duel(d).Stage);
        Assert.Equal(DuelOutcome.Winner, Duel(d).Outcome);
        Assert.Equal(b, Duel(d).WinnerSeat);
        Assert.Equal([b], d.State.Task!.Result!.Winners);
        Assert.Equal(3, Duel(d).Rounds.Count);
        // A retry of the deciding input after the reveal started is still idempotent; anything else is rejected.
        Assert.True(d.Try(new SubmitReaction("mg1", 3, a, 251, false), Actor.ForSeat(a)).Accepted);
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new SubmitReaction("mg1", 3, a, 1, false), Actor.ForSeat(a)).Error);
    }

    [Fact]
    public void One_false_start_gives_the_round_to_the_other()
    {
        var d = Playing(TaskKind.ReactionDuel);
        var (a, b) = (A(d), B(d));
        React(d, a, null, falseStart: true);
        React(d, b, 900);
        Assert.Equal(b, Duel(d).Rounds.Single().WinnerSeat);
        Assert.True(Duel(d).Rounds.Single().Entries.Single(e => e.Seat == a).FalseStart);
    }

    [Theory]
    [InlineData(true, true, 0, 0)]
    [InlineData(false, false, 300, 300)]
    public void Double_false_start_or_equal_times_has_no_winner(bool fsA, bool fsB, int msA, int msB)
    {
        var d = Playing(TaskKind.ReactionDuel);
        React(d, A(d), fsA ? null : msA, fsA);
        React(d, B(d), fsB ? null : msB, fsB);
        var r = Duel(d).Rounds.Single();
        Assert.Equal(DuelRoundOutcome.NoWinner, r.Outcome);
        Assert.Null(r.WinnerSeat);
        Assert.Equal(DuelStage.BetweenRounds, Duel(d).Stage);
        d.Host(new StartDuelRound("mg1"));
        Assert.Equal(2, Duel(d).Round);
    }

    [Fact]
    public void Reaction_input_is_validated()
    {
        var d = Playing(TaskKind.ReactionDuel);
        var a = A(d);
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitReaction("mg1", 1, a, null, false), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitReaction("mg1", 1, a, -5, false), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitReaction("mg1", 1, a, 60_001, false), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.WrongTask,
            d.Try(new SubmitSnowball("mg1", 1, a, SnowballSpot.Left, SnowballSpot.Left), Actor.ForSeat(a)).Error);
    }

    [Fact]
    public void Duel_inputs_are_final_idempotent_and_only_for_duelists_of_the_current_round()
    {
        var d = Playing(TaskKind.ReactionDuel);
        var (a, b, s) = (A(d), B(d), Spectators(d));
        Assert.Equal(ErrorCode.Forbidden, d.Try(new SubmitReaction("mg1", 1, a, 300, false), Actor.ForSeat(b)).Error);
        Assert.Equal(ErrorCode.Forbidden, d.Try(new SubmitReaction("mg1", 1, s[0], 300, false), Actor.ForSeat(s[0])).Error);
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(new SubmitReaction("mg1", 1, s[0], 300, false)).Error);
        Assert.Equal(ErrorCode.WrongRound, d.Try(new SubmitReaction("mg1", 2, a, 300, false), Actor.ForSeat(a)).Error);

        React(d, a, 300);
        React(d, a, 300); // same input again: accepted, no change
        Assert.Single(Duel(d).Pending);
        Assert.Equal(ErrorCode.AlreadySubmitted, d.Try(new SubmitReaction("mg1", 1, a, 200, false), Actor.ForSeat(a)).Error);

        d.Host(new SubmitReaction("mg1", 1, b, 400, false)); // host enters for a phone-less duelist
        Assert.Single(Duel(d).Rounds);
        // A late retry of a resolved round with the same value is still accepted; a different one is not.
        Assert.True(d.Try(new SubmitReaction("mg1", 1, a, 300, false), Actor.ForSeat(a)).Accepted);
        Assert.Equal(ErrorCode.WrongRound, d.Try(new SubmitReaction("mg1", 1, a, 100, false), Actor.ForSeat(a)).Error);
        Assert.True(new SubmitReaction("mg1", 1, 0, 1, false).SkipsVersionCheck);
        Assert.True(new SubmitSnowball("mg1", 1, 0, SnowballSpot.Left, SnowballSpot.Left).SkipsVersionCheck);
    }

    [Fact]
    public void Inputs_and_round_starts_are_rejected_in_the_wrong_stage()
    {
        var d = AtDuel(TaskKind.ReactionDuel);
        var a = A(d);
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new StartDuelRound("mg1")).Error); // still intro
        d.Host(new OpenMinigameInput("mg1"));
        Assert.Equal(ErrorCode.WrongRound, d.Try(new SubmitReaction("mg1", 0, a, 300, false), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.Forbidden, d.Try(new StartDuelRound("mg1"), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new ReplayDuelRound("mg1")).Error); // no open round
        d.Host(new StartDuelRound("mg1"));
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new StartDuelRound("mg1")).Error); // round already open
        Assert.Equal(ErrorCode.WrongTask, d.Try(new DecideTableDuel("mg1", a)).Error);
        Assert.Equal(ErrorCode.WrongTask, d.Try(new SubmitAnswer("mg1", a, "1")).Error);
    }

    [Fact]
    public void Host_replay_aborts_the_open_round_and_starts_a_new_one()
    {
        var d = Playing(TaskKind.ReactionDuel);
        var (a, b) = (A(d), B(d));
        React(d, a, 300);
        d.Host(new ReplayDuelRound("mg1"));
        var duel = Duel(d);
        Assert.Equal(DuelRoundOutcome.Aborted, duel.Rounds.Single().Outcome);
        Assert.Empty(duel.Rounds.Single().Entries); // aborted input stays secret
        Assert.Equal(2, duel.Round);
        Assert.Equal(DuelStage.RoundOpen, duel.Stage);
        Assert.Empty(duel.Pending);
        Assert.NotNull(duel.GoDelayMs);
        Assert.Equal(ErrorCode.WrongRound, d.Try(new SubmitReaction("mg1", 1, b, 300, false), Actor.ForSeat(b)).Error);
    }

    // ---------- Snowball duel ----------

    [Fact]
    public void Snowball_exactly_one_hit_decides()
    {
        var d = Playing(TaskKind.SnowballDuel);
        var (a, b) = (A(d), B(d));
        Snow(d, a, SnowballSpot.Left, SnowballSpot.Top);
        Assert.Equal(Phase.GroupInput, d.State.Phase);
        Snow(d, b, SnowballSpot.Top, SnowballSpot.Right);
        var r = Duel(d).Rounds.Single();
        Assert.Equal(DuelRoundOutcome.Win, r.Outcome);
        Assert.Equal(a, r.WinnerSeat);
        Assert.True(r.Entries.Single(e => e.Seat == a).HitOpponent);
        Assert.False(r.Entries.Single(e => e.Seat == b).HitOpponent);
        Assert.Equal(SnowballSpot.Right, r.Entries.Single(e => e.Seat == b).Throw);
        Assert.Equal(Phase.GroupReveal, d.State.Phase);
        Assert.Equal(a, Duel(d).WinnerSeat);
    }

    [Theory]
    [InlineData(SnowballSpot.Left, SnowballSpot.Top, SnowballSpot.Top, SnowballSpot.Left)]   // both hit
    [InlineData(SnowballSpot.Left, SnowballSpot.Right, SnowballSpot.Top, SnowballSpot.Right)] // both miss
    public void Snowball_both_or_no_hit_continues(SnowballSpot pa, SnowballSpot ta, SnowballSpot pb, SnowballSpot tb)
    {
        var d = Playing(TaskKind.SnowballDuel);
        Snow(d, A(d), pa, ta);
        Snow(d, B(d), pb, tb);
        Assert.Equal(DuelRoundOutcome.NoWinner, Duel(d).Rounds.Single().Outcome);
        Assert.Equal(DuelStage.BetweenRounds, Duel(d).Stage);
        Assert.Equal(Phase.GroupInput, d.State.Phase);
    }

    [Fact]
    public void Snowball_five_rounds_without_decision_is_a_draw_and_aborted_rounds_do_not_count()
    {
        var d = Playing(TaskKind.SnowballDuel);
        var (a, b, s) = (A(d), B(d), Spectators(d));
        d.Host(new ReplayDuelRound("mg1"));
        for (var i = 0; i < 5; i++)
        {
            if (i > 0) d.Host(new StartDuelRound("mg1"));
            Snow(d, a, SnowballSpot.Left, SnowballSpot.Left);
            Snow(d, b, SnowballSpot.Left, SnowballSpot.Left); // both hit
        }
        Assert.Equal(Phase.GroupReveal, d.State.Phase);
        Assert.Equal(DuelOutcome.Draw, Duel(d).Outcome);
        Assert.Empty(d.State.Task!.Result!.Winners);
        Assert.Equal(6, Duel(d).Rounds.Count);
    }

    [Fact]
    public void Snowball_choice_is_final_once_locked()
    {
        var d = Playing(TaskKind.SnowballDuel);
        var a = A(d);
        Snow(d, a, SnowballSpot.Left, SnowballSpot.Top);
        Snow(d, a, SnowballSpot.Left, SnowballSpot.Top);
        Assert.Equal(ErrorCode.AlreadySubmitted,
            d.Try(new SubmitSnowball("mg1", 1, a, SnowballSpot.Right, SnowballSpot.Top), Actor.ForSeat(a)).Error);
    }

    // ---------- Table duel ----------

    [Fact]
    public void Table_duel_shows_a_card_and_the_host_decides()
    {
        var content = TestContent.Library with { TableDuels = [new TableDuelCard("td-1", "Walnuss-Becherwurf", "Wer trifft öfter?", "2 Becher, Walnüsse")] };
        var d = AtDuel(TaskKind.TableDuel, content);
        var t = d.State.Task!;
        Assert.Equal("td-1", t.CardId);
        Assert.Equal("Walnuss-Becherwurf", t.Prompt);
        Assert.Equal("Wer trifft öfter?", Duel(d).CardText);
        Assert.Equal("2 Becher, Walnüsse", Duel(d).CardMaterial);
        d.Host(new OpenMinigameInput("mg1"));
        Assert.Equal(ErrorCode.Forbidden, d.Try(new DecideTableDuel("mg1", A(d)), Actor.ForSeat(A(d))).Error);
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(new DecideTableDuel("mg1", Spectators(d)[0])).Error);
        d.Host(new StartDuelRound("mg1"));
        Assert.Equal(DuelStage.RoundOpen, Duel(d).Stage);
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new StartDuelRound("mg1")).Error);
        Assert.Equal(ErrorCode.WrongTask, d.Try(new ReplayDuelRound("mg1")).Error);
        d.Host(new DecideTableDuel("mg1", B(d)));
        Assert.Equal(Phase.GroupReveal, d.State.Phase);
        Assert.Equal(B(d), Duel(d).WinnerSeat);
    }

    [Fact]
    public void Table_duel_can_be_decided_directly_from_tipping_and_locks_tips()
    {
        var d = AtDuel(TaskKind.TableDuel);
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new DecideTableDuel("mg1", null));
        Assert.Equal(DuelOutcome.Draw, Duel(d).Outcome);
        Assert.True(Duel(d).TipsLocked);
        Assert.Equal(ContentLibrary.FallbackTableDuel.Id, d.State.Task!.CardId); // no table duel content in tests → fallback
    }

    // ---------- Scoring ----------

    private static GameDriver DecidedWithTips(TaskKind kind, bool draw, ContentLibrary? content = null, GameDriver? existing = null)
    {
        var d = existing ?? AtDuel(kind, content);
        if (d.State.Phase == Phase.MinigameIntro) d.Host(new OpenMinigameInput(d.State.Task!.TaskId));
        var id = d.State.Task!.TaskId;
        var (a, b, s) = (A(d), B(d), Spectators(d));
        d.Host(new SubmitDuelTip(id, s[0], a));
        d.Host(new SubmitDuelTip(id, s[1], a));
        d.Host(new SubmitDuelTip(id, s[2], b));
        d.Host(new DecideTableDuel(id, draw ? null : a));
        return d;
    }

    [Fact]
    public void Winner_gets_two_and_correct_tips_one_star_booked_on_confirm()
    {
        var d = DecidedWithTips(TaskKind.TableDuel, draw: false);
        var (a, b, s) = (A(d), B(d), Spectators(d));
        Assert.Empty(d.State.Ledger);
        Assert.Equal(
            new[] { new Award(a, 2), new Award(s[0], 1), new Award(s[1], 1) }.OrderBy(x => x.Seat),
            d.State.Task!.Result!.Awards.OrderBy(x => x.Seat));
        d.Host(new ConfirmMinigame("mg1"));
        Assert.Contains(d.State.Ledger, e => e is { Reason: ScoreReason.Minigame, Amount: 2 } && e.Seat == a);
        Assert.Equal(2, d.State.Ledger.Count(e => e.Reason == ScoreReason.DuelTip && e.Amount == 1));
        Assert.Equal(0, d.State.StarsOf(b) + d.State.StarsOf(s[2]));
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new ConfirmMinigame("mg1")).Error);
        Assert.Equal(3, d.State.Ledger.Count);
        var standing = ViewProjector.Results(d.State).Standings.Single(x => x.Seat == a);
        // A duel win is a „Duellsieg“, not a „Minispielsieg“ (FR-02); a correct tip counts as „Tipp richtig“.
        Assert.Equal((0, 1), (standing.MinigameWins, standing.DuelWins));
        var tipper = ViewProjector.Results(d.State).Standings.Single(x => x.Seat == s[0]);
        Assert.Equal((0, 0, 1), (tipper.MinigameWins, tipper.DuelWins, tipper.DuelTipsCorrect));
    }

    [Fact]
    public void Draw_gives_each_duelist_one_star_and_no_tip_is_correct()
    {
        var d = DecidedWithTips(TaskKind.TableDuel, draw: true);
        var (a, b) = (A(d), B(d));
        d.Host(new ConfirmMinigame("mg1"));
        Assert.Equal(1, d.State.StarsOf(a));
        Assert.Equal(1, d.State.StarsOf(b));
        Assert.Equal(2, d.State.Ledger.Count);
        Assert.All(d.State.Ledger, e => Assert.Equal(ScoreReason.DuelDraw, e.Reason));
        Assert.All(ViewProjector.Results(d.State).Standings, x => Assert.Equal((0, 0, 0), (x.MinigameWins, x.DuelWins, x.DuelTipsCorrect)));
    }

    [Fact]
    public void Blizzard_doubles_winner_and_tip_stars()
    {
        var content = TestContent.Library with { Snow = [new SnowCard("s-bl", "Schneesturm!", SnowEffectType.Blizzard, 0)] };
        var rules = GameRules.Default with { MinigameOrder = [TaskKind.TableDuel] };
        var d = new GameDriver(rules, content);
        d.Start();
        d.PlayRound(1);
        d.PlayMinigameNeutral(); // mg1 without blizzard
        d.PlayTurn(6); // Papa: 1 + 6 = 7 → snow: blizzard
        Assert.True(d.State.BlizzardAnnounced);
        for (var i = 1; i < 5; i++) d.PlayTurn(1);
        Assert.Equal(2, d.State.Task!.Multiplier);
        var before = d.State.Players.ToDictionary(p => p.Seat, p => d.State.StarsOf(p.Seat));
        DecidedWithTips(TaskKind.TableDuel, draw: false, existing: d);
        var (a, s) = (A(d), Spectators(d));
        d.Host(new ConfirmMinigame("mg2"));
        Assert.Equal(before[a] + 4, d.State.StarsOf(a));
        Assert.Equal(before[s[0]] + 2, d.State.StarsOf(s[0]));
        Assert.Equal(before[s[2]], d.State.StarsOf(s[2]));
    }

    // ---------- Escape hatch and correction ----------

    [Fact]
    public void Close_input_ends_a_duel_without_stars()
    {
        var d = Playing(TaskKind.SnowballDuel);
        Snow(d, A(d), SnowballSpot.Left, SnowballSpot.Left);
        d.Host(new CloseInput("mg1"));
        Assert.Equal(Phase.GroupReveal, d.State.Phase);
        Assert.Equal(DuelOutcome.Cancelled, Duel(d).Outcome);
        Assert.Equal(DuelRoundOutcome.Aborted, Duel(d).Rounds.Single().Outcome);
        Assert.Empty(d.State.Task!.Result!.Awards);
        d.Host(new ConfirmMinigame("mg1"));
        Assert.Empty(d.State.Ledger);
        Assert.Equal(Phase.AwaitRoll, d.State.Phase);
    }

    [Fact]
    public void Reopen_removes_the_deciding_round()
    {
        var d = Playing(TaskKind.SnowballDuel);
        var (a, b) = (A(d), B(d));
        Snow(d, a, SnowballSpot.Left, SnowballSpot.Top);
        Snow(d, b, SnowballSpot.Top, SnowballSpot.Right);
        d.Host(new ReopenInput("mg1"));
        Assert.Equal(Phase.GroupInput, d.State.Phase);
        Assert.Equal(DuelStage.BetweenRounds, Duel(d).Stage);
        Assert.Empty(Duel(d).Rounds);
        Assert.Null(Duel(d).Outcome);
        Assert.Null(d.State.Task!.Result);
        d.Host(new StartDuelRound("mg1"));
        Assert.Equal(2, Duel(d).Round);
    }

    [Fact]
    public void Reopen_after_table_decision_or_cancel_returns_to_the_duel()
    {
        var d = AtDuel(TaskKind.TableDuel);
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new CloseInput("mg1"));
        d.Host(new ReopenInput("mg1"));
        Assert.Equal(DuelStage.Tipping, Duel(d).Stage);
        Assert.False(Duel(d).TipsLocked);
        d.Host(new DecideTableDuel("mg1", A(d)));
        d.Host(new ReopenInput("mg1"));
        Assert.Equal(DuelStage.RoundOpen, Duel(d).Stage);
        Assert.Null(Duel(d).WinnerSeat);
    }

    [Fact]
    public void Pause_keeps_the_open_round()
    {
        var d = Playing(TaskKind.ReactionDuel);
        React(d, A(d), 300);
        d.Host(new Pause());
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new SubmitReaction("mg1", 1, B(d), 300, false), Actor.ForSeat(B(d))).Error);
        d.Host(new Resume());
        Assert.Single(Duel(d).Pending);
        Assert.Equal(DuelStage.RoundOpen, Duel(d).Stage);
    }
}
