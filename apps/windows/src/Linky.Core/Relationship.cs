namespace Linky.Core;

public enum RelationshipCategory
{
    Relative,
    Friend,
    Acquaintance,
}

public enum KinshipType
{
    Father,
    Mother,
    Grandfather,
    Grandmother,
    GreatGrandfather,
    GreatGrandmother,
    Brother,
    Sister,
    Son,
    Daughter,
    Grandson,
    Granddaughter,
    GreatGrandson,
    GreatGranddaughter,
    Uncle,
    Aunt,
    Cousin,
    Nephew,
    Niece,
    Spouse,
    Partner,
    Stepfather,
    Stepmother,
    Stepbrother,
    Stepsister,
    Other,
}

public sealed record Relationship(
    string Id,
    string DisplayName,
    RelationshipCategory Category,
    KinshipType? KinshipType = null,
    string? KinshipLabel = null,
    string? LineageViaId = null,
    int? MeetingYear = null);

public static class KinshipNames
{
    public static string Get(KinshipType value) => value switch
    {
        KinshipType.GreatGrandfather => "Great-grandfather",
        KinshipType.GreatGrandmother => "Great-grandmother",
        KinshipType.GreatGrandson => "Great-grandson",
        KinshipType.GreatGranddaughter => "Great-granddaughter",
        _ => value.ToString(),
    };
}
