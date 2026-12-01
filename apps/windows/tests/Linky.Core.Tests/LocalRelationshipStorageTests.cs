using Xunit;

namespace Linky.Core.Tests;

public sealed class LocalRelationshipStorageTests : IDisposable
{
    private readonly string directory = Directory.CreateTempSubdirectory("linky-tests-").FullName;
    private static readonly Relationship Friend = new("id", "Alex", RelationshipCategory.Friend, MeetingYear: 2011);

    [Fact]
    public void ChangesSurviveReopeningAndReplacingWithAnEmptyBackup()
    {
        var storage = new LocalRelationshipStorage(directory);
        var book = new RelationshipBook(storage.Load(2026), storage.Save);
        Assert.Empty(book.Save(Friend, 2026, isEdit: false));
        Assert.Equal(Friend, Assert.Single(new LocalRelationshipStorage(directory).Load(2026)));

        book.Replace([]);
        Assert.Empty(new LocalRelationshipStorage(directory).Load(2026));
        Assert.Empty(Directory.GetFiles(directory, "*.tmp"));
    }

    [Fact]
    public void AnOlderWindowCannotOverwriteNewerChanges()
    {
        var storage = new LocalRelationshipStorage(directory);
        var staleStorage = new LocalRelationshipStorage(directory);
        var book = new RelationshipBook(storage.Load(2026), storage.Save);
        var staleBook = new RelationshipBook(staleStorage.Load(2026), staleStorage.Save);

        Assert.Empty(book.Save(Friend, 2026, isEdit: false));
        Assert.Throws<IOException>(() => staleBook.Replace([Friend with { DisplayName = "Other" }]));
        Assert.Empty(staleBook.People);
        Assert.Equal(Friend, Assert.Single(new LocalRelationshipStorage(directory).Load(2026)));
    }

    [Fact]
    public void AWriteFailureDoesNotChangeTheInMemoryGraph()
    {
        var book = new RelationshipBook([Friend], _ => throw new IOException("Disk is unavailable."));

        Assert.Throws<IOException>(() => book.Remove(Friend.Id));
        Assert.Throws<IOException>(() => book.Save(Friend with { DisplayName = "Other" }, 2026, isEdit: true));
        Assert.Equal(Friend, Assert.Single(book.People));
    }

    [Fact]
    public void ACorruptFileSurvivesLoadingAndCanBeReplacedAfterRecovery()
    {
        var path = Path.Combine(directory, "relationships.json");
        File.WriteAllText(path, "corrupt");
        var storage = new LocalRelationshipStorage(directory);

        Assert.Throws<InvalidDataException>(() => storage.Load(2026));
        Assert.Equal("corrupt", File.ReadAllText(path));
        storage.Save([Friend]);
        Assert.Equal(Friend, Assert.Single(new LocalRelationshipStorage(directory).Load(2026)));
    }

    public void Dispose() => Directory.Delete(directory, recursive: true);
}
