namespace Linky.Core;

public sealed class LocalRelationshipStorage(string directory)
{
    private readonly string path = Path.Combine(directory, "relationships.json");
    private readonly string lockPath = Path.Combine(directory, "relationships.lock");
    private string? loadedJson;

    public IReadOnlyList<Relationship> Load(int currentYear)
    {
        using var guard = AcquireLock();
        loadedJson = ReadCurrent();
        return loadedJson is null ? [] : RelationshipBackup.Parse(loadedJson, currentYear);
    }

    public void Save(IReadOnlyList<Relationship> people)
    {
        using var guard = AcquireLock();
        if (!string.Equals(ReadCurrent(), loadedJson, StringComparison.Ordinal))
            throw new IOException("Saved relationships changed in another Linky window. Reopen Linky and try again.");

        var json = RelationshipBackup.Serialize(people);
        AtomicTextFile.Write(path, json);
        loadedJson = json;
    }

    private FileStream AcquireLock()
    {
        Directory.CreateDirectory(directory);
        return new FileStream(lockPath, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
    }

    private string? ReadCurrent()
    {
        try
        {
            return File.ReadAllText(path);
        }
        catch (FileNotFoundException)
        {
            return null;
        }
    }
}
