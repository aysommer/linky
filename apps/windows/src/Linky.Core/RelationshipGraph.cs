namespace Linky.Core;

public enum RelationshipLayer
{
    Family,
    Social,
}

public readonly record struct GraphPoint(double X, double Y);

public sealed record GraphNode(Relationship? Person, GraphPoint Center)
{
    public double Width => Person is null ? 72 : 160;
    public double Height => Person switch
    {
        null => 43,
        { KinshipType: not null } or { KinshipLabel: not null } or { MeetingYear: not null } => 84,
        _ => 64,
    };
}

public enum GraphEdgeStyle
{
    Straight,
    Branch,
    UnassignedBranch,
}

public sealed record GraphEdge(GraphNode Source, GraphNode Target, GraphEdgeStyle Style, IReadOnlyList<GraphPoint> Points);

public sealed record RelationshipGraph(IReadOnlyList<GraphNode> Nodes, IReadOnlyList<GraphEdge> Edges);
