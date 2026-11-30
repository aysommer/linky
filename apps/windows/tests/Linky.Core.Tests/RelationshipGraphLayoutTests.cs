using Xunit;

namespace Linky.Core.Tests;

public sealed class RelationshipGraphLayoutTests
{
    [Theory]
    [InlineData(RelationshipLayer.Family)]
    [InlineData(RelationshipLayer.Social)]
    public void EmptyLayersContainOnlyMe(RelationshipLayer layer)
    {
        var graph = RelationshipGraphLayout.Create([], layer);

        var me = Assert.Single(graph.Nodes);
        Assert.Null(me.Person);
        Assert.Equal(new GraphPoint(0, 0), me.Center);
        Assert.Empty(graph.Edges);
    }

    [Fact]
    public void FamilyBranchesFollowTheirGenerationsAndSkipSocialContacts()
    {
        Relationship[] people =
        [
            Relative("grandmother", KinshipType.Grandmother, "mother"),
            Relative("mother", KinshipType.Mother),
            Relative("father", KinshipType.Father),
            Relative("grandfather", KinshipType.Grandfather, "father"),
            Relative("daughter", KinshipType.Daughter),
            Relative("grandson", KinshipType.Grandson, "daughter"),
            Relative("sister", KinshipType.Sister),
            new("friend", "Sam", RelationshipCategory.Friend),
        ];
        var graph = RelationshipGraphLayout.Create(people, RelationshipLayer.Family);
        var me = Assert.Single(graph.Nodes, node => node.Person is null);
        var mother = Node(graph, "mother");
        var grandmother = Node(graph, "grandmother");
        var grandfather = Node(graph, "grandfather");
        var father = Node(graph, "father");
        var daughter = Node(graph, "daughter");
        var grandson = Node(graph, "grandson");
        var sister = Node(graph, "sister");

        Assert.DoesNotContain(graph.Nodes, node => node.Person?.Id == "friend");
        Assert.True(grandmother.Center.Y < mother.Center.Y && mother.Center.Y < me.Center.Y);
        Assert.True(me.Center.Y < daughter.Center.Y && daughter.Center.Y < grandson.Center.Y);
        Assert.Equal(me.Center.Y, sister.Center.Y);
        Assert.NotEqual(me.Center.X, sister.Center.X);
        Assert.Equal(mother.Center.X, grandmother.Center.X);
        Assert.Equal(father.Center.X, grandfather.Center.X);
        Assert.NotEqual(grandmother.Center.X, grandfather.Center.X);
        Assert.Contains(new GraphEdge(grandmother, mother, GraphEdgeStyle.Branch), graph.Edges);
        Assert.Contains(new GraphEdge(daughter, grandson, GraphEdgeStyle.Branch), graph.Edges);
    }

    [Fact]
    public void MissingOrInvalidBranchUsesADashedLinkToMe()
    {
        Relationship[] people =
        [
            Relative("grandmother", KinshipType.Grandmother, "missing"),
            Relative("grandson", KinshipType.Grandson, "father"),
            Relative("father", KinshipType.Father),
        ];
        var graph = RelationshipGraphLayout.Create(people, RelationshipLayer.Family);
        var me = Assert.Single(graph.Nodes, node => node.Person is null);

        Assert.Contains(new GraphEdge(Node(graph, "grandmother"), me, GraphEdgeStyle.UnassignedBranch), graph.Edges);
        Assert.Contains(new GraphEdge(me, Node(graph, "grandson"), GraphEdgeStyle.UnassignedBranch), graph.Edges);
    }

    [Fact]
    public void SocialLayerCreatesAnEdgeFromMeToEachContactAndKeepsTheirDetails()
    {
        Relationship[] people =
        [
            Relative("father", KinshipType.Father),
            new("friend", "Sam", RelationshipCategory.Friend, MeetingYear: 2011),
            new("contact", "Taylor", RelationshipCategory.Acquaintance),
        ];
        var graph = RelationshipGraphLayout.Create(people, RelationshipLayer.Social);
        var me = Assert.Single(graph.Nodes, node => node.Person is null);

        Assert.Equal(3, graph.Nodes.Count);
        Assert.Equal(2, graph.Edges.Count);
        Assert.Equal(2011, Node(graph, "friend").Person!.MeetingYear);
        Assert.Contains(new GraphEdge(me, Node(graph, "friend"), GraphEdgeStyle.Straight), graph.Edges);
        Assert.Contains(new GraphEdge(me, Node(graph, "contact"), GraphEdgeStyle.Straight), graph.Edges);
    }

    private static GraphNode Node(RelationshipGraph graph, string id) =>
        Assert.Single(graph.Nodes, node => node.Person?.Id == id);

    private static Relationship Relative(string id, KinshipType type, string? via = null) =>
        new(id, id, RelationshipCategory.Relative, type, LineageViaId: via);
}
