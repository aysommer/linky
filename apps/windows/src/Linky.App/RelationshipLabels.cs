using Linky.Core;

namespace Linky.App;

internal static class RelationshipLabels
{
    public static string? Kinship(AppText text, Relationship person) =>
        person.KinshipType is { } type ? Kinship(text, type) : person.KinshipLabel;

    public static string Kinship(AppText text, KinshipType type) => text[$"Kinship.{KinshipNames.Get(type)}"];
}
