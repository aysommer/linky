namespace Linky.Core;

public enum RelationshipLayer
{
    Family,
    Social,
}

public readonly record struct GraphPoint(double X, double Y);

public sealed record GraphNode(Relationship? Person, GraphPoint Center);

public enum GraphEdgeStyle
{
    Straight,
    Branch,
    UnassignedBranch,
}

public sealed record GraphEdge(GraphNode Source, GraphNode Target, GraphEdgeStyle Style);

public sealed record RelationshipGraph(IReadOnlyList<GraphNode> Nodes, IReadOnlyList<GraphEdge> Edges);
