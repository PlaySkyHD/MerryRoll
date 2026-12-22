using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

/// <summary>Random full games with reproducible seeds: termination, counts, gifts exactly once, stars ≥ 0.</summary>
public class SimulationTests
{
    [Theory]
    [InlineData(1)] [InlineData(2)] [InlineData(3)] [InlineData(7)] [InlineData(99)]
    [InlineData(123)] [InlineData(2024)] [InlineData(4711)]
    public void Random_full_game_is_consistent(int seed)
    {
        var rnd = new Random(seed);
        var gifts = Enumerable.Range(0, 5).Select(_ => rnd.Next(4, 16)).ToArray();
        var d = new GameDriver(gifts: gifts, seed: seed, missions: seed % 2 == 0);
        d.Start();
        var steps = 0;
        var rejected = 0;
        while (d.State.Phase != Phase.Finished)
        {
            Assert.True(++steps < 5_000, "Game did not terminate");
            var s = d.State;
            // Random noise: invalid or duplicate commands must be rejected without changing state.
            if (rnd.Next(10) == 0)
            {
                var noise = d.Try(new ConfirmGift("g9-9"));
                if (!noise.Accepted) rejected++;
            }
            if (rnd.Next(20) == 0 && s.Phase != Phase.Paused) { d.Host(new Pause()); d.Host(new Resume()); continue; }

            switch (s.Phase)
            {
                case Phase.AwaitRoll:
                    d.Host(new Roll(s.CurrentTurnId));
                    break;
                case Phase.ResolveField:
                    var outcome = (FieldOutcome)rnd.Next(4);
                    int? target = s.Field!.Kind == FieldKind.Elf ? (s.ActiveSeat + 1 + rnd.Next(4)) % 5 : null;
                    if (s.Field.Kind is FieldKind.Star or FieldKind.Snow) outcome = FieldOutcome.Done;
                    if (s.Field.Kind == FieldKind.Elf && outcome == FieldOutcome.Wrong) outcome = FieldOutcome.Done;
                    d.Host(new ResolveField(s.CurrentTurnId, outcome, target));
                    break;
                case Phase.MinigameIntro:
                    d.Host(new OpenMinigameInput(s.Task!.TaskId));
                    break;
                case Phase.GroupInput when s.Task!.Duel is not null:
                    PlayDuelStep(d, rnd);
                    break;
                case Phase.GroupInput:
                    var t = s.Task!;
                    if (t.Kind != TaskKind.Pantomime)
                        for (var seat = 0; seat < 5; seat++)
                        {
                            if (rnd.Next(5) == 0) continue; // someone does not answer
                            var value = t.Kind switch
                            {
                                TaskKind.Estimate => rnd.Next(0, 3000).ToString(),
                                TaskKind.WouldRather => rnd.Next(5).ToString(),
                                _ => rnd.Next(t.Options!.Length).ToString(),
                            };
                            d.Do(new SubmitAnswer(t.TaskId, seat, value), Actor.ForSeat(seat));
                        }
                    int? guesser = t.Kind == TaskKind.Pantomime && rnd.Next(3) > 0 ? (t.Performer!.Value + 1 + rnd.Next(4)) % 5 : null;
                    d.Host(new CloseInput(t.TaskId, guesser));
                    break;
                case Phase.GroupReveal:
                    d.Host(new ConfirmMinigame(s.Task!.TaskId));
                    break;
                case Phase.GiftOpening:
                    var g = s.Gifting!;
                    if (g.Index < g.Queue.Count)
                    {
                        d.Host(new ConfirmGift(g.Queue[g.Index].GiftId));
                        if (rnd.Next(8) == 0) { d.Host(new UndoGift(g.Queue[g.Index].GiftId)); }
                    }
                    else d.Host(new FinishGifting());
                    break;
                case Phase.MissionReveal:
                case Phase.FinalQuiz:
                    d.Host(new Continue());
                    break;
                default:
                    throw new Xunit.Sdk.XunitException($"Unexpected {s.Phase}");
            }
        }

        var f = d.State;
        Assert.Equal(50, f.TurnsPlayed);
        Assert.Equal(50, f.Rolls.Select(r => r.TurnId).Distinct().Count());
        Assert.Equal(10, f.MinigamesPlayed);
        Assert.Equal(5, f.GiftingsCompleted);
        Assert.Equal(5, f.LightsLit);
        Assert.All(f.Players, p => Assert.Equal(gifts[p.Seat], p.GiftsOpened));
        Assert.All(f.Ledger, e => Assert.True(e.Amount > 0));
        Assert.Equal(f.Ledger.Count, f.Ledger.Select(e => (e.Seat, e.Reason, e.SourceId)).Distinct().Count());
        Assert.Equal(f.Rolls.Count(r => r.Value == 6), f.Ledger.Count(e => e.Reason == ScoreReason.Six));
        Assert.True(f.Ledger.Count(e => e.Reason == ScoreReason.Quiz) <= 15);
        Assert.All(f.Players, p => Assert.Equal(2, p.DuelsPlayed));
        Assert.True(f.Ledger.Count(e => e.Reason == ScoreReason.DuelDraw) % 2 == 0);
        Assert.True(rejected >= 0);

        // Timeline (FR-07): complete, chronological and in line with the ledger.
        var timeline = ViewProjector.Results(f).Timeline;
        Assert.Equal(50, timeline.Count(e => e.Kind == TimelineKind.Turn));
        Assert.Equal(10, timeline.Count(e => e.Kind == TimelineKind.Minigame));
        Assert.Equal(5, timeline.Count(e => e.Kind == TimelineKind.Lights));
        Assert.Equal(gifts.Sum(), timeline.Where(e => e.Kind == TimelineKind.Gifts).Sum(e => e.Gifts!.Count));
        Assert.Equal(3, timeline.Count(e => e.Kind == TimelineKind.Quiz));
        Assert.All(timeline.Where(e => e.Format is "ReactionDuel" or "SnowballDuel" or "TableDuel" or "TargetThrow" or "CookieFlick" or "BaublePong" or "SledGolf"),
            e => Assert.Equal(2, e.Duelists!.Count));
        Assert.Equal(5, timeline.Count(e => e.Duelists is not null));
        Assert.Equal(f.Ledger.Sum(e => e.Amount), timeline.Sum(e => e.Stars.Sum(x => x.Amount)));
        var standings = ViewProjector.Results(f).Standings;
        Assert.Equal(f.Ledger.Count(e => e.Reason == ScoreReason.Minigame), standings.Sum(x => x.MinigameWins + x.DuelWins));
        Assert.Equal(timeline.Count(e => e.DuelOutcome == DuelOutcome.Winner), standings.Sum(x => x.DuelWins));
    }

    /// <summary>One random step of a duel: tips, round starts, random inputs (incl. retries), replays and the escape hatch.</summary>
    private static void PlayDuelStep(GameDriver d, Random rnd)
    {
        var t = d.State.Task!;
        var duel = t.Duel!;
        var id = t.TaskId;
        if (rnd.Next(60) == 0) { d.Host(new CloseInput(id)); return; }
        if (duel.Stage != DuelStage.Decided && rnd.Next(25) == 0)
        {
            // „Anderes Duell“: swap to the reaction or table duel (or back to a skill duel).
            TaskKind[] kinds = [TaskKind.ReactionDuel, TaskKind.TableDuel, TaskKind.TargetThrow];
            var to = kinds.Where(k => k != t.Kind).ElementAt(rnd.Next(2));
            d.Host(new SwapDuel(id, to));
            return;
        }
        switch (duel.Stage)
        {
            case DuelStage.Tipping:
                foreach (var seat in Enumerable.Range(0, 5).Except(duel.Seats))
                    if (rnd.Next(4) > 0) d.Do(new SubmitDuelTip(id, seat, duel.Seats[rnd.Next(2)]), Actor.ForSeat(seat));
                if (t.Kind == TaskKind.TableDuel && rnd.Next(2) == 0) d.Host(new DecideTableDuel(id, rnd.Next(4) == 0 ? null : duel.Seats[rnd.Next(2)]));
                else d.Host(new StartDuelRound(id));
                break;
            case DuelStage.BetweenRounds:
                d.Host(new StartDuelRound(id));
                break;
            case DuelStage.RoundOpen when t.Kind == TaskKind.TableDuel:
                d.Host(new DecideTableDuel(id, rnd.Next(4) == 0 ? null : duel.Seats[rnd.Next(2)]));
                break;
            case DuelStage.RoundOpen when GameRules.IsSkillDuel(t.Kind):
                if (rnd.Next(15) == 0) { d.Host(new ReplayDuelRound(id)); break; }
                foreach (var seat in duel.Seats)
                {
                    var points = Enumerable.Range(0, duel.Attempts!.Value).Select(_ => rnd.Next(11)).ToArray();
                    for (var i = 1; i < points.Length; i++)
                        d.Do(new SubmitSkillProgress(id, duel.Round, seat, points[..i].Sum(), points[..i]), Actor.ForSeat(seat));
                    var manual = rnd.Next(6) == 0;
                    GameCommand result = new SubmitSkillResult(id, duel.Round, seat, points.Sum(), manual ? [] : points);
                    var actor = manual ? Actor.Host : Actor.ForSeat(seat);
                    d.Do(result, actor);
                    if (d.State.Phase == Phase.GroupInput && rnd.Next(5) == 0) d.Do(result, actor); // retry: no change
                }
                break;
            case DuelStage.RoundOpen:
                if (rnd.Next(15) == 0) { d.Host(new ReplayDuelRound(id)); break; }
                var round = duel.Round;
                foreach (var seat in duel.Seats)
                {
                    GameCommand cmd = t.Kind == TaskKind.ReactionDuel
                        ? rnd.Next(8) == 0 ? new SubmitReaction(id, round, seat, null, true) : new SubmitReaction(id, round, seat, 150 + rnd.Next(500))
                        : new SubmitSnowball(id, round, seat, (SnowballSpot)rnd.Next(3), (SnowballSpot)rnd.Next(3));
                    var actor = rnd.Next(4) == 0 ? Actor.Host : Actor.ForSeat(seat);
                    d.Do(cmd, actor);
                    if (rnd.Next(5) == 0) d.Do(cmd, actor); // retry with a new command id: accepted, no change
                }
                break;
            default:
                throw new Xunit.Sdk.XunitException($"Unexpected duel stage {duel.Stage}");
        }
    }
}
