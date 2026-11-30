namespace Linky.Core;

public static class RelationshipGraphLayout
{
    private const double NodeSpacing = 220;
    private const double GenerationSpacing = 160;
    private const double MinimumSocialRadius = 180;

    public static RelationshipGraph Create(IEnumerable<Relationship> people, RelationshipLayer layer)
    {
        var me = new GraphNode(null, new GraphPoint(0, 0));
        var nodes = new List<GraphNode> { me };
        var edges = new List<GraphEdge>();

        switch (layer)
        {
            case RelationshipLayer.Family:
                LayoutFamily(people.Where(person => person.Category == RelationshipCategory.Relative).ToArray(),
                    me, nodes, edges);
                break;
            case RelationshipLayer.Social:
                LayoutSocial(people.Where(person => person.Category is RelationshipCategory.Friend or RelationshipCategory.Acquaintance)
                    .ToArray(), me, nodes, edges);
                break;
            default:
                throw new ArgumentOutOfRangeException(nameof(layer));
        }

        return new RelationshipGraph(nodes, edges);
    }

    private static void LayoutSocial(Relationship[] people, GraphNode me, List<GraphNode> nodes, List<GraphEdge> edges)
    {
        var radius = people.Length < 2
            ? MinimumSocialRadius
            : Math.Max(MinimumSocialRadius, NodeSpacing / (2 * Math.Sin(Math.PI / people.Length)));

        for (var index = 0; index < people.Length; index++)
        {
            var angle = 2 * Math.PI * index / people.Length + Math.PI / 2;
            var node = new GraphNode(people[index], new GraphPoint(radius * Math.Cos(angle), radius * Math.Sin(angle)));
            nodes.Add(node);
            edges.Add(new GraphEdge(me, node, GraphEdgeStyle.Straight));
        }
    }

    private static void LayoutFamily(Relationship[] people, GraphNode me, List<GraphNode> nodes, List<GraphEdge> edges)
    {
        var byId = people.ToDictionary(person => person.Id, StringComparer.Ordinal);
        var branches = new Dictionary<string, List<Relationship>>(StringComparer.Ordinal);
        var ancestors = new List<Relationship>();
        var descendants = new List<Relationship>();
        var sideCount = 0;

        foreach (var person in people)
        {
            var generation = RelationshipRules.FamilyGeneration(person);
            if (generation == 0)
            {
                sideCount++;
                var column = ((sideCount + 1) / 2) * (sideCount % 2 == 0 ? 1 : -1);
                var node = new GraphNode(person, new GraphPoint(column * NodeSpacing, 0));
                nodes.Add(node);
                edges.Add(new GraphEdge(me, node, GraphEdgeStyle.Straight));
                continue;
            }

            if (person.LineageViaId is { } viaId &&
                byId.TryGetValue(viaId, out var via) &&
                RelationshipRules.CanLinkFamilyBranch(person, via))
            {
                if (!branches.TryGetValue(viaId, out var branch))
                    branches[viaId] = branch = [];
                branch.Add(person);
            }
            else
            {
                (generation < 0 ? ancestors : descendants).Add(person);
            }
        }

        int Slots(Relationship person) =>
            branches.TryGetValue(person.Id, out var branch) ? branch.Sum(Slots) : 1;

        void PlaceBranches(List<Relationship> roots, double left, GraphNode via)
        {
            foreach (var person in roots)
            {
                var width = Slots(person) * NodeSpacing;
                var generation = RelationshipRules.FamilyGeneration(person);
                var node = new GraphNode(person, new GraphPoint(left + width / 2, generation * GenerationSpacing));
                nodes.Add(node);

                var style = via.Person is null && Math.Abs(generation) > 1
                    ? GraphEdgeStyle.UnassignedBranch
                    : GraphEdgeStyle.Branch;
                edges.Add(generation < 0 ? new GraphEdge(node, via, style) : new GraphEdge(via, node, style));

                if (branches.TryGetValue(person.Id, out var branch))
                    PlaceBranches(branch, left, node);

                left += width;
            }
        }

        PlaceBranches(ancestors, -ancestors.Sum(Slots) * NodeSpacing / 2, me);
        PlaceBranches(descendants, -descendants.Sum(Slots) * NodeSpacing / 2, me);
    }
}
