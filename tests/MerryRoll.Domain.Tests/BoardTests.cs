using MerryRoll.Domain;

namespace MerryRoll.Domain.Tests;

public class BoardTests
{
    [Fact]
    public void Default_board_has_the_designed_distribution_and_no_neighbours_of_same_kind()
    {
        var b = GameRules.Default.Board;
        Assert.Equal(24, b.Length);
        Assert.Equal(8, b.Count(k => k == FieldKind.Star));
        Assert.Equal(6, b.Count(k => k == FieldKind.Question));
        Assert.Equal(4, b.Count(k => k == FieldKind.Action));
        Assert.Equal(4, b.Count(k => k == FieldKind.Elf));
        Assert.Equal(2, b.Count(k => k == FieldKind.Snow));
        for (var i = 0; i < b.Length; i++) Assert.NotEqual(b[i], b[(i + 1) % b.Length]);
    }

    [Fact]
    public void Star_field_gives_one_star_immediately()
    {
        var d = new GameDriver();
        d.Start();
        d.Random.QueueDice(2);
        d.Host(new Roll("s1-r1-p0"));
        Assert.Equal(1, d.State.StarsOf(0));
        d.Host(new ResolveField("s1-r1-p0", FieldOutcome.Done));
        Assert.Equal(1, d.State.StarsOf(0));
    }

    [Theory]
    [InlineData(1, FieldOutcome.Correct, 1)]
    [InlineData(1, FieldOutcome.Wrong, 0)]
    [InlineData(1, FieldOutcome.Skip, 0)]
    [InlineData(3, FieldOutcome.Done, 1)]
    [InlineData(3, FieldOutcome.Skip, 0)]
    public void Question_and_action_fields_score_only_on_success(int die, FieldOutcome outcome, int stars)
    {
        var d = new GameDriver();
        d.Start();
        d.Random.QueueDice(die);
        d.Host(new Roll("s1-r1-p0"));
        Assert.NotNull(d.State.Field!.Text);
        d.Host(new ResolveField("s1-r1-p0", outcome));
        Assert.Equal(stars, d.State.StarsOf(0));
    }

    [Fact]
    public void Elf_field_gives_a_star_to_another_person_only()
    {
        var d = new GameDriver();
        d.Start();
        d.Random.QueueDice(4);
        d.Host(new Roll("s1-r1-p0"));
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(new ResolveField("s1-r1-p0", FieldOutcome.Done, 0)).Error);
        Assert.Equal(ErrorCode.InvalidTarget, d.Try(new ResolveField("s1-r1-p0", FieldOutcome.Done)).Error);
        d.Host(new ResolveField("s1-r1-p0", FieldOutcome.Done, 3));
        Assert.Equal(0, d.State.StarsOf(0));
        Assert.Equal(1, d.State.StarsOf(3));
        Assert.Single(d.State.Ledger, e => e.Reason == ScoreReason.Elf && e.FromSeat == 0);
    }

    [Fact]
    public void Empty_decks_use_fallback_cards_and_never_block()
    {
        var d = new GameDriver(content: ContentLibrary.Empty);
        d.Start();
        d.Random.QueueDice(1);
        d.Host(new Roll("s1-r1-p0"));
        Assert.Equal(ContentLibrary.FallbackQuestion.Id, d.State.Field!.CardId);
        d.Host(new ResolveField("s1-r1-p0", FieldOutcome.Correct));
        d.Random.QueueDice(3);
        d.Host(new Roll("s1-r1-p1"));
        Assert.Equal(ContentLibrary.FallbackAction.Id, d.State.Field!.CardId);
    }

    [Fact]
    public void Snow_star_for_all_books_once_per_person()
    {
        var d = new GameDriver();
        d.Start();
        d.PlayTurn(6); // Papa → field 6
        for (var i = 1; i < 5; i++) d.PlayTurn(1);
        d.PlayMinigameNeutral();
        var before = d.State.Players.Select(p => d.State.StarsOf(p.Seat)).ToArray();
        d.Random.QueueDice(1);
        d.Host(new Roll("s1-r2-p0"));
        Assert.Equal(FieldKind.Snow, d.State.Field!.Kind);
        foreach (var p in d.State.Players) Assert.Equal(before[p.Seat] + 1, d.State.StarsOf(p.Seat));
    }

    [Fact]
    public void Cards_do_not_repeat_until_deck_is_exhausted()
    {
        var d = new GameDriver();
        d.Start();
        var seen = new List<string>();
        // 6 questions in test deck; land on question fields repeatedly via field 1 (die 1 from 0).
        for (var i = 0; i < 5; i++)
        {
            d.Random.QueueDice(1);
            d.Host(new Roll(d.State.CurrentTurnId));
            seen.Add(d.State.Field!.CardId!);
            d.Host(new ResolveField(d.State.CurrentTurnId, FieldOutcome.Skip));
        }
        Assert.Equal(seen.Count, seen.Distinct().Count());
    }
}
