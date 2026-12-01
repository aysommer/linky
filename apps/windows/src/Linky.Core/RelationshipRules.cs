namespace Linky.Core;

public enum RelationshipError
{
    MissingId,
    DuplicateId,
    RelationshipNotFound,
    MissingDisplayName,
    InvalidCategory,
    InvalidKinship,
    DuplicateParent,
    InvalidFamilyBranch,
    InvalidMeetingYear,
    RelativeHasMeetingYear,
    SocialRelationshipHasFamilyDetails,
}

public static class RelationshipRules
{
    public static IReadOnlyList<RelationshipError> Validate(
        Relationship proposed,
        IReadOnlyCollection<Relationship> people,
        int currentYear,
        string? editingId = null)
    {
        var errors = new List<RelationshipError>();
        var others = people.Where(person => person.Id != editingId).ToArray();

        if (string.IsNullOrWhiteSpace(proposed.Id))
            errors.Add(RelationshipError.MissingId);
        else if (others.Any(person => person.Id == proposed.Id))
            errors.Add(RelationshipError.DuplicateId);

        if (string.IsNullOrWhiteSpace(proposed.DisplayName))
            errors.Add(RelationshipError.MissingDisplayName);

        switch (proposed.Category)
        {
            case RelationshipCategory.Relative:
                if (proposed.MeetingYear.HasValue)
                    errors.Add(RelationshipError.RelativeHasMeetingYear);

                if ((proposed.KinshipType is { } type && !Enum.IsDefined(type)) ||
                    (proposed.KinshipLabel is not null && string.IsNullOrWhiteSpace(proposed.KinshipLabel)))
                    errors.Add(RelationshipError.InvalidKinship);

                if (proposed.KinshipType is KinshipType.Father or KinshipType.Mother &&
                    IsParentTypeOccupied(others, proposed.KinshipType.Value))
                    errors.Add(RelationshipError.DuplicateParent);

                if (proposed.LineageViaId is { } viaId &&
                    !others.Any(person => person.Id == viaId && CanLinkFamilyBranch(proposed, person)))
                    errors.Add(RelationshipError.InvalidFamilyBranch);
                break;

            case RelationshipCategory.Friend:
            case RelationshipCategory.Acquaintance:
                if (proposed.KinshipType.HasValue || proposed.KinshipLabel is not null || proposed.LineageViaId is not null)
                    errors.Add(RelationshipError.SocialRelationshipHasFamilyDetails);

                if (proposed.MeetingYear is { } year && !IsMeetingYear(year, currentYear))
                    errors.Add(RelationshipError.InvalidMeetingYear);
                break;

            default:
                errors.Add(RelationshipError.InvalidCategory);
                break;
        }

        return errors;
    }

    public static int FamilyGeneration(Relationship person)
    {
        if (person.Category != RelationshipCategory.Relative)
            return 0;

        return (person.KinshipType is { } type ? KinshipNames.Get(type) : person.KinshipLabel?.Trim())?.ToUpperInvariant() switch
        {
            "GREAT-GRANDFATHER" or "GREAT-GRANDMOTHER" => -3,
            "GRANDFATHER" or "GRANDMOTHER" => -2,
            "FATHER" or "MOTHER" => -1,
            "SON" or "DAUGHTER" => 1,
            "GRANDSON" or "GRANDDAUGHTER" => 2,
            "GREAT-GRANDSON" or "GREAT-GRANDDAUGHTER" => 3,
            _ => 0,
        };
    }

    public static bool CanLinkFamilyBranch(Relationship person, Relationship via)
    {
        var generation = FamilyGeneration(person);
        return via.Id != person.Id &&
               Math.Abs(generation) > 1 &&
               FamilyGeneration(via) == generation - Math.Sign(generation);
    }

    public static bool IsMeetingYear(int year, int currentYear) => year >= 1000 && year <= currentYear;

    public static bool IsParentTypeOccupied(IEnumerable<Relationship> people, KinshipType type, string? editingId = null) =>
        (type is KinshipType.Father or KinshipType.Mother) &&
        people.Any(person => person.Id != editingId && IsParentOfType(person, type));

    private static bool IsParentOfType(Relationship person, KinshipType type) =>
        person.Category == RelationshipCategory.Relative &&
        (person.KinshipType == type ||
         (person.KinshipType is null &&
          string.Equals(person.KinshipLabel?.Trim(), type.ToString(), StringComparison.OrdinalIgnoreCase)));
}
