using Linky.Core;

namespace Linky.App;

internal static class RelationshipLabels
{
    public static string? Kinship(Relationship person) =>
        person.KinshipType is { } type ? Kinship(type) : person.KinshipLabel;

    public static string Kinship(KinshipType type) => type switch
    {
        KinshipType.GreatGrandfather => "Great-grandfather",
        KinshipType.GreatGrandmother => "Great-grandmother",
        KinshipType.GreatGrandson => "Great-grandson",
        KinshipType.GreatGranddaughter => "Great-granddaughter",
        _ => type.ToString(),
    };
}
