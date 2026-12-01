using System.Globalization;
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
    private const double CardWidth = 160;
    private const double GraphDotGap = 24;
    private Point graphOrigin;
    private Size dotViewport;
    private double dotSpacing;
    private readonly RelationshipBook book;
    private readonly AppPreferencesStorage preferencesStorage;
    private readonly AppText text = new();
    private AppPreferences preferences;
    private bool dialogOpen;
    private double fitZoom = 1;
    private uint? panPointer;
    private Point panStart;
    private Point panOffsets;

    public MainWindow()
    {
        var directory = WindowsDistribution.DataDirectory;
        var storage = new LocalRelationshipStorage(directory);
        preferencesStorage = new AppPreferencesStorage(System.IO.Path.Combine(directory, "preferences.json"));
        preferences = preferencesStorage.Load(CultureInfo.CurrentUICulture);
        text.Language = preferences.Language;
        IReadOnlyList<Relationship> initial = [];
        string? loadError = null;
        try
        {
            initial = storage.Load(DateTime.Today.Year);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or InvalidDataException)
        {
            loadError = "LoadError";
        }

        book = new RelationshipBook(initial, storage.Save);
        InitializeComponent();
        AppWindow.SetIcon(System.IO.Path.Combine(AppContext.BaseDirectory, "Assets", "Linky.ico"));
        ApplyAppearance();
        WindowRoot.ActualThemeChanged += (_, _) => RenderGraph();
        if (loadError is not null)
        {
            ShowStorageError(loadError);
            AddRelativeButton.IsEnabled = false;
            AddSocialButtons.IsHitTestVisible = false;
            foreach (var child in AddSocialButtons.Children.OfType<Button>())
                child.IsEnabled = false;
        }
    }

    private async void OpenSettings(object sender, RoutedEventArgs args)
    {
        if (dialogOpen)
            return;

        dialogOpen = true;
        try
        {
            var settings = new SettingsDialog(this, book, text, preferences, SavePreferences) { XamlRoot = WindowRoot.XamlRoot };
            await settings.ShowPanelAsync();
            if (settings.GraphReplaced)
            {
                StorageStatus.IsOpen = false;
                AddRelativeButton.IsEnabled = true;
                AddSocialButtons.IsHitTestVisible = true;
                foreach (var child in AddSocialButtons.Children.OfType<Button>())
                    child.IsEnabled = true;
                RenderGraph();
            }
        }
        finally
        {
            dialogOpen = false;
        }
    }

    private void SavePreferences(AppPreferences value)
    {
        preferencesStorage.Save(value);
        preferences = value;
        text.Language = value.Language;
        ApplyAppearance();
    }

    private void ApplyAppearance()
    {
        WindowRoot.RequestedTheme = preferences.Theme.ToElementTheme();
        WindowRoot.Language = text.LanguageTag;
        SettingsButton.Content = text["Settings"];
        AddRelativeLabel.Text = text["AddRelative"];
        AddFriendLabel.Text = text["AddFriend"];
        AddAcquaintanceLabel.Text = text["AddAcquaintance"];
        AutomationProperties.SetName(AddRelativeButton, AddRelativeLabel.Text);
        AutomationProperties.SetName(AddFriendButton, AddFriendLabel.Text);
        AutomationProperties.SetName(AddAcquaintanceButton, AddAcquaintanceLabel.Text);
        FamilyLayerButton.Content = text["Relatives"];
        SocialLayerButton.Content = text["Social"];
        SetZoomLabel(FitButton, text["Fit"]);
        AutomationProperties.SetName(Layers, text["Layer"]);
        AutomationProperties.SetName(GraphScroll, text["Graph"]);
        SetZoomLabel(ZoomInButton, text["ZoomIn"]);
        SetZoomLabel(ZoomOutButton, text["ZoomOut"]);
        if (StorageStatus.Tag is string error)
            StorageStatus.Message = text[error];
        RenderGraph();
    }

    private static void SetZoomLabel(Button button, string label)
    {
        AutomationProperties.SetName(button, label);
        ToolTipService.SetToolTip(button, label);
    }

    private void WindowSizeChanged(object sender, SizeChangedEventArgs args)
    {
        if (Header is null || MainContent is null)
            return;

        var gutter = Math.Clamp(args.NewSize.Width * 0.04, 16, 48);
        Header.Padding = new Thickness(gutter, 12, gutter, 12);
        MainContent.Padding = new Thickness(gutter);
    }

    private void ShowStorageError(string key)
    {
        StorageStatus.Tag = key;
        StorageStatus.Message = text[key];
        StorageStatus.IsOpen = true;
    }

    private void LayerChanged(object sender, SelectionChangedEventArgs args)
    {
        if (AddRelativeButton is null || AddSocialButtons is null)
            return;

        var social = ((RadioButtons)sender).SelectedIndex == 1;
        AddRelativeButton.Visibility = social ? Visibility.Collapsed : Visibility.Visible;
        AddSocialButtons.Visibility = social ? Visibility.Visible : Visibility.Collapsed;
        RenderGraph();
    }

    private void ViewportChanged(object sender, SizeChangedEventArgs args)
    {
        if (GraphViewport is null)
            return;

        GraphViewport.Clip = new RectangleGeometry { Rect = new Rect(0, 0, args.NewSize.Width, args.NewSize.Height) };
        RenderGraph();
    }

    private void ViewChanged(object sender, ScrollViewerViewChangedEventArgs args) => UpdateGraphViewport();

    private void UpdateGraphViewport()
    {
        if (GraphDots is null || ZoomInButton is null || ZoomOutButton is null)
            return;

        var zoom = GraphScroll.ZoomFactor;
        var spacing = GraphDotGap * zoom;
        ZoomInButton.IsEnabled = zoom < GraphScroll.MaxZoomFactor;
        ZoomOutButton.IsEnabled = zoom > GraphScroll.MinZoomFactor;
        GraphDots.Visibility = spacing >= 6 ? Visibility.Visible : Visibility.Collapsed;
        if (GraphDots.Visibility == Visibility.Collapsed)
            return;

        var viewport = new Size(GraphScroll.ActualWidth, GraphScroll.ActualHeight);
        if (dotSpacing != spacing || dotViewport != viewport)
        {
            var dots = new GeometryGroup();
            var radius = 0.6 * zoom;
            for (var y = spacing; y <= viewport.Height + 2 * spacing; y += spacing)
            {
                for (var x = spacing; x <= viewport.Width + 2 * spacing; x += spacing)
                    dots.Children.Add(new EllipseGeometry { Center = new Point(x, y), RadiusX = radius, RadiusY = radius });
            }
            GraphDots.Data = dots;
            dotSpacing = spacing;
            dotViewport = viewport;
        }

        var tileOffset = 0.6 * zoom - spacing / 2;
        DotsTranslation.X = DotOffset(graphOrigin.X * zoom - GraphScroll.HorizontalOffset + tileOffset, spacing);
        DotsTranslation.Y = DotOffset(graphOrigin.Y * zoom - GraphScroll.VerticalOffset + tileOffset, spacing);
    }

    private static double DotOffset(double position, double spacing) =>
        (position % spacing + spacing) % spacing - spacing;


    private void RenderGraph()
    {
        if (GraphCanvas is null || WindowRoot is null || GraphFrame is null || FitButton is null || GraphScroll.ActualWidth <= 0 || GraphScroll.ActualHeight <= 0)
            return;

        var graph = RelationshipGraphLayout.Create(book.People,
            Layers.SelectedIndex == 1 ? RelationshipLayer.Social : RelationshipLayer.Family);
        var left = graph.Nodes.Min(node => node.Center.X - SizeOf(node).Width / 2);
        var right = graph.Nodes.Max(node => node.Center.X + SizeOf(node).Width / 2);
        var top = graph.Nodes.Min(node => node.Center.Y - SizeOf(node).Height / 2);
        var bottom = graph.Nodes.Max(node => node.Center.Y + SizeOf(node).Height / 2);
        var viewportWidth = GraphScroll.ActualWidth;
        var viewportHeight = GraphScroll.ActualHeight;

        fitZoom = Math.Clamp(Math.Min(viewportWidth / (right - left), viewportHeight / (bottom - top)) / 1.1,
            GraphScroll.MinZoomFactor, GraphScroll.MaxZoomFactor);
        var paddingX = viewportWidth / Math.Min(fitZoom, 1);
        var paddingY = viewportHeight / Math.Min(fitZoom, 1);
        graphOrigin = new Point(paddingX - left, paddingY - top);
        GraphCanvas.Width = right - left + 2 * paddingX;
        GraphCanvas.Height = bottom - top + 2 * paddingY;
        GraphCanvas.Children.Clear();

        foreach (var edge in graph.Edges)
            AddEdge(edge);

        foreach (var node in graph.Nodes)
            AddCard(node);

        GraphCanvas.DispatcherQueue.TryEnqueue(() =>
        {
            GraphScroll.UpdateLayout();
            CenterView(Math.Min(fitZoom, 1));
            UpdateGraphViewport();
        });
    }

    private static Size SizeOf(GraphNode node) => node.Person switch
    {
        null => new Size(72, 43),
        { Category: RelationshipCategory.Relative, KinshipType: not null } => new Size(CardWidth, 84),
        { Category: RelationshipCategory.Relative, KinshipLabel: not null } => new Size(CardWidth, 84),
        { MeetingYear: not null } => new Size(CardWidth, 84),
        _ => new Size(CardWidth, 64),
    };

    private void AddEdge(GraphEdge edge)
    {
        var source = new Point(graphOrigin.X + edge.Source.Center.X, graphOrigin.Y + edge.Source.Center.Y);
        var target = new Point(graphOrigin.X + edge.Target.Center.X, graphOrigin.Y + edge.Target.Center.Y);
        var figure = new PathFigure { StartPoint = source };
        if (edge.Style != GraphEdgeStyle.Straight)
        {
            source.Y += SizeOf(edge.Source).Height / 2;
            target.Y -= SizeOf(edge.Target).Height / 2;
            figure.StartPoint = source;
            var middle = (source.Y + target.Y) / 2;
            var bend = Math.Min(5, Math.Min(Math.Abs(target.X - source.X) / 2, Math.Abs(target.Y - source.Y) / 2));
            if (bend > 0)
            {
                var horizontal = Math.Sign(target.X - source.X) * bend;
                var vertical = Math.Sign(target.Y - source.Y) * bend;
                figure.Segments.Add(new LineSegment { Point = new Point(source.X, middle - vertical) });
                figure.Segments.Add(new QuadraticBezierSegment
                {
                    Point1 = new Point(source.X, middle),
                    Point2 = new Point(source.X + horizontal, middle),
                });
                figure.Segments.Add(new LineSegment { Point = new Point(target.X - horizontal, middle) });
                figure.Segments.Add(new QuadraticBezierSegment
                {
                    Point1 = new Point(target.X, middle),
                    Point2 = new Point(target.X, middle + vertical),
                });
            }
        }
        figure.Segments.Add(new LineSegment { Point = target });
        var path = new Microsoft.UI.Xaml.Shapes.Path
        {
            Data = new PathGeometry { Figures = { figure } },
            Stroke = GraphEdgeColor.Stroke,
            StrokeThickness = 1,
            IsHitTestVisible = false,
        };
        if (edge.Style == GraphEdgeStyle.UnassignedBranch)
            path.StrokeDashArray = new DoubleCollection { 5, 4 };
        GraphCanvas.Children.Add(path);
    }

    private void AddCard(GraphNode node)
    {
        var size = SizeOf(node);
        var name = node.Person?.DisplayName ?? text["Me"];
        var nameLabel = CardLabel(name);
        nameLabel.FontSize = 16;
        nameLabel.FontWeight = Microsoft.UI.Text.FontWeights.Bold;

        FrameworkElement card;
        if (node.Person is { } person)
        {
            var detail = person.Category == RelationshipCategory.Relative
                ? RelationshipLabels.Kinship(text, person)
                : person.MeetingYear is { } year ? text.Format("Met", year) : null;
            var labels = new StackPanel
            {
                Margin = new Thickness(15, 0, 12, 0),
                VerticalAlignment = VerticalAlignment.Center,
                Spacing = 3.2,
                Children = { nameLabel, CardLabel(text[person.Category.ToString()]) },
            };
            if (!string.IsNullOrWhiteSpace(detail))
                labels.Children.Add(CardLabel(detail));
            var accent = new Border
            {
                Width = 4,
                HorizontalAlignment = HorizontalAlignment.Left,
                CornerRadius = new CornerRadius(8, 0, 0, 8),
                Background = person.Category switch
                {
                    RelationshipCategory.Relative => RelativeDot.Fill,
                    RelationshipCategory.Friend => FriendDot.Fill,
                    _ => AcquaintanceDot.Fill,
                },
                IsHitTestVisible = false,
            };
            var button = new Button
            {
                Style = Appearance.Resource<Style>("LinkyGraphButtonStyle"),
                Content = new Grid { Children = { accent, labels } },
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(8),
                ContextFlyout = CreateRelationshipMenu(person),
            };
            button.Click += async (_, _) => await EditRelationshipAsync(person.Category, person);
            card = button;
            AutomationProperties.SetName(card, $"{name}, {text[person.Category.ToString()]}{(detail is null ? "" : $", {detail}")}");
            ToolTipService.SetToolTip(card, name);
        }
        else
        {
            nameLabel.Foreground = GraphFrame.Background;
            nameLabel.HorizontalAlignment = HorizontalAlignment.Center;
            nameLabel.VerticalAlignment = VerticalAlignment.Center;
            card = new Border
            {
                Child = nameLabel,
                Background = Brand.Foreground,
                CornerRadius = new CornerRadius(8),
            };
            AutomationProperties.SetName(card, name);
        }

        card.Width = size.Width;
        card.Height = size.Height;
        Canvas.SetLeft(card, graphOrigin.X + node.Center.X - size.Width / 2);
        Canvas.SetTop(card, graphOrigin.Y + node.Center.Y - size.Height / 2);
        GraphCanvas.Children.Add(card);
    }

    private static TextBlock CardLabel(string text) => new()
    {
        Text = text,
        Style = Appearance.Resource<Style>("LinkyTextStyle"),
        TextTrimming = TextTrimming.CharacterEllipsis,
    };

    private MenuFlyout CreateRelationshipMenu(Relationship person)
    {
        var menu = new MenuFlyout { MenuFlyoutPresenterStyle = Appearance.Resource<Style>("LinkyGraphMenuStyle") };
        var edit = new MenuFlyoutItem { Text = text["Edit"] };
        var delete = new MenuFlyoutItem { Text = text["Delete"], Foreground = GraphDangerColor.Fill };
        delete.Resources["MenuFlyoutItemForegroundPointerOver"] = GraphDangerColor.Fill;
        delete.Resources["MenuFlyoutItemForegroundPressed"] = GraphDangerColor.Fill;
        edit.Click += async (_, _) => await EditRelationshipAsync(person.Category, person);
        delete.Click += async (_, _) => await DeleteRelationshipAsync(person);
        menu.Items.Add(edit);
        menu.Items.Add(delete);
        return menu;
    }

    private async void AddRelative(object sender, RoutedEventArgs args) =>
        await EditRelationshipAsync(RelationshipCategory.Relative);

    private async void AddFriend(object sender, RoutedEventArgs args) =>
        await EditRelationshipAsync(RelationshipCategory.Friend);

    private async void AddAcquaintance(object sender, RoutedEventArgs args) =>
        await EditRelationshipAsync(RelationshipCategory.Acquaintance);

    private async Task EditRelationshipAsync(RelationshipCategory category, Relationship? person = null)
    {
        if (dialogOpen)
            return;

        dialogOpen = true;
        try
        {
            var editor = new RelationshipEditorDialog(book, category, person, text)
            {
                XamlRoot = WindowRoot.XamlRoot,
                RequestedTheme = preferences.Theme.ToElementTheme(),
                Language = text.LanguageTag,
            };
            while (await editor.ShowPanelAsync() == ContentDialogResult.Secondary && person is not null)
            {
                if (await ConfirmDeleteAsync(person))
                    return;
                editor.RestoreDeleteFocus();
            }
            if (editor.SavedRelationship is { } saved)
            {
                StorageStatus.IsOpen = false;
                var layerIndex = saved.Category == RelationshipCategory.Relative ? 0 : 1;
                if (Layers.SelectedIndex == layerIndex)
                    RenderGraph();
                else
                    Layers.SelectedIndex = layerIndex;
            }
        }
        finally
        {
            dialogOpen = false;
        }
    }

    private async Task DeleteRelationshipAsync(Relationship person)
    {
        if (dialogOpen)
            return;

        dialogOpen = true;
        try
        {
            await ConfirmDeleteAsync(person);
        }
        finally
        {
            dialogOpen = false;
        }
    }

    private async Task<bool> ConfirmDeleteAsync(Relationship person)
    {
        var confirmation = new LinkyDialog
        {
            XamlRoot = WindowRoot.XamlRoot,
            RequestedTheme = preferences.Theme.ToElementTheme(),
            Language = text.LanguageTag,
            Title = text["ConfirmDelete"],
            Content = new TextBlock
            {
                Style = Appearance.Resource<Style>("LinkyDescriptionStyle"),
                Margin = new Thickness(20),
                Text = text.Format("DeleteDescription", person.DisplayName),
            },
            PrimaryButtonText = text["Delete"],
            PrimaryButtonStyle = Appearance.Resource<Style>("LinkyDangerButtonStyle"),
            CloseButtonText = text["Cancel"],
            DefaultButton = ContentDialogButton.Close,
        };
        try
        {
            if (await confirmation.ShowPanelAsync() != ContentDialogResult.Primary || !book.Remove(person.Id))
                return false;

            StorageStatus.IsOpen = false;
            RenderGraph();
            return true;
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            ShowStorageError("SaveError");
            return false;
        }
    }

    private void FitView(object sender, RoutedEventArgs args) => CenterView(fitZoom);
    private void ZoomIn(object sender, RoutedEventArgs args) => ZoomBy(Math.Sqrt(2));
    private void ZoomOut(object sender, RoutedEventArgs args) => ZoomBy(1 / Math.Sqrt(2));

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
