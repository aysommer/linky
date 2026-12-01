using Linky.Core;

namespace Linky.App;

internal static class RelationshipLabels
{
    public static string? Kinship(Relationship person) =>
        person.KinshipType is { } type ? Kinship(type) : person.KinshipLabel;

    public static string Kinship(KinshipType type) => KinshipNames.Get(type);
}
