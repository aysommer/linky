using Xunit;

namespace Linky.Core.Tests;

public sealed class RelationshipRulesTests
{
    [Theory]
    [InlineData(KinshipType.Father)]
    [InlineData(KinshipType.Mother)]
    public void ParentCannotBeAddedTwiceButCanBeEdited(KinshipType type)
    {
        var parent = Relative("one", type);
        var duplicate = Relative("two", type);

        Assert.Contains(RelationshipError.DuplicateParent, RelationshipRules.Validate(duplicate, [parent], 2026));
        Assert.Empty(RelationshipRules.Validate(parent with { DisplayName = "Updated" }, [parent], 2026, parent.Id));
        Assert.Contains(RelationshipError.DuplicateId, RelationshipRules.Validate(parent, [parent], 2026));
    }

    [Fact]
    public void LegacyParentAlsoOccupiesItsSlot()
    {
        var legacy = new Relationship("legacy", "Alex", RelationshipCategory.Relative, KinshipLabel: " mother ");
        Assert.Contains(RelationshipError.DuplicateParent,
            RelationshipRules.Validate(Relative("new", KinshipType.Mother), [legacy], 2026));
    }

    [Fact]
    public void MultipleGrandparentsCanUseTheSameBranch()
    {
        var mother = Relative("mother", KinshipType.Mother);
        var grandmother = Relative("grandmother", KinshipType.Grandmother, mother.Id);
        var grandfather = Relative("grandfather", KinshipType.Grandfather, mother.Id);

        Assert.Empty(RelationshipRules.Validate(grandmother, [mother], 2026));
        Assert.Empty(RelationshipRules.Validate(grandfather, [mother, grandmother], 2026));
        Assert.Contains(RelationshipError.InvalidFamilyBranch,
            RelationshipRules.Validate(grandfather with { LineageViaId = grandmother.Id }, [mother, grandmother], 2026));
        Assert.Contains(RelationshipError.InvalidFamilyBranch,
            RelationshipRules.Validate(grandfather with { LineageViaId = "missing" }, [mother], 2026));
    }

    [Fact]
    public void DescendantsUseAnIntermediateDescendant()
    {
        var daughter = Relative("daughter", KinshipType.Daughter);
        var grandson = Relative("grandson", KinshipType.Grandson, daughter.Id);
        var father = Relative("father", KinshipType.Father);

        Assert.Equal(1, RelationshipRules.FamilyGeneration(daughter));
        Assert.Equal(2, RelationshipRules.FamilyGeneration(grandson));
        Assert.Equal(-1, RelationshipRules.FamilyGeneration(father));
        Assert.True(RelationshipRules.CanLinkFamilyBranch(grandson, daughter));
        Assert.False(RelationshipRules.CanLinkFamilyBranch(grandson, father));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(2026)]
    [InlineData(1000)]
    public void SocialRelationshipsAcceptAnOptionalPastOrCurrentYear(int? year)
    {
        var friend = new Relationship("friend", "Sam", RelationshipCategory.Friend, MeetingYear: year);
        Assert.Empty(RelationshipRules.Validate(friend, [], 2026));
    }

    [Theory]
    [InlineData(999)]
    [InlineData(2027)]
    public void SocialRelationshipsRejectAnOutOfRangeYear(int year)
    {
        var person = new Relationship("contact", "Sam", RelationshipCategory.Acquaintance, MeetingYear: year);
        Assert.Contains(RelationshipError.InvalidMeetingYear, RelationshipRules.Validate(person, [], 2026));
    }

    [Fact]
    public void DetailsMustMatchTheCategory()
    {
        var mother = Relative("mother", KinshipType.Mother);
        var contact = new Relationship("contact", "Sam", RelationshipCategory.Friend, KinshipType.Father);

        Assert.Contains(RelationshipError.RelativeHasMeetingYear,
            RelationshipRules.Validate(mother with { MeetingYear = 2020 }, [], 2026));
        Assert.Contains(RelationshipError.SocialRelationshipHasFamilyDetails,
            RelationshipRules.Validate(contact, [], 2026));
    }

    private static Relationship Relative(string id, KinshipType type, string? via = null) =>
        new(id, id, RelationshipCategory.Relative, type, LineageViaId: via);
}
