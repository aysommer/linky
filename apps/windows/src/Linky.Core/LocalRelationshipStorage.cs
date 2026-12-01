using System.Text;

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
        var temporary = Path.Combine(directory, $"relationships-{Guid.NewGuid():N}.tmp");
        try
        {
            using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                stream.Write(Encoding.UTF8.GetBytes(json));
                stream.Flush(flushToDisk: true);
            }
            File.Move(temporary, path, overwrite: true);
            loadedJson = json;
        }
        finally
        {
            if (File.Exists(temporary))
                File.Delete(temporary);
        }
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
