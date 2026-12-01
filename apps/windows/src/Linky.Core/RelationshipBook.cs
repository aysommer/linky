namespace Linky.Core;

public sealed class RelationshipBook
{
    private readonly List<Relationship> people;
    private readonly Action<IReadOnlyList<Relationship>>? persist;

    public RelationshipBook(IEnumerable<Relationship> initialPeople, Action<IReadOnlyList<Relationship>>? persist = null)
    {
        people = initialPeople.ToList();
        this.persist = persist;
        People = people.AsReadOnly();
    }

    public IReadOnlyList<Relationship> People { get; }

    public IReadOnlyList<RelationshipError> Save(Relationship proposed, int currentYear, bool isEdit)
    {
        var index = isEdit ? people.FindIndex(person => person.Id == proposed.Id) : -1;
        if (isEdit && index < 0)
            return [RelationshipError.RelationshipNotFound];

        var errors = RelationshipRules.Validate(proposed, people, currentYear, isEdit ? proposed.Id : null);
        if (errors.Count != 0)
            return errors;

        var updated = people.ToList();
        if (isEdit)
        {
            updated[index] = proposed;
            ClearInvalidBranches(updated, proposed.Id, proposed);
        }
        else
        {
            updated.Add(proposed);
        }

        Replace(updated);
        return errors;
    }

    public bool Remove(string id)
    {
        var index = people.FindIndex(person => person.Id == id);
        if (index < 0)
            return false;

        var updated = people.ToList();
        updated.RemoveAt(index);
        ClearInvalidBranches(updated, id, null);
        Replace(updated);
        return true;
    }

    public void Replace(IReadOnlyList<Relationship> replacement)
    {
        var next = replacement.ToArray();
        persist?.Invoke(next);
        people.Clear();
        people.AddRange(next);
    }

    private static void ClearInvalidBranches(List<Relationship> people, string id, Relationship? replacement)
    {
        for (var index = 0; index < people.Count; index++)
        {
            var person = people[index];
            if (person.LineageViaId == id &&
                (replacement is null || !RelationshipRules.CanLinkFamilyBranch(person, replacement)))
            {
                people[index] = person with { LineageViaId = null };
            }
        }
    }
}
