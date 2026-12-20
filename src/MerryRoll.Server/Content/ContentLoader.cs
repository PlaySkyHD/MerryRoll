using System.Text.Json;
using MerryRoll.Domain;

namespace MerryRoll.Server.Content;

/// <summary>
/// Loads decks from content/default and content/local (see content/README.md). Invalid files or cards are
/// skipped with a warning; the game always starts. Card texts are never logged.
/// </summary>
public sealed class ContentLoader(string contentRoot, ILogger<ContentLoader> logger)
{
    private static readonly string[] Decks = ["questions", "actions", "snow", "estimate", "wouldRather", "pantomime", "finalQuiz", "missions", "tableDuels"];

    public ContentLibrary Load()
    {
        var cards = Decks.ToDictionary(d => d, _ => new Dictionary<string, JsonElement>(StringComparer.Ordinal));
        LoadDirectory(Path.Combine(contentRoot, "default"), cards, isLocal: false);
        LoadDirectory(Path.Combine(contentRoot, "local"), cards, isLocal: true);

        var lib = new ContentLibrary
        {
            Questions = Parse(cards["questions"], ParseQuestion),
            Actions = Parse(cards["actions"], e => new ActionCard(Id(e), Text(e, "text")!, Text(e, "alternative"))),
            Snow = Parse(cards["snow"], ParseSnow),
            Estimates = Parse(cards["estimate"], e => new EstimateCard(Id(e), Text(e, "question")!, e.GetProperty("answer").GetInt64(), Text(e, "unit"), Text(e, "explanation"))),
            WouldRather = Parse(cards["wouldRather"], e => new WouldRatherCard(Id(e), Text(e, "text")!)),
            Pantomime = Parse(cards["pantomime"], e => new PantomimeCard(Id(e), Text(e, "term")!)),
            FinalQuiz = Parse(cards["finalQuiz"], ParseQuiz),
            Missions = Parse(cards["missions"], e => new MissionCard(Id(e), Text(e, "text")!)),
            TableDuels = Parse(cards["tableDuels"], e => new TableDuelCard(Id(e), Text(e, "title")!, Text(e, "text")!, Text(e, "material"))),
        };
        logger.LogInformation(
            "Content loaded: {Questions} questions, {Actions} actions, {Snow} snow, {Estimates} estimates, {WouldRather} would-rather, {Pantomime} pantomime, {Quiz} quiz, {Missions} missions, {TableDuels} table duels",
            lib.Questions.Count, lib.Actions.Count, lib.Snow.Count, lib.Estimates.Count, lib.WouldRather.Count, lib.Pantomime.Count, lib.FinalQuiz.Count, lib.Missions.Count, lib.TableDuels.Count);
        return lib;
    }

    private void LoadDirectory(string dir, Dictionary<string, Dictionary<string, JsonElement>> cards, bool isLocal)
    {
        if (!Directory.Exists(dir)) return;
        foreach (var file in Directory.GetFiles(dir, "*.json").Order(StringComparer.Ordinal))
        {
            try
            {
                using var doc = JsonDocument.Parse(File.ReadAllBytes(file));
                var root = doc.RootElement;
                var deck = root.GetProperty("deck").GetString();
                if (deck is null || !cards.TryGetValue(deck, out var target))
                {
                    if (deck != "fallback") logger.LogWarning("Content file {File} has unknown deck, skipped", Path.GetFileName(file));
                    continue;
                }
                if (root.GetProperty("version").GetInt32() != 1) throw new FormatException("version");
                var seen = new HashSet<string>(StringComparer.Ordinal);
                foreach (var card in root.GetProperty("cards").EnumerateArray())
                {
                    if (!card.TryGetProperty("id", out var idEl) || idEl.GetString() is not { Length: > 0 } id || !seen.Add(id))
                    {
                        logger.LogWarning("Card without valid/unique id in {File} skipped", Path.GetFileName(file));
                        continue;
                    }
                    if (card.TryGetProperty("enabled", out var en) && en.ValueKind == JsonValueKind.False)
                    {
                        target.Remove(id);
                        continue;
                    }
                    if (!isLocal && target.ContainsKey(id)) continue;
                    target[id] = card.Clone();
                }
            }
            catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or FormatException)
            {
                logger.LogWarning("Content file {File} is invalid and was skipped ({Error})", Path.GetFileName(file), ex.GetType().Name);
            }
        }
    }

    private List<T> Parse<T>(Dictionary<string, JsonElement> cards, Func<JsonElement, T> parse)
    {
        var list = new List<T>();
        foreach (var (id, e) in cards)
        {
            try { list.Add(parse(e)); }
            catch (Exception ex) when (ex is KeyNotFoundException or InvalidOperationException or FormatException or ArgumentException or NullReferenceException)
            {
                logger.LogWarning("Card {Id} is invalid and was skipped ({Error})", id, ex.GetType().Name);
            }
        }
        return list;
    }

    private static string Id(JsonElement e) => e.GetProperty("id").GetString()!;

    private static string? Text(JsonElement e, string name)
    {
        if (!e.TryGetProperty(name, out var v) || v.ValueKind == JsonValueKind.Null) return null;
        var s = v.GetString()?.Trim();
        return string.IsNullOrEmpty(s) ? throw new FormatException(name) : s;
    }

    private static QuestionCard ParseQuestion(JsonElement e)
    {
        var kind = e.GetProperty("kind").GetString();
        var text = Text(e, "text") ?? throw new FormatException("text");
        var answer = Text(e, "answer");
        if (kind == "trivia" && answer is null) throw new FormatException("answer");
        if (kind is not ("trivia" or "prompt")) throw new FormatException("kind");
        return new QuestionCard(Id(e), text, kind == "trivia" ? answer : null);
    }

    private static SnowCard ParseSnow(JsonElement e)
    {
        var effect = e.GetProperty("effect");
        var type = effect.GetProperty("type").GetString() switch
        {
            "starsAll" => SnowEffectType.StarsAll,
            "starsSelf" => SnowEffectType.StarsSelf,
            "starsLowest" => SnowEffectType.StarsLowest,
            "blizzard" => SnowEffectType.Blizzard,
            "stealFromLeader" => SnowEffectType.StealFromLeader,
            "none" => SnowEffectType.None,
            _ => throw new FormatException("effect"),
        };
        var amount = effect.TryGetProperty("amount", out var a) ? a.GetInt32() : 0;
        if (type is SnowEffectType.StarsAll or SnowEffectType.StarsSelf or SnowEffectType.StarsLowest or SnowEffectType.StealFromLeader && amount is < 1 or > 3)
            throw new FormatException("amount");
        var title = Text(e, "title");
        var text = Text(e, "text") ?? throw new FormatException("text");
        return new SnowCard(Id(e), title is null ? text : $"{title} – {text}", type, amount);
    }

    private static QuizCard ParseQuiz(JsonElement e)
    {
        var options = e.GetProperty("options").EnumerateArray().Select(o => o.GetString()!.Trim()).ToArray();
        var correct = e.GetProperty("correctIndex").GetInt32();
        if (options.Length is < 2 or > 4 || correct < 0 || correct >= options.Length) throw new FormatException("options");
        return new QuizCard(Id(e), Text(e, "question")!, options, correct);
    }
}
