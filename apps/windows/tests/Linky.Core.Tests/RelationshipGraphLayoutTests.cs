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
        Assert.Contains(graph.Edges, edge => edge.Source == grandmother && edge.Target == mother && edge.Style == GraphEdgeStyle.Branch);
        Assert.Contains(graph.Edges, edge => edge.Source == daughter && edge.Target == grandson && edge.Style == GraphEdgeStyle.Branch);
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

        Assert.Contains(graph.Edges, edge => edge.Source == Node(graph, "grandmother") && edge.Target == me && edge.Style == GraphEdgeStyle.UnassignedBranch);
        Assert.Contains(graph.Edges, edge => edge.Source == me && edge.Target == Node(graph, "grandson") && edge.Style == GraphEdgeStyle.UnassignedBranch);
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
        Assert.Contains(graph.Edges, edge => edge.Source == me && edge.Target == Node(graph, "friend") && edge.Style == GraphEdgeStyle.Straight);
        Assert.Contains(graph.Edges, edge => edge.Source == me && edge.Target == Node(graph, "contact") && edge.Style == GraphEdgeStyle.Straight);
    }

    [Fact]
    public void FamilyRoutesReserveSeparateLanesAndClearThePreviousGeneration()
    {
        Relationship[] people =
        [
            Relative("sister-1", KinshipType.Sister),
            Relative("brother-1", KinshipType.Brother),
            Relative("sister-2", KinshipType.Sister),
            Relative("mother", KinshipType.Mother),
            Relative("grandmother", KinshipType.Grandmother),
            Relative("grandfather", KinshipType.Grandfather, "mother"),
        ];
        var graph = RelationshipGraphLayout.Create(people, RelationshipLayer.Family);
        var near = Assert.Single(graph.Edges, edge => edge.Target.Person?.Id == "sister-1");
        var far = Assert.Single(graph.Edges, edge => edge.Target.Person?.Id == "sister-2");
        var skipped = Assert.Single(graph.Edges, edge => edge.Source.Person?.Id == "grandmother");
        var mother = Node(graph, "mother");

        Assert.Equal(near.Points[0], far.Points[0]);
        Assert.Equal(near.Points[1].Y, near.Points[2].Y);
        Assert.Equal(far.Points[1].Y, far.Points[2].Y);
        Assert.True(far.Points[2].Y < near.Points[2].Y);
        Assert.Equal(far.Target.Center.Y - far.Target.Height / 2, far.Points[^1].Y);
        Assert.True(far.Points[2].Y > mother.Center.Y + mother.Height / 2);
        Assert.True(skipped.Points[0].X > mother.Center.X + mother.Width / 2);
        Assert.Equal(skipped.Points[0].X, skipped.Points[1].X);
        Assert.Equal(GraphEdgeStyle.UnassignedBranch, skipped.Style);
    }

    private static GraphNode Node(RelationshipGraph graph, string id) =>
        Assert.Single(graph.Nodes, node => node.Person?.Id == id);

    private static Relationship Relative(string id, KinshipType type, string? via = null) =>
        new(id, id, RelationshipCategory.Relative, type, LineageViaId: via);
}
