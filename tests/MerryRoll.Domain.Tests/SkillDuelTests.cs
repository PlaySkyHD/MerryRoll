using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

/// <summary>Skill duels (openspec/changes/add-skill-duels, MG-18 … MG-24).</summary>
public class SkillDuelTests
{
    private static GameDriver AtDuel(TaskKind kind, ContentLibrary? content = null, int seed = 1)
    {
        var rules = GameRules.Default with { MinigameOrder = [kind, TaskKind.Estimate] };
        var d = new GameDriver(rules, content, seed);
        d.Start();
        d.PlayRound(1);
        Assert.Equal(Phase.MinigameIntro, d.State.Phase);
        return d;
    }

    private static GameDriver Playing(TaskKind kind = TaskKind.TargetThrow, ContentLibrary? content = null)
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

    private static SubmitSkillResult Result(GameDriver d, int seat, params int[] points) =>
        new("mg1", Duel(d).Round, seat, points.Sum(), points);

    private static void Finish(GameDriver d, int seat, params int[] points) => d.Do(Result(d, seat, points), Actor.ForSeat(seat));

    // ---------- Order (MG-07) ----------

    [Fact]
    public void Default_order_has_the_snowball_duel_and_four_skill_duels()
    {
        Assert.Equal(
            [TaskKind.Estimate, TaskKind.SnowballDuel, TaskKind.WouldRather, TaskKind.TargetThrow, TaskKind.Pantomime,
             TaskKind.CookieFlick, TaskKind.Estimate, TaskKind.BaublePong, TaskKind.Pantomime, TaskKind.SledGolf],
            GameRules.Default.MinigameOrder);
        Assert.Equal([TaskKind.TargetThrow, TaskKind.Estimate], GameRules.Trial.MinigameOrder);
        Assert.All([TaskKind.TargetThrow, TaskKind.CookieFlick, TaskKind.BaublePong, TaskKind.SledGolf], k =>
        {
            Assert.True(GameRules.IsDuel(k));
            Assert.True(GameRules.IsSkillDuel(k));
        });
        Assert.False(GameRules.IsSkillDuel(TaskKind.ReactionDuel));
        Assert.Equal((3, 3, 6, 2), (GameRules.Default.SkillAttempts(TaskKind.TargetThrow), GameRules.Default.SkillAttempts(TaskKind.CookieFlick),
            GameRules.Default.SkillAttempts(TaskKind.BaublePong), GameRules.Default.SkillAttempts(TaskKind.SledGolf)));
    }

    [Fact]
    public void Old_snapshot_keeps_its_stored_order()
    {
        // Snapshot JSON written before this change: rules carry the old order, no skill fields anywhere.
        var d = new GameDriver();
        d.Start();
        var json = d.State.ToJson().Replace("\"TargetThrow\"", "\"ReactionDuel\"");
        var old = GameState.FromJson(json);
        Assert.Equal(TaskKind.ReactionDuel, old.Rules.MinigameKind(4));
        Assert.Equal(3, old.Rules.SkillAttempts(TaskKind.TargetThrow)); // missing rule values fall back to defaults
    }

    // ---------- Round start (MG-18) ----------

    [Fact]
    public void Start_draws_a_seed_and_sets_the_attempts_for_both()
    {
        var d = AtDuel(TaskKind.BaublePong);
        Assert.Null(Duel(d).Seed);
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new StartDuelRound("mg1"));
        var duel = Duel(d);
        Assert.Equal(DuelStage.RoundOpen, duel.Stage);
        Assert.True(duel.TipsLocked);
        Assert.InRange(duel.Seed!.Value, 1, int.MaxValue - 1);
        Assert.Equal(6, duel.Attempts);
        Assert.Null(duel.GoDelayMs);
        Assert.Equal("Kugel-Pong", d.State.Task!.Prompt);

        var board = ViewProjector.Board(d.State, "s", SessionKind.Main, "1234", 0, new HashSet<int>()).Minigame!.Duel!.Skill!;
        Assert.Equal(("baublePong", duel.Seed, 6), (board.Game, board.Seed, board.Attempts));
        foreach (var seat in duel.Seats)
        {
            var p = ViewProjector.Player(d.State, "s", seat).Duel!;
            Assert.Equal(duel.Seed, p.Skill!.Seed);
            Assert.True(p.CanSubmit);
        }
    }

    // ---------- Decision and scoring (MG-18, MG-11) ----------

    [Fact]
    public void More_points_win_and_tips_score_on_confirm()
    {
        var d = AtDuel(TaskKind.TargetThrow);
        var (a, b, s) = (A(d), B(d), Spectators(d));
        d.Host(new SubmitDuelTip("mg1", s[0], a));
        d.Host(new SubmitDuelTip("mg1", s[1], b));
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new StartDuelRound("mg1"));
        Finish(d, a, 10, 5, 3);
        Assert.Equal(Phase.GroupInput, d.State.Phase);
        Assert.True(Duel(d).Pending.ContainsKey(a));
        Finish(d, b, 5, 5, 3);

        Assert.Equal(Phase.GroupReveal, d.State.Phase);
        Assert.Equal((DuelOutcome.Winner, (int?)a), (Duel(d).Outcome, Duel(d).WinnerSeat));
        var round = Duel(d).Rounds.Single();
        Assert.Equal(DuelRoundOutcome.Win, round.Outcome);
        Assert.Equal([18, 13], round.Entries.Select(e => e.Score!.Value));
        Assert.Equal([10, 5, 3], round.Entries[0].AttemptPoints!);

        d.Host(new ConfirmMinigame("mg1"));
        Assert.Equal(2, d.State.StarsOf(a));
        Assert.Equal(1, d.State.StarsOf(s[0]));
        Assert.Equal(0, d.State.StarsOf(b) + d.State.StarsOf(s[1]));
        var standings = ViewProjector.Results(d.State).Standings;
        Assert.Equal(1, standings.Single(x => x.Seat == a).DuelWins);
        Assert.Equal(0, standings.Single(x => x.Seat == a).MinigameWins);
        var entry = d.State.Timeline.Single(e => e.Kind == TimelineKind.Minigame);
        Assert.Equal((TaskKind.TargetThrow, DuelOutcome.Winner), (entry.Format!.Value, entry.DuelOutcome!.Value));
        Assert.Null(entry.RoundWins); // a single game has no round score
    }

    [Fact]
    public void Equal_points_are_a_draw()
    {
        var d = Playing();
        var (a, b) = (A(d), B(d));
        Finish(d, a, 5, 10, 0);
        Finish(d, b, 10, 5, 0);
        Assert.Equal(DuelOutcome.Draw, Duel(d).Outcome);
        Assert.Equal(DuelRoundOutcome.NoWinner, Duel(d).Rounds.Single().Outcome);
        d.Host(new ConfirmMinigame("mg1"));
        Assert.Equal((1, 1), (d.State.StarsOf(a), d.State.StarsOf(b)));
        Assert.All(d.State.Ledger, e => Assert.Equal(ScoreReason.DuelDraw, e.Reason));
    }

    // ---------- Live progress (MG-21) ----------

    [Fact]
    public void Progress_is_public_and_replaced_by_the_result()
    {
        var d = Playing();
        var (a, b) = (A(d), B(d));
        d.Do(new SubmitSkillProgress("mg1", 1, a, 5, [5]), Actor.ForSeat(a));
        var lanes = ViewProjector.Board(d.State, "s", SessionKind.Main, "1234", 0, new HashSet<int>()).Minigame!.Duel!.Skill!.Lanes;
        Assert.Equal((a, 5, false), (lanes[0].Seat, lanes[0].Score, lanes[0].Finished));
        Assert.Equal([5], lanes[0].AttemptPoints);
        Assert.Equal((0, 0), (lanes[1].Score, lanes[1].AttemptPoints.Count));
        var spectator = ViewProjector.Player(d.State, "s", Spectators(d)[0]).Duel!.Skill!;
        Assert.Equal(5, spectator.Lanes[0].Score);

        Finish(d, a, 5, 3, 1);
        // A late progress after the own result is accepted without change.
        Assert.True(d.Try(new SubmitSkillProgress("mg1", 1, a, 8, [5, 3]), Actor.ForSeat(a)).Accepted);
        d.Do(new SubmitSkillProgress("mg1", 1, a, 8, [5, 3]), Actor.ForSeat(a));
        lanes = ViewProjector.Board(d.State, "s", SessionKind.Main, "1234", 0, new HashSet<int>()).Minigame!.Duel!.Skill!.Lanes;
        Assert.Equal((9, true), (lanes[0].Score, lanes[0].Finished));
        Assert.True(ViewProjector.Player(d.State, "s", b).Duel!.OpponentSubmitted);
        Assert.False(ViewProjector.Player(d.State, "s", a).Duel!.CanSubmit);
        Assert.Equal(9, ViewProjector.Player(d.State, "s", a).Duel!.MySubmission!.Score);
    }

    [Fact]
    public void Progress_is_validated_like_results()
    {
        var d = Playing();
        var (a, s) = (A(d), Spectators(d));
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitSkillProgress("mg1", 1, a, 5, [5, 0, 0, 0]), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitSkillProgress("mg1", 1, a, 6, [5]), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.Forbidden, d.Try(new SubmitSkillProgress("mg1", 1, s[0], 5, [5]), Actor.ForSeat(s[0])).Error);
        Assert.Equal(ErrorCode.WrongRound, d.Try(new SubmitSkillProgress("mg1", 2, a, 5, [5]), Actor.ForSeat(a)).Error);
        Assert.True(new SubmitSkillProgress("mg1", 1, a, 5, [5]).SkipsVersionCheck);
    }

    // ---------- Result inputs (MG-19, MG-20) ----------

    [Fact]
    public void Result_is_final_per_round_and_idempotent()
    {
        var d = Playing();
        var a = A(d);
        Finish(d, a, 10, 5, 3);
        Assert.True(d.Try(Result(d, a, 10, 5, 3), Actor.ForSeat(a)).Accepted);
        Assert.Equal(ErrorCode.AlreadySubmitted, d.Try(Result(d, a, 10, 10, 10), Actor.ForSeat(a)).Error);
        Assert.True(new SubmitSkillResult("mg1", 1, a, 0, [0, 0, 0]).SkipsVersionCheck);
    }

    [Theory]
    [InlineData(new[] { 5, 5 }, 10)]          // too few attempts
    [InlineData(new[] { 5, 5, 5 }, 14)]       // wrong sum
    [InlineData(new[] { 101, 0, 0 }, 101)]    // above cap
    [InlineData(new[] { -1, 1, 0 }, 0)]       // negative
    public void Invalid_results_are_rejected(int[] points, int score)
    {
        var d = Playing();
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitSkillResult("mg1", 1, A(d), score, points), Actor.ForSeat(A(d))).Error);
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitSkillResult("mg1", 1, A(d), score, points)).Error);
    }

    [Fact]
    public void Roles_and_rounds_are_checked()
    {
        var d = AtDuel(TaskKind.TargetThrow);
        var (a, b, s) = (A(d), B(d), Spectators(d));
        d.Host(new OpenMinigameInput("mg1"));
        Assert.Equal(ErrorCode.WrongRound, d.Try(new SubmitSkillResult("mg1", 0, a, 0, [0, 0, 0]), Actor.ForSeat(a)).Error);
        d.Host(new StartDuelRound("mg1"));
        Assert.Equal(ErrorCode.Forbidden, d.Try(Result(d, s[0], 1, 1, 1), Actor.ForSeat(s[0])).Error);
        Assert.Equal(ErrorCode.Forbidden, d.Try(Result(d, b, 1, 1, 1), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(Result(d, s[0], 1, 1, 1)).Error);
        Assert.Equal(ErrorCode.WrongTask, d.Try(new SubmitReaction("mg1", 1, a, 300), Actor.ForSeat(a)).Error);
        Assert.Equal(ErrorCode.WrongTask, d.Try(new SubmitSkillResult("mg9", 1, a, 0, [0, 0, 0]), Actor.ForSeat(a)).Error);
    }

    [Fact]
    public void Skill_inputs_are_rejected_in_other_duels()
    {
        var rules = GameRules.Default with { MinigameOrder = [TaskKind.ReactionDuel] };
        var d = new GameDriver(rules);
        d.Start();
        d.PlayRound(1);
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new StartDuelRound("mg1"));
        Assert.Equal(ErrorCode.WrongTask, d.Try(new SubmitSkillResult("mg1", 1, A(d), 0, [0, 0, 0])).Error);
        Assert.Equal(ErrorCode.WrongTask, d.Try(new SubmitSkillProgress("mg1", 1, A(d), 0, [])).Error);
    }

    [Fact]
    public void Host_enters_a_total_without_attempts_and_may_replace_a_result()
    {
        var d = Playing();
        var (a, b) = (A(d), B(d));
        Finish(d, a, 10, 5, 3);
        d.Host(new SubmitSkillResult("mg1", 1, a, 12, [])); // correction by the host
        Assert.Equal(12, Duel(d).Pending[a].Score);
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitSkillResult("mg1", 1, b, 301, [])).Error);
        Assert.Equal(ErrorCode.InvalidAnswer, d.Try(new SubmitSkillResult("mg1", 1, b, 12, []), Actor.ForSeat(b)).Error);
        d.Host(new SubmitSkillResult("mg1", 1, b, 13, []));
        Assert.Equal(b, Duel(d).WinnerSeat);
    }

    // ---------- Correction (MG-22) ----------

    [Fact]
    public void Replay_discards_progress_and_results_and_draws_a_new_seed()
    {
        var d = Playing();
        var (a, b) = (A(d), B(d));
        var seed = Duel(d).Seed;
        d.Do(new SubmitSkillProgress("mg1", 1, b, 5, [5]), Actor.ForSeat(b));
        Finish(d, a, 10, 5, 3);
        d.Host(new ReplayDuelRound("mg1"));
        var duel = Duel(d);
        Assert.Equal((2, DuelStage.RoundOpen), (duel.Round, duel.Stage));
        Assert.Empty(duel.Pending);
        Assert.Empty(duel.Progress);
        Assert.Equal(DuelRoundOutcome.Aborted, duel.Rounds.Single().Outcome);
        Assert.NotNull(duel.Seed);
        Assert.NotEqual(seed, duel.Seed);
        Assert.Equal(ErrorCode.WrongRound, d.Try(new SubmitSkillResult("mg1", 1, a, 18, [10, 5, 3]), Actor.ForSeat(a)).Error);
    }

    [Fact]
    public void Reopen_returns_to_the_open_round_and_a_host_correction_decides_again()
    {
        var d = Playing();
        var (a, b) = (A(d), B(d));
        Finish(d, a, 10, 5, 3);
        Finish(d, b, 5, 5, 3);
        Assert.Equal(a, Duel(d).WinnerSeat);
        d.Host(new ReopenInput("mg1"));
        Assert.Equal((Phase.GroupInput, DuelStage.RoundOpen, 1), (d.State.Phase, Duel(d).Stage, Duel(d).Round));
        Assert.Empty(Duel(d).Rounds);
        Assert.Equal(2, Duel(d).Pending.Count);
        d.Host(new SubmitSkillResult("mg1", 1, b, 20, []));
        Assert.Equal(Phase.GroupReveal, d.State.Phase);
        Assert.Equal(b, Duel(d).WinnerSeat);
    }

    [Fact]
    public void Close_input_ends_the_skill_duel_without_stars()
    {
        var d = Playing();
        Finish(d, A(d), 10, 5, 3);
        d.Host(new CloseInput("mg1"));
        Assert.Equal(DuelOutcome.Cancelled, Duel(d).Outcome);
        Assert.Empty(Duel(d).Progress);
        d.Host(new ConfirmMinigame("mg1"));
        Assert.Empty(d.State.Ledger);
    }

    // ---------- Swap (MG-23) ----------

    [Fact]
    public void Swap_keeps_pairing_and_tips_and_reopens_tipping()
    {
        var d = AtDuel(TaskKind.CookieFlick);
        var (a, s) = (A(d), Spectators(d));
        d.Host(new SubmitDuelTip("mg1", s[0], a));
        d.Host(new OpenMinigameInput("mg1"));
        d.Host(new StartDuelRound("mg1"));
        d.Host(new SwapDuel("mg1", TaskKind.ReactionDuel));
        var duel = Duel(d);
        Assert.Equal(TaskKind.ReactionDuel, d.State.Task!.Kind);
        Assert.Equal("Reaktionsduell", d.State.Task.Prompt);
        Assert.Equal(DuelStage.Tipping, duel.Stage);
        Assert.False(duel.TipsLocked);
        Assert.Equal(a, duel.Tips[s[0]]);
        Assert.Empty(duel.Rounds);
        Assert.Null(duel.Seed);
        Assert.All(duel.Seats, x => Assert.Equal(1, d.State.Players[x].DuelsPlayed));
    }

    [Fact]
    public void Swap_drops_inputs_of_the_old_game_and_keeps_counting_rounds()
    {
        var d = Playing(TaskKind.CookieFlick);
        var (a, b) = (A(d), B(d));
        d.Do(new SubmitSkillProgress("mg1", 1, a, 5, [5]), Actor.ForSeat(a));
        Finish(d, b, 1, 1, 1);
        d.Host(new SwapDuel("mg1", TaskKind.ReactionDuel));
        Assert.Equal(ErrorCode.WrongTask, d.Try(new SubmitSkillResult("mg1", 1, a, 3, [1, 1, 1]), Actor.ForSeat(a)).Error);
        Assert.Empty(Duel(d).Pending);
        Assert.Empty(Duel(d).Progress);
        Assert.Equal([a, b], Duel(d).Seats);
        d.Host(new StartDuelRound("mg1"));
        Assert.Equal(2, Duel(d).Round);
        Assert.Equal(ErrorCode.WrongRound, d.Try(new SubmitReaction("mg1", 1, a, 300), Actor.ForSeat(a)).Error);
        Assert.InRange(Duel(d).GoDelayMs!.Value, 2000, 5000);
    }

    [Fact]
    public void Swap_to_table_duel_draws_a_card_and_counts_in_the_timeline()
    {
        var content = TestContent.Library with { TableDuels = [new TableDuelCard("td-1", "Walnuss-Becherwurf", "Werft Walnüsse.", "Becher")] };
        var d = AtDuel(TaskKind.SledGolf, content);
        d.Host(new SwapDuel("mg1", TaskKind.TableDuel));
        Assert.Equal(Phase.MinigameIntro, d.State.Phase);
        Assert.Equal(("td-1", "Walnuss-Becherwurf", "Becher"), (d.State.Task!.CardId, d.State.Task.Prompt, Duel(d).CardMaterial));
        d.Host(new OpenMinigameInput("mg1"));
        var b = B(d);
        d.Host(new DecideTableDuel("mg1", b));
        d.Host(new ConfirmMinigame("mg1"));
        var entry = d.State.Timeline.Single(e => e.Kind == TimelineKind.Minigame);
        Assert.Equal((TaskKind.TableDuel, "Walnuss-Becherwurf"), (entry.Format!.Value, entry.Text));
        Assert.Equal(1, ViewProjector.Results(d.State).Standings.Single(x => x.Seat == b).DuelWins);
    }

    [Fact]
    public void Swap_is_rejected_for_same_or_non_duel_kind_for_phones_and_after_the_decision()
    {
        var d = Playing();
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(new SwapDuel("mg1", TaskKind.TargetThrow)).Error);
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(new SwapDuel("mg1", TaskKind.Estimate)).Error);
        Assert.Equal(ErrorCode.Forbidden, d.Try(new SwapDuel("mg1", TaskKind.TableDuel), Actor.ForSeat(A(d))).Error);
        Finish(d, A(d), 1, 1, 1);
        Finish(d, B(d), 1, 1, 0);
        Assert.Equal(ErrorCode.WrongPhase, d.Try(new SwapDuel("mg1", TaskKind.TableDuel)).Error);
        // Skill duels may also replace one another (e.g. reaction duel → target throw).
        var r = AtDuel(TaskKind.ReactionDuel);
        r.Host(new SwapDuel("mg1", TaskKind.TargetThrow));
        Assert.Equal("Schneeball-Zielwurf", r.State.Task!.Prompt);
    }

    // ---------- Persistence ----------

    [Fact]
    public void Open_round_survives_a_snapshot_round_trip()
    {
        var d = Playing();
        d.Do(new SubmitSkillProgress("mg1", 1, B(d), 5, [5]), Actor.ForSeat(B(d)));
        Finish(d, A(d), 10, 5, 3);
        var copy = GameState.FromJson(d.State.ToJson());
        Assert.Equal(Duel(d).Seed, copy.Task!.Duel!.Seed);
        Assert.Equal(18, copy.Task.Duel.Pending[A(d)].Score);
        Assert.Equal([5], copy.Task.Duel.Progress[B(d)].AttemptPoints!);
    }
}
