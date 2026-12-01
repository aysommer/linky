namespace Linky.Core;

public sealed class RelationshipBook
{
    private readonly List<Relationship> people;

    public RelationshipBook(IEnumerable<Relationship> initialPeople)
    {
        people = initialPeople.ToList();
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

        if (isEdit)
        {
            people[index] = proposed;
            ClearInvalidBranches(proposed.Id, proposed);
        }
        else
        {
            people.Add(proposed);
        }

        return errors;
    }

    public bool Remove(string id)
    {
        var index = people.FindIndex(person => person.Id == id);
        if (index < 0)
            return false;

        people.RemoveAt(index);
        ClearInvalidBranches(id, null);
        return true;
    }

    private void ClearInvalidBranches(string id, Relationship? replacement)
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
