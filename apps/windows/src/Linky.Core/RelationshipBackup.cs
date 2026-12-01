using System.Text;
using System.Text.Json;

namespace Linky.Core;

public static class RelationshipBackup
{
    private const int CurrentVersion = 3;

    private static readonly Dictionary<string, RelationshipCategory> Categories =
        Enum.GetValues<RelationshipCategory>().ToDictionary(value => CategoryName(value), StringComparer.Ordinal);

    private static readonly Dictionary<string, KinshipType> Kinships =
        Enum.GetValues<KinshipType>().ToDictionary(KinshipNames.Get, StringComparer.Ordinal);

    public static string Serialize(IEnumerable<Relationship> people)
    {
        using var buffer = new MemoryStream();
        using (var writer = new Utf8JsonWriter(buffer, new JsonWriterOptions { Indented = true }))
        {
            writer.WriteStartObject();
            writer.WriteNumber("version", CurrentVersion);
            writer.WriteStartArray("people");
            foreach (var person in people)
            {
                writer.WriteStartObject();
                writer.WriteString("id", person.Id);
                writer.WriteString("displayName", person.DisplayName);
                writer.WriteString("category", CategoryName(person.Category));
                if (person.KinshipType is { } type)
                    writer.WriteString("kinshipType", KinshipNames.Get(type));
                if (person.KinshipLabel is { } label)
                    writer.WriteString("kinshipLabel", label);
                if (person.LineageViaId is { } via)
                    writer.WriteString("lineageViaId", via);
                if (person.MeetingYear is { } year)
                    writer.WriteNumber("meetingYear", year);
                writer.WriteEndObject();
            }

            writer.WriteEndArray();
            writer.WriteEndObject();
        }

        return Encoding.UTF8.GetString(buffer.GetBuffer(), 0, (int)buffer.Length) + "\n";
    }

    public static IReadOnlyList<Relationship> Parse(string json, int currentYear)
    {
        using var document = ParseDocument(json);
        var root = document.RootElement;
        var version = Property(root, "version");
        if (version.ValueKind == JsonValueKind.Undefined)
            throw new InvalidDataException("The backup is missing its version.");
        if (version.ValueKind != JsonValueKind.Number || !version.TryGetDouble(out var number) ||
            number is not (1 or 2 or CurrentVersion))
            throw new InvalidDataException("Choose a supported Linky backup (version 1, 2, or 3).");

        var entries = Property(root, "people");
        if (entries.ValueKind != JsonValueKind.Array)
            throw new InvalidDataException("The backup must contain a people array.");

        var people = new List<Relationship>();
        var byId = new Dictionary<string, Relationship>(StringComparer.Ordinal);
        var parents = new HashSet<KinshipType>();
        foreach (var entry in entries.EnumerateArray())
        {
            var row = people.Count + 1;
            var id = RequiredText(Property(entry, "id"), row, "a non-empty ID");
            var name = RequiredText(Property(entry, "displayName"), row, "a non-empty display name");
            var categoryName = RequiredText(Property(entry, "category"), row, "a category");
            if (!Categories.TryGetValue(categoryName, out var category))
                throw RowError(row, "Choose relative, friend, or acquaintance.");

            var typeValue = Property(entry, "kinshipType");
            var labelValue = Property(entry, "kinshipLabel");
            var branchValue = Property(entry, "lineageViaId");
            var yearValue = Property(entry, "meetingYear");
            var person = category == RelationshipCategory.Relative
                ? ParseRelative(id, name, typeValue, labelValue, branchValue, yearValue, row, parents)
                : ParseContact(id, name, category, typeValue, labelValue, branchValue, yearValue, row, currentYear);

            if (!byId.TryAdd(id, person))
                throw RowError(row, "The ID is already used by another person.");
            people.Add(person);
        }

        for (var index = 0; index < people.Count; index++)
        {
            var person = people[index];
            if (person.LineageViaId is { } viaId &&
                (!byId.TryGetValue(viaId, out var via) || !RelationshipRules.CanLinkFamilyBranch(person, via)))
                throw RowError(index + 1, "The family branch must refer to a relative in the intervening generation.");
        }

        return people.AsReadOnly();
    }

    private static Relationship ParseRelative(string id, string name, JsonElement typeValue, JsonElement labelValue,
        JsonElement branchValue, JsonElement yearValue, int row, HashSet<KinshipType> parents)
    {
        if (yearValue.ValueKind != JsonValueKind.Undefined)
            throw RowError(row, "A relative cannot have a meeting year.");

        var typeName = OptionalText(typeValue, row, "a kinship type");
        KinshipType? type = null;
        if (typeName is not null)
        {
            if (!Kinships.TryGetValue(typeName, out var value))
                throw RowError(row, "Choose a kinship type supported by Linky.");
            if (value is KinshipType.Father or KinshipType.Mother && !parents.Add(value))
                throw RowError(row, $"More than one {typeName.ToLowerInvariant()} is assigned.");
            type = value;
        }

        return new Relationship(id, name, RelationshipCategory.Relative, type,
            OptionalText(labelValue, row, "a kinship label"),
            OptionalText(branchValue, row, "a family branch ID"));
    }

    private static Relationship ParseContact(string id, string name, RelationshipCategory category, JsonElement typeValue,
        JsonElement labelValue, JsonElement branchValue, JsonElement yearValue, int row, int currentYear)
    {
        if (typeValue.ValueKind != JsonValueKind.Undefined || labelValue.ValueKind != JsonValueKind.Undefined ||
            branchValue.ValueKind != JsonValueKind.Undefined)
            throw RowError(row, "Only relatives can have kinship or family branch data.");

        int? year = null;
        if (yearValue.ValueKind != JsonValueKind.Undefined)
        {
            if (yearValue.ValueKind != JsonValueKind.Number || !yearValue.TryGetDouble(out var value) ||
                value < 1000 || value > currentYear || value != Math.Truncate(value))
                throw RowError(row, "Enter a four-digit meeting year up to the current year.");
            year = (int)value;
        }

        return new Relationship(id, name, category, MeetingYear: year);
    }

    private static JsonDocument ParseDocument(string json)
    {
        try
        {
            return JsonDocument.Parse(json);
        }
        catch (JsonException exception)
        {
            throw new InvalidDataException("This file is not valid JSON.", exception);
        }
    }

    private static JsonElement Property(JsonElement element, string property) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(property, out var value) ? value : default;

    private static string RequiredText(JsonElement value, int row, string description)
    {
        if (value.ValueKind == JsonValueKind.String && value.GetString() is { } text && !string.IsNullOrWhiteSpace(text))
            return text;
        throw RowError(row, $"Provide {description}.");
    }

    private static string? OptionalText(JsonElement value, int row, string description) =>
        value.ValueKind == JsonValueKind.Undefined ? null : RequiredText(value, row, description);

    private static InvalidDataException RowError(int row, string message) => new($"Person {row}: {message}");

    private static string CategoryName(RelationshipCategory value) => value.ToString().ToLowerInvariant();
}
