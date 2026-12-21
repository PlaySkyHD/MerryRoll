using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using MerryRoll.Domain;
using MerryRoll.Server.Sessions;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using MerryRoll.Server.Content;
using Microsoft.Extensions.Logging.Abstractions;

namespace MerryRoll.Server.Tests;

public class ServerTests
{
    private static async Task PlayTurnAsync(HostClient host, int die, TestApp app)
    {
        app.Dice.Queue(die);
        var turnId = host.Board.GetProperty("turnId").GetString()!;
        await host.DoAsync(new Roll(turnId));
        var kind = host.Board.GetProperty("fieldCard").GetProperty("kind").GetString();
        var outcome = kind is "Star" or "Snow" ? FieldOutcome.Done : FieldOutcome.Skip;
        await host.DoAsync(new ResolveField(turnId, outcome));
    }

    private static async Task PlayStageAsync(HostClient host, TestApp app)
    {
        for (var round = 0; round < 2; round++)
        {
            for (var i = 0; i < 5; i++) await PlayTurnAsync(host, 1, app);
            var taskId = host.Board.GetProperty("minigame").GetProperty("taskId").GetString()!;
            await host.DoAsync(new OpenMinigameInput(taskId));
            await host.DoAsync(new CloseInput(taskId));
            await host.DoAsync(new ConfirmMinigame(taskId));
        }
    }

    [Fact]
    public async Task Health_is_ok_and_content_loads_from_repository()
    {
        await using var app = new TestApp();
        var res = await app.CreateClient().GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var dir = FindRepoContent();
        var lib = new ContentLoader(dir, NullLogger<ContentLoader>.Instance).Load();
        Assert.True(lib.Questions.Count >= 40);
        Assert.True(lib.Estimates.Count >= 4);
        Assert.Contains(lib.Estimates, e => e.Id == "est-001" && e.Answer == 1440);
        Assert.Single(lib.Snow, s => s.Effect == SnowEffectType.Blizzard);
        Assert.True(lib.FinalQuiz.Count >= 3);
        Assert.True(lib.TableDuels.Count >= 4);
        Assert.All(lib.TableDuels, t => Assert.False(string.IsNullOrWhiteSpace(t.Title)));
    }

    [Fact]
    public async Task T01_double_roll_with_same_expected_version_rolls_once()
    {
        await using var app = new TestApp();
        var s = await app.NewGameAsync();
        var host = await app.HostAsync(s);
        await host.DoAsync(new StartGame());
        app.Dice.Queue(6, 6);
        var v = host.Version;
        var results = await Task.WhenAll(
            host.SendAsync(new Roll("s1-r1-p0"), v),
            host.SendAsync(new Roll("s1-r1-p0"), v));
        Assert.Single(results, r => r.Accepted);
        Assert.Single(results, r => r.Error == "StaleVersion");
        var board = await host.WaitForBoardAsync(b => b.GetProperty("phase").GetString() == "ResolveField");
        Assert.Equal(6, board.GetProperty("players")[0].GetProperty("position").GetInt32());
    }

    [Fact]
    public async Task Retry_with_same_command_id_returns_same_result_without_double_effect()
    {
        await using var app = new TestApp();
        var s = await app.NewGameAsync();
        var host = await app.HostAsync(s);
        await host.DoAsync(new StartGame());
        var id = Guid.NewGuid();
        app.Dice.Queue(6);
        var v = host.Version;
        var first = await host.SendAsync(new Roll("s1-r1-p0"), v, id);
        var second = await host.SendAsync(new Roll("s1-r1-p0"), v, id);
        Assert.Equal(first, second);
        var board = await host.WaitForBoardAsync(b => b.GetProperty("version").GetInt32() == first.Version);
        Assert.Equal(6, board.GetProperty("players")[0].GetProperty("position").GetInt32());
    }

    [Fact]
    public async Task T05_restart_after_gift_confirmation_keeps_state_and_next_step()
    {
        var dataDir = Path.Combine(Path.GetTempPath(), "merryroll-tests", Guid.NewGuid().ToString("N"));
        (string SessionId, string HostToken) holder = default;
        string giftId;
        Guid confirmId = Guid.NewGuid();
        int versionBefore;
        string starsBefore;
        await using (var app = new TestApp(dataDir))
        {
            var s = await app.NewGameAsync();
            holder = (s.SessionId, s.HostToken);
            var host = await app.HostAsync(s);
            await host.DoAsync(new StartGame());
            await PlayStageAsync(host, app);
            var gifts = host.Board.GetProperty("gifts");
            giftId = gifts.GetProperty("order")[0].GetProperty("giftId").GetString()!;
            var r = await host.SendAsync(new ConfirmGift(giftId), host.Version, confirmId);
            Assert.True(r.Accepted);
            await host.WaitForBoardAsync(b => b.GetProperty("version").GetInt32() == r.Version);
            versionBefore = host.Version;
            starsBefore = string.Join(",", host.Board.GetProperty("players").EnumerateArray().Select(p => p.GetProperty("stars").GetInt32()));
        }

        await using (var app = new TestApp(dataDir))
        {
            var main = await app.CreateClient().GetFromJsonAsync<JsonElement>("/api/sessions/main");
            Assert.Equal(holder.SessionId, main.GetProperty("sessionId").GetString());
            var host = await app.HostAsync(new(holder.SessionId, holder.HostToken, "", SessionKind.Main));
            Assert.Equal(versionBefore, host.Version);
            Assert.Equal("GiftOpening", host.Board.GetProperty("phase").GetString());
            Assert.Equal(1, host.Board.GetProperty("gifts").GetProperty("openedCount").GetInt32());
            var stars = string.Join(",", host.Board.GetProperty("players").EnumerateArray().Select(p => p.GetProperty("stars").GetInt32()));
            Assert.Equal(starsBefore, stars);

            // Retry of the old confirmation after restart: known outcome, no second gift.
            var retry = await host.SendAsync(new ConfirmGift(giftId), versionBefore - 1, confirmId);
            Assert.True(retry.Accepted);
            await Task.Delay(100);
            Assert.Equal(1, host.Board.GetProperty("gifts").GetProperty("openedCount").GetInt32());
            Assert.Equal(1, host.Board.GetProperty("players").EnumerateArray().Sum(p => p.GetProperty("giftsOpened").GetInt32()));

            // Next allowed step works.
            var next = host.Board.GetProperty("gifts").GetProperty("order")[1].GetProperty("giftId").GetString()!;
            await host.DoAsync(new ConfirmGift(next));
        }
    }

    [Fact]
    public async Task T06_five_simultaneous_estimates_and_resubmission_keep_values_private()
    {
        await using var app = new TestApp();
        var s = await app.NewGameAsync();
        var host = await app.HostAsync(s);
        var players = new List<PlayerClient>();
        for (var seat = 0; seat < 5; seat++) players.Add(await app.ControllerAsync(s, seat));
        await host.DoAsync(new StartGame());
        for (var i = 0; i < 5; i++) await PlayTurnAsync(host, 1, app);
        var taskId = host.Board.GetProperty("minigame").GetProperty("taskId").GetString()!;
        await host.DoAsync(new OpenMinigameInput(taskId));

        var staleVersion = host.Version - 3;
        var results = await Task.WhenAll(players.Select(p =>
            p.SendAsync(new SubmitAnswer(taskId, p.Seat, $"{1000 + p.Seat * 111}"), staleVersion)));
        Assert.All(results, r => Assert.True(r.Accepted, r.Error));
        var again = await players[2].SendAsync(new SubmitAnswer(taskId, 2, "4242"), staleVersion);
        Assert.True(again.Accepted);

        var board = await host.WaitForBoardAsync(b => b.GetProperty("minigame").GetProperty("submitted").EnumerateArray().All(x => x.GetBoolean()));
        var raw = board.GetRawText();
        Assert.DoesNotContain("4242", raw);
        Assert.DoesNotContain("1111", raw);
        Assert.Equal(JsonValueKind.Null, board.GetProperty("minigame").GetProperty("reveal").ValueKind);
        await Task.Delay(100);
        Assert.Equal("4242", players[2].View!.Value.GetProperty("mySubmission").GetProperty("value").GetString());
        Assert.DoesNotContain(players[3].RawViews, v => v.Contains("4242"));

        await host.DoAsync(new CloseInput(taskId));
        var estimates = host.Board.GetProperty("minigame").GetProperty("reveal").GetProperty("estimates");
        Assert.Equal(5, estimates.GetArrayLength());
    }

    [Fact]
    public async Task T09_controller_cannot_roll_or_see_others_secrets()
    {
        await using var app = new TestApp();
        var s = await app.NewGameAsync();
        var host = await app.HostAsync(s);
        var players = new List<PlayerClient>();
        for (var seat = 0; seat < 5; seat++) players.Add(await app.ControllerAsync(s, seat));
        var setups = GameState.DefaultNames.Select((n, i) => new PlayerSetup(n, (Figure)i, 5)).ToArray();
        await host.DoAsync(new ConfigurePlayers(setups, MissionsEnabled: true));
        await host.DoAsync(new StartGame());

        var roll = await players[0].SendAsync(new Roll("s1-r1-p0"), host.Version);
        Assert.Equal("Forbidden", roll.Error);
        var foreign = await players[1].SendAsync(new SubmitAnswer("mg1", 0, "1"), host.Version);
        Assert.False(foreign.Accepted);
        var secret = await players[1].Connection.InvokeAsync<JsonElement?>("RequestSecret", 0);
        Assert.Null(secret);

        await Task.Delay(100);
        var myMission = players[1].View!.Value.GetProperty("mission").GetString();
        Assert.False(string.IsNullOrEmpty(myMission));
        foreach (var other in players.Where(p => p.Seat != 1))
            Assert.DoesNotContain(other.RawViews, v => v.Contains(myMission!));
        Assert.DoesNotContain(host.RawBoards, b => b.Contains(myMission!));

        // Duplicate seat claim is rejected.
        var dup = await app.CreateClient().PostAsJsonAsync("/api/join", new { code = s.JoinCode, seat = 1 });
        Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
    }

    [Fact]
    public async Task Pantomime_term_reaches_only_the_performer()
    {
        await using var app = new TestApp();
        var s = await app.NewGameAsync();
        var host = await app.HostAsync(s);
        var players = new List<PlayerClient>();
        for (var seat = 0; seat < 5; seat++) players.Add(await app.ControllerAsync(s, seat));
        await host.DoAsync(new StartGame());
        // mg1..mg4 neutral (duels end via CloseInput), mg5 pantomime (performer seat 0)
        for (var mg = 0; mg < 4; mg++)
        {
            for (var i = 0; i < 5; i++) await PlayTurnAsync(host, 1, app);
            var id = host.Board.GetProperty("minigame").GetProperty("taskId").GetString()!;
            await host.DoAsync(new OpenMinigameInput(id));
            await host.DoAsync(new CloseInput(id));
            await host.DoAsync(new ConfirmMinigame(id));
            if (mg % 2 == 1)
            {
                var gifts = host.Board.GetProperty("gifts").GetProperty("order");
                foreach (var g in gifts.EnumerateArray()) await host.DoAsync(new ConfirmGift(g.GetProperty("giftId").GetString()!));
                await host.DoAsync(new FinishGifting());
            }
        }
        for (var i = 0; i < 5; i++) await PlayTurnAsync(host, 1, app);
        var mini = host.Board.GetProperty("minigame");
        Assert.Equal("Pantomime", mini.GetProperty("format").GetString());
        await host.DoAsync(new OpenMinigameInput("mg5"));
        await Task.Delay(150);
        var term = players[0].View!.Value.GetProperty("pantomimeTerm").GetString();
        Assert.False(string.IsNullOrEmpty(term));
        foreach (var other in players.Skip(1)) Assert.DoesNotContain(other.RawViews, v => v.Contains(term!));
        Assert.DoesNotContain(host.RawBoards, b => b.Contains(term!));
        var secret = await host.Connection.InvokeAsync<JsonElement>("RequestSecret", 0);
        Assert.Equal(term, secret.GetProperty("pantomimeTerm").GetString());
    }

    [Fact]
    public async Task Snowball_duel_round_trip_keeps_choices_secret_until_resolved()
    {
        await using var app = new TestApp();
        var s = await app.NewGameAsync();
        var host = await app.HostAsync(s);
        var players = new List<PlayerClient>();
        for (var seat = 0; seat < 5; seat++) players.Add(await app.ControllerAsync(s, seat));
        await host.DoAsync(new StartGame());
        for (var i = 0; i < 5; i++) await PlayTurnAsync(host, 1, app);
        await host.DoAsync(new OpenMinigameInput("mg1"));
        await host.DoAsync(new CloseInput("mg1"));
        await host.DoAsync(new ConfirmMinigame("mg1"));
        for (var i = 0; i < 5; i++) await PlayTurnAsync(host, 1, app);

        var mini = host.Board.GetProperty("minigame");
        Assert.Equal("SnowballDuel", mini.GetProperty("format").GetString());
        var seats = mini.GetProperty("duel").GetProperty("seats").EnumerateArray().Select(x => x.GetInt32()).ToArray();
        var (a, b) = (seats[0], seats[1]);
        var spectators = Enumerable.Range(0, 5).Except(seats).ToArray();

        // Tips skip the version check (sent with a stale version) and are public.
        foreach (var sp in spectators)
            Assert.True((await players[sp].SendAsync(new SubmitDuelTip("mg2", sp, a), 0)).Accepted);
        await host.DoAsync(new OpenMinigameInput("mg2"));
        await host.DoAsync(new StartDuelRound("mg2"));
        Assert.Equal("Forbidden", (await players[spectators[0]].SendAsync(new SubmitSnowball("mg2", 1, a, SnowballSpot.Top, SnowballSpot.Top), 0)).Error);

        var first = await players[a].SendAsync(new SubmitSnowball("mg2", 1, a, SnowballSpot.Left, SnowballSpot.Top), 0);
        Assert.True(first.Accepted, first.Error);
        var board = await host.WaitForBoardAsync(x => x.GetProperty("minigame").GetProperty("duel").GetProperty("submitted")[0].GetBoolean());
        var duel = board.GetProperty("minigame").GetProperty("duel");
        Assert.Equal(0, duel.GetProperty("rounds").GetArrayLength());
        Assert.False(duel.GetProperty("submitted")[1].GetBoolean());
        await Task.Delay(150);
        Assert.Equal("Left", players[a].View!.Value.GetProperty("duel").GetProperty("mySubmission").GetProperty("peek").GetString());
        Assert.Equal(JsonValueKind.Null, players[b].View!.Value.GetProperty("duel").GetProperty("mySubmission").ValueKind);
        Assert.DoesNotContain(host.RawBoards, x => x.Contains("\"peek\":\"Left\""));
        foreach (var other in players.Where(p => p.Seat != a))
            Assert.DoesNotContain(other.RawViews, v => v.Contains("\"peek\":\"Left\""));

        // Retry with a new command id is accepted without change.
        Assert.True((await players[a].SendAsync(new SubmitSnowball("mg2", 1, a, SnowballSpot.Left, SnowballSpot.Top), 0)).Accepted);
        Assert.True((await players[b].SendAsync(new SubmitSnowball("mg2", 1, b, SnowballSpot.Top, SnowballSpot.Right), 0)).Accepted);

        board = await host.WaitForBoardAsync(x => x.GetProperty("phase").GetString() == "GroupReveal");
        duel = board.GetProperty("minigame").GetProperty("duel");
        Assert.Equal("Winner", duel.GetProperty("outcome").GetString());
        Assert.Equal(a, duel.GetProperty("winnerSeat").GetInt32());
        var round = duel.GetProperty("rounds")[0];
        Assert.Equal("Left", round.GetProperty("entries")[0].GetProperty("peek").GetString());
        Assert.True(round.GetProperty("entries")[0].GetProperty("hitOpponent").GetBoolean());
        Assert.Equal("Right", round.GetProperty("entries")[1].GetProperty("throw").GetString());

        Dictionary<int, int> Stars() => host.Board.GetProperty("players").EnumerateArray()
            .ToDictionary(p => p.GetProperty("seat").GetInt32(), p => p.GetProperty("stars").GetInt32());
        var before = Stars();
        await host.DoAsync(new ConfirmMinigame("mg2"));
        var after = Stars();
        Assert.Equal(before[a] + 2, after[a]);
        Assert.All(spectators, sp => Assert.Equal(before[sp] + 1, after[sp]));
        Assert.Equal(before[b], after[b]);
    }

    [Fact]
    public async Task Skill_duel_in_the_trial_shows_live_progress_and_resolves_over_the_hub()
    {
        await using var app = new TestApp();
        var trialRes = await app.CreateClient().PostAsync("/api/sessions/trial", null);
        var trial = (await trialRes.Content.ReadFromJsonAsync<CreatedSession>(TestApp.Json))!;
        var host = await app.HostAsync(trial);
        var players = new List<PlayerClient>();
        for (var seat = 0; seat < 5; seat++) players.Add(await app.ControllerAsync(trial, seat));
        for (var i = 0; i < 5; i++) await PlayTurnAsync(host, 1, app); // the trial starts right away

        var mini = host.Board.GetProperty("minigame");
        Assert.Equal("TargetThrow", mini.GetProperty("format").GetString());
        var seats = mini.GetProperty("duel").GetProperty("seats").EnumerateArray().Select(x => x.GetInt32()).ToArray();
        var (a, b) = (seats[0], seats[1]);
        await host.DoAsync(new OpenMinigameInput("mg1"));
        await host.DoAsync(new StartDuelRound("mg1"));
        var skill = host.Board.GetProperty("minigame").GetProperty("duel").GetProperty("skill");
        Assert.Equal("targetThrow", skill.GetProperty("game").GetString());
        Assert.Equal(3, skill.GetProperty("attempts").GetInt32());
        var seed = skill.GetProperty("seed").GetInt32();
        await Task.Delay(150);
        Assert.Equal(seed, players[a].View!.Value.GetProperty("duel").GetProperty("skill").GetProperty("seed").GetInt32());

        // Progress skips the version check and appears live on the board.
        Assert.True((await players[a].SendAsync(new SubmitSkillProgress("mg1", 1, a, 5, [5]), 0)).Accepted);
        var board = await host.WaitForBoardAsync(x => x.GetProperty("minigame").GetProperty("duel").GetProperty("skill").GetProperty("lanes")[0].GetProperty("score").GetInt32() == 5);
        Assert.False(board.GetProperty("minigame").GetProperty("duel").GetProperty("skill").GetProperty("lanes")[0].GetProperty("finished").GetBoolean());

        Assert.True((await players[a].SendAsync(new SubmitSkillResult("mg1", 1, a, 18, [5, 10, 3]), 0)).Accepted);
        Assert.Equal("AlreadySubmitted", (await players[a].SendAsync(new SubmitSkillResult("mg1", 1, a, 30, [10, 10, 10]), 0)).Error);
        Assert.True((await host.DoAsync(new SubmitSkillResult("mg1", 1, b, 13, []))).Accepted);

        board = await host.WaitForBoardAsync(x => x.GetProperty("phase").GetString() == "GroupReveal");
        var duel = board.GetProperty("minigame").GetProperty("duel");
        Assert.Equal(a, duel.GetProperty("winnerSeat").GetInt32());
        Assert.Equal(18, duel.GetProperty("rounds")[0].GetProperty("entries")[0].GetProperty("score").GetInt32());
        await host.DoAsync(new ConfirmMinigame("mg1"));
        Assert.Equal(2, host.Board.GetProperty("players")[a].GetProperty("stars").GetInt32());
    }

    [Fact]
    public async Task New_game_requires_confirmation_and_trial_never_touches_main()
    {
        await using var app = new TestApp();
        var s = await app.NewGameAsync();
        var host = await app.HostAsync(s);
        // A new evening starts with secret missions switched on (the lobby can still switch them off).
        Assert.True(host.Board.GetProperty("missionsEnabled").GetBoolean());
        await host.DoAsync(new StartGame());
        var versionBefore = host.Version;

        var conflict = await app.CreateClient().PostAsJsonAsync("/api/sessions", new { replaceExisting = false });
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);

        var trialRes = await app.CreateClient().PostAsync("/api/sessions/trial", null);
        var trial = (await trialRes.Content.ReadFromJsonAsync<CreatedSession>(TestApp.Json))!;
        var trialHost = await app.HostAsync(trial);
        Assert.Equal("Trial", trialHost.Board.GetProperty("sessionKind").GetString());
        Assert.False(trialHost.Board.GetProperty("missionsEnabled").GetBoolean());
        await PlayTurnAsync(trialHost, 2, app);

        var main = await app.CreateClient().GetFromJsonAsync<JsonElement>("/api/sessions/main");
        Assert.Equal(s.SessionId, main.GetProperty("sessionId").GetString());
        Assert.Equal(versionBefore, main.GetProperty("version").GetInt32());

        // Main host token cannot steer the trial and vice versa.
        var conn = await app.ConnectAsync();
        var wrong = await conn.InvokeAsync<AttachResult>("AttachBoard", trial.SessionId, s.HostToken);
        Assert.False(wrong.Ok);
    }

    private static string FindRepoContent()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d is not null; d = d.Parent)
            if (Directory.Exists(Path.Combine(d.FullName, "content", "default"))) return Path.Combine(d.FullName, "content");
        throw new DirectoryNotFoundException("content");
    }
}

public class BackupTests
{
    [Fact]
    public async Task Backup_writes_a_readable_copy()
    {
        await using var app = new TestApp();
        var s = await app.NewGameAsync();
        var backup = app.Services.GetRequiredService<MerryRoll.Server.Operations.BackupService>();
        var file = await backup.BackupNowAsync();
        Assert.True(File.Exists(file));
        Assert.True(new FileInfo(file).Length > 0);
    }
}
