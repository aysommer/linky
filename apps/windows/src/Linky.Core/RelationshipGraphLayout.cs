namespace Linky.Core;

public static class RelationshipGraphLayout
{
    private const double NodeSpacing = 220;
    private const double GenerationSpacing = 160;
    private const double MinimumSocialRadius = 180;
    private const double RowClearance = 58;
    private const double SideLaneSpacing = 12;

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
        var radius = Math.Max(MinimumSocialRadius, people.Length * NodeSpacing / (2 * Math.PI));

        for (var index = 0; index < people.Length; index++)
        {
            var angle = 2 * Math.PI * index / people.Length + Math.PI / 2;
            var node = new GraphNode(people[index], new GraphPoint(radius * Math.Cos(angle), radius * Math.Sin(angle)));
            nodes.Add(node);
            edges.Add(new GraphEdge(me, node, GraphEdgeStyle.Straight, [
                RadialPort(me, node.Center.X, node.Center.Y),
                RadialPort(node, -node.Center.X, -node.Center.Y),
            ]));
        }
    }

    private static GraphPoint RadialPort(GraphNode node, double dx, double dy)
    {
        var scale = Math.Max(Math.Abs(dx) / (node.Width / 2), Math.Abs(dy) / (node.Height / 2));
        return new GraphPoint(node.Center.X + dx / scale, node.Center.Y + dy / scale);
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
                var rank = (++sideCount + 1) / 2;
                var side = sideCount % 2 == 0 ? 1 : -1;
                var node = new GraphNode(person, new GraphPoint(side * rank * NodeSpacing, 0));
                var laneY = -(RowClearance + (rank - 1) * SideLaneSpacing);
                nodes.Add(node);
                edges.Add(new GraphEdge(me, node, GraphEdgeStyle.Straight, [
                    new GraphPoint(side * me.Width / 2, 0),
                    new GraphPoint(side * NodeSpacing / 2, laneY),
                    new GraphPoint(node.Center.X, laneY),
                    new GraphPoint(node.Center.X, -node.Height / 2),
                ]));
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

        var sideClearance = sideCount > 0 ? RowClearance + ((sideCount + 1) / 2 - 1) * SideLaneSpacing : 0;

        void PlaceBranches(List<Relationship> roots, double left, GraphNode via)
        {
            for (var index = 0; index < roots.Count; index++)
            {
                var person = roots[index];
                var width = Slots(person) * NodeSpacing;
                var generation = RelationshipRules.FamilyGeneration(person);
                var direction = Math.Sign(generation);
                var clearance = direction < 0 ? sideClearance : 0;
                var x = left + width / 2;
                var y = generation * GenerationSpacing + direction * clearance;
                var node = new GraphNode(person, new GraphPoint(x, y));
                nodes.Add(node);

                var style = via == me && Math.Abs(generation) > 1
                    ? GraphEdgeStyle.UnassignedBranch
                    : GraphEdgeStyle.Branch;
                var points = new List<GraphPoint>
                {
                    new(via.Center.X, via.Center.Y + direction * via.Height / 2),
                };
                if (via == me)
                {
                    // Keep the root fan between the side ports, then enter each subtree's own column.
                    points.Add(new GraphPoint(-28 + 56d * (index + 1) / (roots.Count + 1),
                        direction * (clearance + 16 + me.Height / 2)));
                    points.Add(new GraphPoint(x, direction * (clearance + GenerationSpacing - RowClearance)));
                }
                else
                {
                    points.Add(new GraphPoint(x, y - direction * RowClearance));
                }
                points.Add(new GraphPoint(x, y - direction * node.Height / 2));

                if (generation < 0)
                    points.Reverse();
                edges.Add(generation < 0
                    ? new GraphEdge(node, via, style, points)
                    : new GraphEdge(via, node, style, points));

                if (branches.TryGetValue(person.Id, out var branch))
                    PlaceBranches(branch, left, node);

                left += width;
            }
        }

        PlaceBranches(ancestors, -ancestors.Sum(Slots) * NodeSpacing / 2, me);
        PlaceBranches(descendants, -descendants.Sum(Slots) * NodeSpacing / 2, me);
    }
}
