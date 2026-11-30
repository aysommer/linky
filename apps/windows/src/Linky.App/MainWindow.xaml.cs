using Linky.Core;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Shapes;
using Microsoft.UI.Input;
using Windows.Foundation;

namespace Linky.App;

public sealed partial class MainWindow : Window
{
    private const double CardWidth = 176;
    private const double CardHeight = 84;
    private const double MeWidth = 80;
    private const double MeHeight = 44;
    private readonly IReadOnlyList<Relationship> people;
    private double fitZoom = 1;
    private uint? panPointer;
    private Point panStart;
    private Point panOffsets;

    public MainWindow() : this(Array.Empty<Relationship>()) { }

    internal MainWindow(IReadOnlyList<Relationship> people)
    {
        this.people = people;
        InitializeComponent();
    }

    private void LayerChanged(object sender, SelectionChangedEventArgs args) => RenderGraph();
    private void ViewportChanged(object sender, SizeChangedEventArgs args) => RenderGraph();

    private void RenderGraph()
    {
        if (GraphCanvas is null || WindowRoot is null || GraphFrame is null || GraphSecondaryText is null || GraphScroll.ActualWidth <= 0 || GraphScroll.ActualHeight <= 0)
            return;

        var graph = RelationshipGraphLayout.Create(people,
            Layers.SelectedIndex == 1 ? RelationshipLayer.Social : RelationshipLayer.Family);
        var left = graph.Nodes.Min(node => node.Center.X - SizeOf(node).Width / 2);
        var right = graph.Nodes.Max(node => node.Center.X + SizeOf(node).Width / 2);
        var top = graph.Nodes.Min(node => node.Center.Y - SizeOf(node).Height / 2);
        var bottom = graph.Nodes.Max(node => node.Center.Y + SizeOf(node).Height / 2);
        var viewportWidth = GraphScroll.ActualWidth;
        var viewportHeight = GraphScroll.ActualHeight;

        fitZoom = Math.Clamp(Math.Min(viewportWidth / (right - left + 56), viewportHeight / (bottom - top + 56)),
            GraphScroll.MinZoomFactor, 1);
        var paddingX = viewportWidth / fitZoom;
        var paddingY = viewportHeight / fitZoom;
        var origin = new Point(paddingX - left, paddingY - top);
        GraphCanvas.Width = right - left + 2 * paddingX;
        GraphCanvas.Height = bottom - top + 2 * paddingY;
        GraphCanvas.Children.Clear();

        foreach (var edge in graph.Edges)
            AddEdge(edge, origin);

        foreach (var node in graph.Nodes)
            AddCard(node, origin);

        GraphCanvas.DispatcherQueue.TryEnqueue(() =>
        {
            GraphScroll.UpdateLayout();
            CenterView(fitZoom);
        });
    }

    private static Size SizeOf(GraphNode node) =>
        node.Person is null ? new Size(MeWidth, MeHeight) : new Size(CardWidth, CardHeight);

    private void AddEdge(GraphEdge edge, Point origin)
    {
        var source = new Point(origin.X + edge.Source.Center.X, origin.Y + edge.Source.Center.Y);
        var target = new Point(origin.X + edge.Target.Center.X, origin.Y + edge.Target.Center.Y);
        var points = new PointCollection();
        if (edge.Style == GraphEdgeStyle.Straight)
        {
            points.Add(CardEdge(source, target, SizeOf(edge.Source)));
            points.Add(CardEdge(target, source, SizeOf(edge.Target)));
        }
        else
        {
            source.Y += SizeOf(edge.Source).Height / 2;
            target.Y -= SizeOf(edge.Target).Height / 2;
            var midpoint = (source.Y + target.Y) / 2;
            if (edge.Style == GraphEdgeStyle.UnassignedBranch)
            {
                var towardMe = edge.Source.Person is null ? 1 : -1;
                var meEdge = towardMe > 0 ? source.Y : target.Y;
                const double nearestGenerationGap = 48;
                midpoint = meEdge + towardMe * nearestGenerationGap;
            }
            points.Add(source);
            points.Add(new Point(source.X, midpoint));
            points.Add(new Point(target.X, midpoint));
            points.Add(target);
        }

        var line = new Polyline
        {
            Points = points,
            Stroke = GraphSecondaryText.Foreground,
            StrokeThickness = 1,
            IsHitTestVisible = false,
        };
        if (edge.Style == GraphEdgeStyle.UnassignedBranch)
            line.StrokeDashArray = new DoubleCollection { 5, 4 };
        GraphCanvas.Children.Add(line);
    }

    private static Point CardEdge(Point center, Point other, Size card)
    {
        var dx = other.X - center.X;
        var dy = other.Y - center.Y;
        var scale = Math.Max(Math.Abs(dx) / (card.Width / 2), Math.Abs(dy) / (card.Height / 2));
        return scale == 0 ? center : new Point(center.X + dx / scale, center.Y + dy / scale);
    }

    private void AddCard(GraphNode node, Point origin)
    {
        var size = SizeOf(node);
        var card = new Border
        {
            Width = size.Width,
            Height = size.Height,
            CornerRadius = new CornerRadius(8),
            BorderThickness = new Thickness(1),
            BorderBrush = GraphFrame.BorderBrush,
            Background = WindowRoot.Background,
            Padding = new Thickness(12, 6, 12, 6),
        };
        var labels = new StackPanel
        {
            VerticalAlignment = VerticalAlignment.Center,
            HorizontalAlignment = node.Person is null ? HorizontalAlignment.Center : HorizontalAlignment.Stretch,
            Spacing = 2,
        };
        var name = node.Person?.DisplayName ?? "Me";
        labels.Children.Add(new TextBlock
        {
            Text = name,
            TextTrimming = TextTrimming.CharacterEllipsis,
            FontWeight = Microsoft.UI.Text.FontWeights.SemiBold,
        });

        if (node.Person is { } person)
        {
            var detail = person.Category == RelationshipCategory.Relative
                ? KinshipLabel(person)
                : person.MeetingYear is { } year ? $"Met in {year}" : null;
            AddCardDetail(labels, person.Category.ToString());
            if (!string.IsNullOrWhiteSpace(detail))
                AddCardDetail(labels, detail);
            AutomationProperties.SetName(card, $"{name}, {person.Category}{(detail is null ? "" : $", {detail}")}");
            ToolTipService.SetToolTip(card, name);
        }
        else
        {
            AutomationProperties.SetName(card, name);
        }

        card.Child = labels;
        Canvas.SetLeft(card, origin.X + node.Center.X - size.Width / 2);
        Canvas.SetTop(card, origin.Y + node.Center.Y - size.Height / 2);
        GraphCanvas.Children.Add(card);
    }

    private static string? KinshipLabel(Relationship person) => person.KinshipType switch
    {
        KinshipType.GreatGrandfather => "Great-grandfather",
        KinshipType.GreatGrandmother => "Great-grandmother",
        KinshipType.GreatGrandson => "Great-grandson",
        KinshipType.GreatGranddaughter => "Great-granddaughter",
        { } type => type.ToString(),
        null => person.KinshipLabel,
    };

    private void AddCardDetail(StackPanel labels, string text) =>
        labels.Children.Add(new TextBlock
        {
            Text = text,
            FontSize = 12,
            TextTrimming = TextTrimming.CharacterEllipsis,
            Foreground = GraphSecondaryText.Foreground,
        });

    private void FitView(object sender, RoutedEventArgs args) => CenterView(fitZoom);
    private void ZoomIn(object sender, RoutedEventArgs args) => ZoomBy(1.25);
    private void ZoomOut(object sender, RoutedEventArgs args) => ZoomBy(0.8);

    private void CenterView(double zoom) =>
        ChangeViewAround(GraphCanvas.Width / 2, GraphCanvas.Height / 2, zoom);

    private void ZoomBy(double factor)
    {
        var zoom = GraphScroll.ZoomFactor;
        var centerX = (GraphScroll.HorizontalOffset + GraphScroll.ViewportWidth / 2) / zoom;
        var centerY = (GraphScroll.VerticalOffset + GraphScroll.ViewportHeight / 2) / zoom;
        ChangeViewAround(centerX, centerY, Math.Clamp(zoom * factor, GraphScroll.MinZoomFactor, GraphScroll.MaxZoomFactor));
    }

    private void ChangeViewAround(double centerX, double centerY, double zoom) =>
        GraphScroll.ChangeView(
            Math.Max(0, centerX * zoom - GraphScroll.ViewportWidth / 2),
            Math.Max(0, centerY * zoom - GraphScroll.ViewportHeight / 2),
            (float)zoom,
            disableAnimation: true);

    private void PanStarted(object sender, PointerRoutedEventArgs args)
    {
        var point = args.GetCurrentPoint(GraphScroll);
        if (args.Pointer.PointerDeviceType != PointerDeviceType.Mouse ||
            !(point.Properties.IsMiddleButtonPressed ||
              point.Properties.IsLeftButtonPressed && ReferenceEquals(args.OriginalSource, GraphCanvas)) ||
            !GraphCanvas.CapturePointer(args.Pointer))
            return;

        panPointer = args.Pointer.PointerId;
        panStart = point.Position;
        panOffsets = new Point(GraphScroll.HorizontalOffset, GraphScroll.VerticalOffset);
        args.Handled = true;
    }

    private void PanMoved(object sender, PointerRoutedEventArgs args)
    {
        if (panPointer != args.Pointer.PointerId)
            return;

        var position = args.GetCurrentPoint(GraphScroll).Position;
        GraphScroll.ChangeView(
            Math.Max(0, panOffsets.X + panStart.X - position.X),
            Math.Max(0, panOffsets.Y + panStart.Y - position.Y),
            null,
            disableAnimation: true);
        args.Handled = true;
    }

    private void PanEnded(object sender, PointerRoutedEventArgs args)
    {
        if (panPointer != args.Pointer.PointerId)
            return;

        panPointer = null;
        GraphCanvas.ReleasePointerCapture(args.Pointer);
        args.Handled = true;
    }

    private void PanCaptureLost(object sender, PointerRoutedEventArgs args)
    {
        if (panPointer == args.Pointer.PointerId)
            panPointer = null;
    }
}
