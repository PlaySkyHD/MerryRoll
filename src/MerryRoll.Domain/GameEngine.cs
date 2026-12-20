using System.Globalization;

namespace MerryRoll.Domain;

/// <summary>
/// Pure, deterministic rules engine. <see cref="Apply"/> never mutates its input: it clones the state,
/// applies the command and returns either the next state (version + 1) or a rejection.
/// </summary>
public sealed class GameEngine(ContentLibrary content)
{
    private readonly ContentLibrary _content = content;

    public ApplyResult Apply(GameState state, GameCommand command, Actor actor, IRandom random, IClock clock)
    {
        var s = state.Clone();
        var ctx = new Ctx(s, actor, random, clock, _content);
        var error = command switch
        {
            ConfigurePlayers c => ctx.Configure(c),
            StartGame => ctx.Start(),
            Roll c => ctx.Roll(c),
            ResolveField c => ctx.Resolve(c),
            OpenMinigameInput c => ctx.OpenInput(c),
            SubmitAnswer c => ctx.Submit(c),
            SetVoteTotals c => ctx.SetVotes(c),
            PantomimeTimer c => ctx.Timer(c),
            CloseInput c => ctx.Close(c),
            ReopenInput c => ctx.Reopen(c),
            ConfirmMinigame c => ctx.ConfirmMinigame(c),
            ConfirmGift c => ctx.ConfirmGift(c),
            UndoGift c => ctx.UndoGift(c),
            FinishGifting => ctx.FinishGifting(),
            Continue => ctx.Continue(),
            Pause => ctx.Pause(),
            Resume => ctx.Resume(),
            _ => Fail(ErrorCode.InvalidPayload, "Unbekannter Befehl"),
        };
        if (error is not null) return error;
        s.Version = state.Version + 1;
        return ApplyResult.Ok(s);
    }

    private static ApplyResult Fail(ErrorCode code, string message) => ApplyResult.Fail(code, message);

    private sealed class Ctx(GameState s, Actor actor, IRandom rng, IClock clock, ContentLibrary content)
    {
        private GameRules R => s.Rules;

        private ApplyResult? RequireHost() =>
            actor.IsHost ? null : Fail(ErrorCode.Forbidden, "Nur die Spielleitung darf das.");

        private ApplyResult? RequirePhase(params Phase[] phases) =>
            phases.Contains(s.Phase) ? null : Fail(ErrorCode.WrongPhase, $"Nicht möglich in Phase {s.Phase}.");

        private ApplyResult? RequireTask(string taskId) =>
            s.Task?.TaskId == taskId ? null : Fail(ErrorCode.WrongTask, "Diese Aufgabe ist nicht mehr aktiv.");

        // ---------- Lobby ----------

        public ApplyResult? Configure(ConfigurePlayers c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.Lobby)) is { } e) return e;
            if (c.Players.Length != R.SeatCount)
                return Fail(ErrorCode.InvalidPayload, $"Es werden genau {R.SeatCount} Plätze benötigt.");
            if (c.Players.Select(p => p.Figure).Distinct().Count() != c.Players.Length)
                return Fail(ErrorCode.DuplicateFigure, "Jede Figur darf nur einmal gewählt werden.");
            foreach (var p in c.Players)
            {
                var name = p.Name?.Trim() ?? "";
                if (name.Length is 0 || name.Length > R.MaxNameLength)
                    return Fail(ErrorCode.InvalidPayload, $"Namen müssen 1–{R.MaxNameLength} Zeichen lang sein.");
                if (p.GiftCount < R.MinGifts || p.GiftCount > R.MaxGifts)
                    return Fail(ErrorCode.InvalidPayload, $"Geschenke: {R.MinGifts}–{R.MaxGifts}.");
                if (!Enum.IsDefined(p.Figure)) return Fail(ErrorCode.InvalidPayload, "Unbekannte Figur.");
            }
            for (var i = 0; i < c.Players.Length; i++)
            {
                s.Players[i].Name = c.Players[i].Name.Trim();
                s.Players[i].Figure = c.Players[i].Figure;
                s.Players[i].GiftCount = c.Players[i].GiftCount;
            }
            s.MissionsEnabled = c.MissionsEnabled;
            return null;
        }

        public ApplyResult? Start()
        {
            if ((RequireHost() ?? RequirePhase(Phase.Lobby)) is { } e) return e;
            s.Decks = new Decks
            {
                Questions = NewDeck(content.Questions),
                Actions = NewDeck(content.Actions),
                Snow = NewDeck(content.Snow),
                Estimates = NewDeck(content.Estimates),
                WouldRather = NewDeck(content.WouldRather),
                Pantomime = NewDeck(content.Pantomime),
                FinalQuiz = NewDeck(content.FinalQuiz),
            };
            if (s.MissionsEnabled)
            {
                var missions = NewDeck(content.Missions);
                foreach (var p in s.Players)
                {
                    var m = missions.Cards.Count > 0 ? Draw(missions, null) : null;
                    p.MissionId = m?.Id;
                    p.MissionText = m?.Text;
                }
            }
            s.Stage = 1;
            s.Round = 1;
            s.TurnInRound = 0;
            s.Phase = Phase.AwaitRoll;
            return null;
        }

        // ---------- Turns ----------

        public ApplyResult? Roll(Roll c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.AwaitRoll)) is { } e) return e;
            if (c.TurnId != s.CurrentTurnId) return Fail(ErrorCode.WrongTurn, "Dieser Zug ist nicht dran.");

            var seat = s.ActiveSeat;
            var player = s.Players[seat];
            var value = rng.RollDie();
            if (value is < 1 or > 6) throw new InvalidOperationException($"Die returned {value}");
            var from = player.Position;
            var to = (from + value) % R.BoardSize;
            player.Position = to;
            var roll = new RollInfo(c.TurnId, seat, value, from, to, value == 6);
            s.LastRoll = roll;
            s.Rolls.Add(roll);
            if (value == 6) Book(seat, R.BonusStarsOnSix, ScoreReason.Six, c.TurnId);

            var kind = R.Board[to];
            var field = new PendingField { TurnId = c.TurnId, Kind = kind };
            switch (kind)
            {
                case FieldKind.Star:
                    field.AutoAwards.Add(Book(seat, R.FieldStars, ScoreReason.Field, c.TurnId));
                    break;
                case FieldKind.Question:
                    var q = Draw(s.Decks.Questions, ContentLibrary.FallbackQuestion);
                    (field.CardId, field.Text, field.Answer) = (q.Id, q.Text, q.Answer);
                    break;
                case FieldKind.Action:
                    var a = Draw(s.Decks.Actions, ContentLibrary.FallbackAction);
                    (field.CardId, field.Text, field.Alternative) = (a.Id, a.Text, a.Alternative);
                    break;
                case FieldKind.Elf:
                    field.Text = "Wichtelzeit! Verschenke einen Stern an eine andere Person.";
                    break;
                case FieldKind.Snow:
                    ApplySnow(field, seat, c.TurnId);
                    break;
            }
            s.Field = field;
            s.Phase = Phase.ResolveField;
            return null;
        }

        private void ApplySnow(PendingField field, int seat, string turnId)
        {
            var card = Draw(s.Decks.Snow, ContentLibrary.FallbackSnow);
            var effect = card.Effect;
            var text = card.Text;
            if (effect == SnowEffectType.Blizzard)
            {
                if (s.BlizzardUsed || s.BlizzardAnnounced || s.MinigamesPlayed >= R.TotalMinigames)
                {
                    effect = SnowEffectType.StarsAll;
                    text = ContentLibrary.FallbackSnow.Text;
                }
                else
                {
                    s.BlizzardAnnounced = true;
                }
            }
            var amount = Math.Max(card.Amount, 1);
            var source = $"{turnId}:snow";
            switch (effect)
            {
                case SnowEffectType.StarsAll:
                    foreach (var p in s.Players) field.AutoAwards.Add(Book(p.Seat, amount, ScoreReason.Snow, source));
                    break;
                case SnowEffectType.StarsSelf:
                    field.AutoAwards.Add(Book(seat, amount, ScoreReason.Snow, source));
                    break;
                case SnowEffectType.StarsLowest:
                    var min = s.Players.Min(p => s.StarsOf(p.Seat));
                    foreach (var p in s.Players.Where(p => s.StarsOf(p.Seat) == min).ToList())
                        field.AutoAwards.Add(Book(p.Seat, amount, ScoreReason.Snow, source));
                    break;
                case SnowEffectType.StealFromLeader:
                    // Hits whoever leads among the others, only if they are ahead of the active seat;
                    // on a tie the next seat in turn order. Never more than the leader has.
                    var mine = s.StarsOf(seat);
                    var victim = Enumerable.Range(1, s.Players.Count - 1)
                        .Select(i => s.Players[(seat + i) % s.Players.Count].Seat)
                        .Where(o => s.StarsOf(o) > mine)
                        .OrderByDescending(o => s.StarsOf(o))
                        .Cast<int?>()
                        .FirstOrDefault();
                    if (victim is int v)
                    {
                        var taken = Math.Min(amount, s.StarsOf(v));
                        field.AutoAwards.Add(Book(v, -taken, ScoreReason.Snow, source, seat));
                        field.AutoAwards.Add(Book(seat, taken, ScoreReason.Snow, source, v));
                    }
                    else
                    {
                        text += " Aber niemand hat mehr Sterne als du – der Schneeball fliegt ins Leere.";
                    }
                    break;
            }
            (field.CardId, field.Text, field.SnowEffect) = (card.Id, text, effect);
        }

        public ApplyResult? Resolve(ResolveField c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.ResolveField)) is { } e) return e;
            if (c.TurnId != s.CurrentTurnId || s.Field?.TurnId != c.TurnId)
                return Fail(ErrorCode.WrongTurn, "Dieser Zug ist nicht dran.");
            var seat = s.ActiveSeat;
            switch (s.Field.Kind)
            {
                case FieldKind.Question:
                    if (c.Outcome == FieldOutcome.Correct) Book(seat, R.FieldStars, ScoreReason.Field, c.TurnId);
                    break;
                case FieldKind.Action:
                    if (c.Outcome is FieldOutcome.Correct or FieldOutcome.Done) Book(seat, R.FieldStars, ScoreReason.Field, c.TurnId);
                    break;
                case FieldKind.Elf:
                    if (c.Outcome != FieldOutcome.Skip)
                    {
                        if (c.TargetSeat is not { } t || t == seat || t < 0 || t >= R.SeatCount)
                            return Fail(ErrorCode.InvalidTarget, "Bitte eine andere Person wählen.");
                        Book(t, R.FieldStars, ScoreReason.Elf, c.TurnId, seat);
                    }
                    break;
            }
            s.Field = null;
            s.TurnsPlayed++;
            s.TurnInRound++;
            if (s.TurnInRound < R.SeatCount)
            {
                s.Phase = Phase.AwaitRoll;
            }
            else
            {
                StartMinigame();
            }
            return null;
        }

        // ---------- Minigames ----------

        private void StartMinigame()
        {
            var number = s.MinigamesPlayed + 1;
            var kind = R.MinigameOrder[(number - 1) % R.MinigameOrder.Length];
            var task = new TaskState { TaskId = $"mg{number}", Kind = kind, Number = number };
            switch (kind)
            {
                case TaskKind.Estimate:
                    var est = Draw(s.Decks.Estimates, ContentLibrary.FallbackEstimate);
                    (task.CardId, task.Prompt, task.NumericAnswer, task.Unit, task.Explanation) =
                        (est.Id, est.Question, est.Answer, est.Unit, est.Explanation);
                    break;
                case TaskKind.WouldRather:
                    var wr = Draw(s.Decks.WouldRather, ContentLibrary.FallbackWouldRather);
                    (task.CardId, task.Prompt) = (wr.Id, wr.Text);
                    break;
                case TaskKind.Pantomime:
                    var pa = Draw(s.Decks.Pantomime, ContentLibrary.FallbackPantomime);
                    task.CardId = pa.Id;
                    task.SecretTerm = pa.Term;
                    task.Performer = s.PantomimesPlayed % R.SeatCount;
                    task.Prompt = "Pantomime";
                    break;
            }
            if (s.BlizzardAnnounced)
            {
                task.Multiplier = R.BlizzardMultiplier;
                s.BlizzardAnnounced = false;
                s.BlizzardUsed = true;
            }
            s.Task = task;
            s.Phase = Phase.MinigameIntro;
        }

        private void StartQuizQuestion()
        {
            var q = Draw(s.Decks.FinalQuiz, ContentLibrary.FallbackQuiz);
            s.Task = new TaskState
            {
                TaskId = $"quiz{s.QuizIndex + 1}",
                Kind = TaskKind.Quiz,
                Number = s.QuizIndex + 1,
                CardId = q.Id,
                Prompt = q.Question,
                Options = q.Options,
                CorrectIndex = q.CorrectIndex,
            };
            s.Phase = Phase.GroupInput;
        }

        public ApplyResult? OpenInput(OpenMinigameInput c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.MinigameIntro) ?? RequireTask(c.TaskId)) is { } e) return e;
            s.Phase = Phase.GroupInput;
            return null;
        }

        public ApplyResult? Submit(SubmitAnswer c)
        {
            if ((RequirePhase(Phase.GroupInput) ?? RequireTask(c.TaskId)) is { } e) return e;
            if (!actor.IsHost && actor.Seat != c.Seat) return Fail(ErrorCode.Forbidden, "Nur für den eigenen Platz.");
            if (c.Seat < 0 || c.Seat >= R.SeatCount) return Fail(ErrorCode.InvalidPayload, "Unbekannter Platz.");
            var t = s.Task!;
            string normalized;
            switch (t.Kind)
            {
                case TaskKind.Estimate:
                    if (ParseEstimate(c.Value) is not { } n) return Fail(ErrorCode.InvalidAnswer, "Bitte eine ganze Zahl eingeben.");
                    normalized = n.ToString(CultureInfo.InvariantCulture);
                    break;
                case TaskKind.WouldRather:
                    if (!int.TryParse(c.Value, out var vote) || vote < 0 || vote >= R.SeatCount)
                        return Fail(ErrorCode.InvalidAnswer, "Bitte eine Person wählen.");
                    normalized = vote.ToString(CultureInfo.InvariantCulture);
                    break;
                case TaskKind.Quiz:
                    if (!int.TryParse(c.Value, out var opt) || opt < 0 || opt >= (t.Options?.Length ?? 0))
                        return Fail(ErrorCode.InvalidAnswer, "Bitte eine Antwort wählen.");
                    normalized = opt.ToString(CultureInfo.InvariantCulture);
                    break;
                default:
                    return Fail(ErrorCode.WrongPhase, "Bei der Pantomime wird nichts abgegeben.");
            }
            t.Submissions[c.Seat] = normalized;
            return null;
        }

        public static long? ParseEstimate(string? raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return null;
            var cleaned = new string(raw.Where(ch => ch is not ('.' or ' ' or '\'' or ' ' or ' ')).ToArray());
            return long.TryParse(cleaned, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var v) ? v : null;
        }

        public ApplyResult? SetVotes(SetVoteTotals c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.GroupInput) ?? RequireTask(c.TaskId)) is { } e) return e;
            if (s.Task!.Kind != TaskKind.WouldRather) return Fail(ErrorCode.WrongTask, "Nur bei „Wer würde eher?“.");
            if (c.Totals.Any(kv => kv.Key < 0 || kv.Key >= R.SeatCount || kv.Value < 0))
                return Fail(ErrorCode.InvalidPayload, "Ungültige Stimmen.");
            s.Task.ManualVoteTotals = new Dictionary<int, int>(c.Totals);
            return null;
        }

        public ApplyResult? Timer(PantomimeTimer c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.GroupInput) ?? RequireTask(c.TaskId)) is { } e) return e;
            var t = s.Task!;
            if (t.Kind != TaskKind.Pantomime) return Fail(ErrorCode.WrongTask, "Nur bei der Pantomime.");
            switch (c.Action)
            {
                case TimerAction.Start when !t.TimerRunning:
                    t.TimerRunning = true;
                    t.TimerStartedAtMs = clock.NowMs;
                    break;
                case TimerAction.Pause when t.TimerRunning:
                    PauseTimer(t);
                    break;
                case TimerAction.Reset:
                    t.TimerRunning = false;
                    t.TimerElapsedMs = 0;
                    break;
            }
            return null;
        }

        private void PauseTimer(TaskState t)
        {
            t.TimerElapsedMs += Math.Max(0, clock.NowMs - t.TimerStartedAtMs);
            t.TimerRunning = false;
        }

        public ApplyResult? Close(CloseInput c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.GroupInput) ?? RequireTask(c.TaskId)) is { } e) return e;
            var t = s.Task!;
            var stars = R.MinigameStarsPerWinner * t.Multiplier;
            var result = new TaskResult();
            switch (t.Kind)
            {
                case TaskKind.Estimate:
                    foreach (var (seat, raw) in t.Submissions)
                        result.Distances[seat] = Math.Abs(long.Parse(raw, CultureInfo.InvariantCulture) - t.NumericAnswer!.Value);
                    if (result.Distances.Count > 0)
                    {
                        var best = result.Distances.Values.Min();
                        result.Winners = result.Distances.Where(kv => kv.Value == best).Select(kv => kv.Key).Order().ToList();
                    }
                    break;
                case TaskKind.WouldRather:
                    if (t.ManualVoteTotals is { } manual)
                    {
                        result.VoteTotals = manual.Where(kv => kv.Value > 0).ToDictionary();
                        result.Winners = (c.ManualWinners ?? []).Where(x => x >= 0 && x < R.SeatCount).Distinct().Order().ToList();
                    }
                    else
                    {
                        var votes = t.Submissions.ToDictionary(kv => kv.Key, kv => int.Parse(kv.Value, CultureInfo.InvariantCulture));
                        result.VoteTotals = votes.GroupBy(kv => kv.Value).ToDictionary(g => g.Key, g => g.Count());
                        if (result.VoteTotals.Count > 0)
                        {
                            var max = result.VoteTotals.Values.Max();
                            var chosen = result.VoteTotals.Where(kv => kv.Value == max).Select(kv => kv.Key).ToHashSet();
                            result.Winners = votes.Where(kv => chosen.Contains(kv.Value) && !chosen.Contains(kv.Key))
                                .Select(kv => kv.Key).Order().ToList();
                        }
                    }
                    break;
                case TaskKind.Pantomime:
                    if (t.TimerRunning) PauseTimer(t);
                    if (c.PantomimeGuesser is { } g)
                    {
                        if (g < 0 || g >= R.SeatCount || g == t.Performer)
                            return Fail(ErrorCode.InvalidTarget, "Bitte die ratende Person wählen.");
                        result.Guesser = g;
                        result.Winners = new[] { t.Performer!.Value, g }.Order().ToList();
                    }
                    break;
                case TaskKind.Quiz:
                    foreach (var (seat, raw) in t.Submissions)
                        result.Correct[seat] = int.Parse(raw, CultureInfo.InvariantCulture) == t.CorrectIndex;
                    result.Winners = result.Correct.Where(kv => kv.Value).Select(kv => kv.Key).Order().ToList();
                    stars = R.QuizStarsPerCorrect;
                    break;
            }
            result.Awards = result.Winners.Select(w => new Award(w, stars)).ToList();
            t.Result = result;
            s.Phase = Phase.GroupReveal;
            return null;
        }

        public ApplyResult? Reopen(ReopenInput c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.GroupReveal) ?? RequireTask(c.TaskId)) is { } e) return e;
            s.Task!.Result = null;
            s.Phase = Phase.GroupInput;
            return null;
        }

        public ApplyResult? ConfirmMinigame(ConfirmMinigame c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.GroupReveal) ?? RequireTask(c.TaskId)) is { } e) return e;
            var t = s.Task!;
            var reason = t.Kind == TaskKind.Quiz ? ScoreReason.Quiz : ScoreReason.Minigame;
            foreach (var a in t.Result!.Awards) Book(a.Seat, a.Amount, reason, t.TaskId);

            if (t.Kind == TaskKind.Quiz)
            {
                s.QuizIndex++;
                if (s.QuizIndex < R.QuizQuestions) StartQuizQuestion();
                else
                {
                    s.Task = null;
                    s.Phase = Phase.Finished;
                }
                return null;
            }

            s.MinigamesPlayed++;
            if (t.Kind == TaskKind.Pantomime) s.PantomimesPlayed++;
            s.Task = null;
            if (s.Round < R.RoundsPerStage)
            {
                s.Round++;
                s.TurnInRound = 0;
                s.Phase = Phase.AwaitRoll;
            }
            else
            {
                s.LightsLit = s.Stage;
                StartGifting();
            }
            return null;
        }

        // ---------- Gifts ----------

        private void StartGifting()
        {
            var stage = s.Stage;
            var isLast = stage == R.Stages;
            var start = (stage - 1) % R.SeatCount;
            var order = Enumerable.Range(0, R.SeatCount).Select(i => (start + i) % R.SeatCount).ToList();
            var queue = new List<GiftSlot>();
            var remaining = s.Players.ToDictionary(p => p.Seat, p => p.GiftCount - p.GiftsOpened);
            var opened = s.Players.ToDictionary(p => p.Seat, p => p.GiftsOpened);
            // Normal stages: one gift each. Last stage: repeat passes until everybody is done.
            do
            {
                var any = false;
                foreach (var seat in order)
                {
                    if (remaining[seat] <= 0) continue;
                    remaining[seat]--;
                    opened[seat]++;
                    queue.Add(new GiftSlot($"g{seat}-{opened[seat]}", seat, opened[seat]));
                    any = true;
                }
                if (!any) break;
            } while (isLast);
            s.Gifting = new GiftingState { Stage = stage, Queue = queue };
            s.Phase = Phase.GiftOpening;
        }

        public ApplyResult? ConfirmGift(ConfirmGift c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.GiftOpening)) is { } e) return e;
            var g = s.Gifting!;
            if (g.Index >= g.Queue.Count || g.Queue[g.Index].GiftId != c.GiftId)
                return Fail(ErrorCode.WrongGift, "Dieses Geschenk ist gerade nicht dran.");
            s.Players[g.Queue[g.Index].Seat].GiftsOpened++;
            g.Index++;
            return null;
        }

        public ApplyResult? UndoGift(UndoGift c)
        {
            if ((RequireHost() ?? RequirePhase(Phase.GiftOpening)) is { } e) return e;
            var g = s.Gifting!;
            if (g.Index == 0 || g.Queue[g.Index - 1].GiftId != c.GiftId)
                return Fail(ErrorCode.WrongGift, "Nur das zuletzt bestätigte Geschenk kann zurückgenommen werden.");
            g.Index--;
            s.Players[g.Queue[g.Index].Seat].GiftsOpened--;
            return null;
        }

        public ApplyResult? FinishGifting()
        {
            if ((RequireHost() ?? RequirePhase(Phase.GiftOpening)) is { } e) return e;
            var g = s.Gifting!;
            if (g.Index < g.Queue.Count) return Fail(ErrorCode.GiftsPending, "Es sind noch Geschenke offen.");
            s.Gifting = null;
            s.GiftingsCompleted++;
            if (s.Stage < R.Stages)
            {
                s.Stage++;
                s.Round = 1;
                s.TurnInRound = 0;
                s.Phase = Phase.AwaitRoll;
            }
            else
            {
                s.Phase = s.MissionsEnabled ? Phase.MissionReveal : Phase.FinalQuiz;
            }
            return null;
        }

        // ---------- Finale ----------

        public ApplyResult? Continue()
        {
            if ((RequireHost() ?? RequirePhase(Phase.MissionReveal, Phase.FinalQuiz)) is { } e) return e;
            if (s.Phase == Phase.MissionReveal)
            {
                s.Phase = Phase.FinalQuiz;
            }
            else if (R.QuizQuestions > 0)
            {
                s.QuizIndex = 0;
                StartQuizQuestion();
            }
            else
            {
                s.Phase = Phase.Finished;
            }
            return null;
        }

        public ApplyResult? Pause()
        {
            if ((RequireHost()) is { } e) return e;
            if (s.Phase is Phase.Lobby or Phase.Finished or Phase.Paused)
                return Fail(ErrorCode.WrongPhase, "Jetzt kann nicht pausiert werden.");
            if (s.Task is { TimerRunning: true } t) PauseTimer(t);
            s.PausedFrom = s.Phase;
            s.Phase = Phase.Paused;
            return null;
        }

        public ApplyResult? Resume()
        {
            if ((RequireHost() ?? RequirePhase(Phase.Paused)) is { } e) return e;
            s.Phase = s.PausedFrom ?? Phase.AwaitRoll;
            s.PausedFrom = null;
            return null;
        }

        // ---------- Helpers ----------

        private ScoreEntry Book(int seat, int amount, ScoreReason reason, string sourceId, int? fromSeat = null)
        {
            var entry = new ScoreEntry(seat, amount, reason, sourceId, fromSeat);
            if (amount == 0) return entry; // negative amounts: a snowball took a star
            if (s.Ledger.Any(x => x.Seat == seat && x.Reason == reason && x.SourceId == sourceId))
                throw new InvalidOperationException($"Double booking {reason} {sourceId} seat {seat}");
            s.Ledger.Add(entry);
            return entry;
        }

        private Deck<T> NewDeck<T>(IReadOnlyList<T> cards)
        {
            var list = cards.ToList();
            Shuffle(list);
            return new Deck<T> { Cards = list };
        }

        private void Shuffle<T>(List<T> list)
        {
            for (var i = list.Count - 1; i > 0; i--)
            {
                var j = rng.Next(i + 1);
                (list[i], list[j]) = (list[j], list[i]);
            }
        }

        /// <summary>Draws the next card; reshuffles when exhausted without repeating the last card first.</summary>
        private T Draw<T>(Deck<T> deck, T? fallback)
        {
            if (deck.Cards.Count == 0) return fallback ?? throw new InvalidOperationException("Empty deck without fallback");
            if (deck.Next >= deck.Cards.Count)
            {
                var last = deck.Cards[^1];
                Shuffle(deck.Cards);
                if (deck.Cards.Count > 1 && EqualityComparer<T>.Default.Equals(deck.Cards[0], last))
                    (deck.Cards[0], deck.Cards[^1]) = (deck.Cards[^1], deck.Cards[0]);
                deck.Next = 0;
            }
            return deck.Cards[deck.Next++];
        }
    }
}
