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
    private const double CardWidth = 176;
    private const double CardHeight = 84;
    private const double MeWidth = 80;
    private const double MeHeight = 44;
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
        ApplyAppearance();
        WindowRoot.ActualThemeChanged += (_, _) => RenderGraph();
        WindowRoot.Loaded += (_, _) => RecordTheme();
        WindowRoot.ActualThemeChanged += (_, _) =>
            DispatcherQueue.TryEnqueue(Microsoft.UI.Dispatching.DispatcherQueuePriority.Low, RecordTheme);
        if (loadError is not null)
        {
            ShowStorageError(loadError);
            AddRelativeButton.IsEnabled = false;
            AddSocialButtons.IsHitTestVisible = false;
            foreach (var child in AddSocialButtons.Children.OfType<Button>())
                child.IsEnabled = false;
        }
    }

    private void RecordTheme()
    {
        if (WindowRoot.Background is SolidColorBrush page &&
            AddRelativeButton.Background is SolidColorBrush primary &&
            SettingsButton.Background is SolidColorBrush button)
        {
            System.IO.File.AppendAllText(System.IO.Path.Combine(System.IO.Path.GetTempPath(), "linky-theme-values.txt"),
                $"{WindowRoot.ActualTheme} {page.Color} {primary.Color} {button.Color}{Environment.NewLine}");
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
            await settings.ShowAsync();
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
        AddRelativeButton.Content = text["AddRelative"];
        AddFriendButton.Content = text["AddFriend"];
        AddAcquaintanceButton.Content = text["AddAcquaintance"];
        FamilyLayerButton.Content = text["Relatives"];
        SocialLayerButton.Content = text["Social"];
        FitButton.Content = text["Fit"];
        AutomationProperties.SetName(Layers, text["Layer"]);
        AutomationProperties.SetName(GraphScroll, text["Graph"]);
        AutomationProperties.SetName(ZoomInButton, text["ZoomIn"]);
        AutomationProperties.SetName(ZoomOutButton, text["ZoomOut"]);
        if (StorageStatus.Tag is string error)
            StorageStatus.Message = text[error];
        RenderGraph();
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
    private void ViewportChanged(object sender, SizeChangedEventArgs args) => RenderGraph();

    private void RenderGraph()
    {
        if (GraphCanvas is null || WindowRoot is null || GraphFrame is null || GraphSecondaryText is null || GraphScroll.ActualWidth <= 0 || GraphScroll.ActualHeight <= 0)
            return;

        var graph = RelationshipGraphLayout.Create(book.People,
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
        var labels = new StackPanel
        {
            VerticalAlignment = VerticalAlignment.Center,
            HorizontalAlignment = node.Person is null ? HorizontalAlignment.Center : HorizontalAlignment.Stretch,
            Spacing = 2,
        };
        var name = node.Person?.DisplayName ?? text["Me"];
        labels.Children.Add(new TextBlock
        {
            Text = name,
            TextTrimming = TextTrimming.CharacterEllipsis,
            Style = Appearance.Resource<Style>("LinkyTextStyle"),
            FontWeight = Microsoft.UI.Text.FontWeights.SemiBold,
        });

        FrameworkElement card;
        if (node.Person is { } person)
        {
            var detail = person.Category == RelationshipCategory.Relative
                ? RelationshipLabels.Kinship(text, person)
                : person.MeetingYear is { } year ? text.Format("Met", year) : null;
            AddCardDetail(labels, text[person.Category.ToString()]);
            if (!string.IsNullOrWhiteSpace(detail))
                AddCardDetail(labels, detail);
            var button = new Button
            {
                Content = labels,
                HorizontalContentAlignment = HorizontalAlignment.Stretch,
                Background = WindowRoot.Background,
                BorderBrush = GraphFrame.BorderBrush,
                BorderThickness = GraphFrame.BorderThickness,
                CornerRadius = GraphFrame.CornerRadius,
                ContextFlyout = CreateRelationshipMenu(person),
            };
            button.Click += async (_, _) => await EditRelationshipAsync(person.Category, person);
            card = button;
            AutomationProperties.SetName(card, $"{name}, {text[person.Category.ToString()]}{(detail is null ? "" : $", {detail}")}");
            ToolTipService.SetToolTip(card, name);
        }
        else
        {
            card = new Border
            {
                Child = labels,
                Background = WindowRoot.Background,
                BorderBrush = GraphFrame.BorderBrush,
                BorderThickness = GraphFrame.BorderThickness,
                CornerRadius = GraphFrame.CornerRadius,
            };
            AutomationProperties.SetName(card, name);
        }

        card.Width = size.Width;
        card.Height = size.Height;
        Canvas.SetLeft(card, origin.X + node.Center.X - size.Width / 2);
        Canvas.SetTop(card, origin.Y + node.Center.Y - size.Height / 2);
        GraphCanvas.Children.Add(card);
    }

    private MenuFlyout CreateRelationshipMenu(Relationship person)
    {
        var menu = new MenuFlyout();
        var edit = new MenuFlyoutItem { Text = text["Edit"] };
        var delete = new MenuFlyoutItem { Text = text["Delete"] };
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
            await editor.ShowAsync();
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
            var confirmation = new ContentDialog
            {
                Style = Appearance.Resource<Style>("LinkyDialogStyle"),
                XamlRoot = WindowRoot.XamlRoot,
                RequestedTheme = preferences.Theme.ToElementTheme(),
                Language = text.LanguageTag,
                Title = text["ConfirmDelete"],
                Content = text.Format("DeleteDescription", person.DisplayName),
                PrimaryButtonText = text["Delete"],
                CloseButtonText = text["Cancel"],
                DefaultButton = ContentDialogButton.Close,
            };
            if (await confirmation.ShowAsync() == ContentDialogResult.Primary && book.Remove(person.Id))
            {
                StorageStatus.IsOpen = false;
                RenderGraph();
            }
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            ShowStorageError("SaveError");
        }
        finally
        {
            dialogOpen = false;
        }
    }

    private void AddCardDetail(StackPanel labels, string text) =>
        labels.Children.Add(new TextBlock
        {
            Text = text,
            Style = Appearance.Resource<Style>("LinkyCaptionStyle"),
            TextTrimming = TextTrimming.CharacterEllipsis,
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
