using Xunit;

namespace Linky.Core.Tests;

public sealed class RelationshipBookTests
{
    [Theory]
    [InlineData(RelationshipCategory.Relative)]
    [InlineData(RelationshipCategory.Friend)]
    [InlineData(RelationshipCategory.Acquaintance)]
    public void AddsEditsAndRemovesEachCategory(RelationshipCategory category)
    {
        var book = new RelationshipBook([]);
        var person = new Relationship("one", "Alex", category,
            category == RelationshipCategory.Relative ? KinshipType.Cousin : null,
            MeetingYear: category == RelationshipCategory.Relative ? null : 2015);

        Assert.Empty(book.Save(person, 2026, isEdit: false));
        var edited = person with { DisplayName = "Sam" };
        Assert.Empty(book.Save(edited, 2026, isEdit: true));
        Assert.Equal(edited, Assert.Single(book.People));
        Assert.True(book.Remove(person.Id));
        Assert.Empty(book.People);
    }

    [Fact]
    public void RejectedEditsLeaveTheBookIntact()
    {
        var father = Parent();
        var friend = new Relationship("friend", "Sam", RelationshipCategory.Friend);
        var book = new RelationshipBook([father, friend]);

        Assert.Contains(RelationshipError.DuplicateParent,
            book.Save(friend with { Category = RelationshipCategory.Relative, KinshipType = KinshipType.Father },
                2026, isEdit: true));
        Assert.Contains(RelationshipError.InvalidMeetingYear,
            book.Save(friend with { MeetingYear = 2027 }, 2026, isEdit: true));
        Assert.Contains(RelationshipError.RelationshipNotFound,
            book.Save(friend with { Id = "missing" }, 2026, isEdit: true));
        Assert.Equal(new[] { father, friend }, book.People);
    }

    [Fact]
    public void RemovingAnIntermediatePersonKeepsTheirRelatives()
    {
        var father = Parent();
        var grandmother = Grandparent(father);
        var book = new RelationshipBook([father, grandmother]);

        Assert.True(book.Remove(father.Id));
        Assert.Equal(grandmother with { LineageViaId = null }, Assert.Single(book.People));
    }

    [Fact]
    public void EditingAParentKeepsCompatibleBranchesAndClearsInvalidOnes()
    {
        var father = Parent();
        var grandmother = Grandparent(father);
        var book = new RelationshipBook([father, grandmother]);

        Assert.Empty(book.Save(father with { DisplayName = "Renamed" }, 2026, isEdit: true));
        Assert.Equal(grandmother, book.People[1]);

        Assert.Empty(book.Save(father with { Category = RelationshipCategory.Friend, KinshipType = null },
            2026, isEdit: true));
        Assert.Equal(grandmother with { LineageViaId = null }, book.People[1]);
    }

    private static Relationship Parent() =>
        new("father", "Alex", RelationshipCategory.Relative, KinshipType.Father);

    private static Relationship Grandparent(Relationship parent) =>
        new("grandmother", "Taylor", RelationshipCategory.Relative, KinshipType.Grandmother, LineageViaId: parent.Id);
}
