using System.Text.Json;
using Xunit;

namespace Linky.Core.Tests;

public sealed class RelationshipBackupTests
{
    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    public void ReadsWebFixturesAndWritesCanonicalVersionThree(int version)
    {
        var path = Path.Combine(AppContext.BaseDirectory, "BackupFixtures", $"v{version}.json");
        var fixture = File.ReadAllText(path);
        var people = RelationshipBackup.Parse(fixture, 2026);
        var exported = RelationshipBackup.Serialize(people);

        using var expected = JsonDocument.Parse(fixture);
        using var output = JsonDocument.Parse(exported);
        Assert.Equal(3, output.RootElement.GetProperty("version").GetInt32());
        Assert.True(JsonElement.DeepEquals(expected.RootElement.GetProperty("people"), output.RootElement.GetProperty("people")));
        Assert.Equal(people, RelationshipBackup.Parse(exported, 2026));
    }

    [Theory]
    [InlineData("{")]
    [InlineData("""{"version":4,"people":[]}""")]
    [InlineData("""{"version":3,"people":[{"id":"a","displayName":"Alex","category":"friend","meetingYear":null}]}""")]
    [InlineData("""{"version":3,"people":[{"id":"a","displayName":"Alex","category":"friend","meetingYear":2027}]}""")]
    [InlineData("""{"version":3,"people":[{"id":"a","displayName":"Alex","category":"Relative"}]}""")]
    [InlineData("""{"version":3,"people":[{"id":"a","displayName":"Alex","category":"friend","kinshipType":"Father"}]}""")]
    [InlineData("""{"version":3,"people":[{"id":"a","displayName":"Alex","category":"relative","kinshipType":"Grandmother","lineageViaId":"missing"}]}""")]
    [InlineData("""{"version":3,"people":[{"id":"a","displayName":"Alex","category":"friend"},{"id":"a","displayName":"Sam","category":"friend"}]}""")]
    [InlineData("""{"version":3,"people":[{"id":"a","displayName":"Alex","category":"relative","kinshipType":"Father"},{"id":"b","displayName":"Sam","category":"relative","kinshipType":"Father"}]}""")]
    public void RejectsInvalidBackups(string json) =>
        Assert.Throws<InvalidDataException>(() => RelationshipBackup.Parse(json, 2026));
}
