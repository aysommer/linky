using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;

namespace Linky.App;

public class LinkyDialog : ContentDialog
{
    public static readonly DependencyProperty PanelWidthProperty = DependencyProperty.Register(
        nameof(PanelWidth), typeof(double), typeof(LinkyDialog), new PropertyMetadata(448d));

    public double PanelWidth
    {
        get => (double)GetValue(PanelWidthProperty);
        set => SetValue(PanelWidthProperty, value);
    }

    private readonly double preferredWidth;

    public LinkyDialog() : this(448) { }

    protected LinkyDialog(double preferredWidth)
    {
        this.preferredWidth = preferredWidth;
        Style = Appearance.Resource<Style>("LinkyDialogStyle");
    }

    internal async Task<ContentDialogResult> ShowPanelAsync()
    {
        var root = XamlRoot;
        UpdateWidth(root);
        root.Changed += RootChanged;
        try
        {
            return await ShowAsync();
        }
        finally
        {
            root.Changed -= RootChanged;
        }
    }

    private void RootChanged(XamlRoot sender, XamlRootChangedEventArgs args) => UpdateWidth(sender);

    private void UpdateWidth(XamlRoot root) =>
        PanelWidth = Math.Clamp(root.Size.Width - 32, 0, preferredWidth);
}
