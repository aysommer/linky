using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;

namespace Linky.App;

internal class LinkyDialog : ContentDialog
{
    private readonly double preferredWidth;
    private FrameworkElement? panel;
    private double panelWidth;

    public LinkyDialog(double preferredWidth = 448)
    {
        this.preferredWidth = preferredWidth;
        panelWidth = preferredWidth;
        Style = Appearance.Resource<Style>("LinkyDialogStyle");
    }

    protected override void OnApplyTemplate()
    {
        base.OnApplyTemplate();
        panel = GetTemplateChild("BackgroundElement") as FrameworkElement;
        if (panel is not null)
            panel.Width = panelWidth;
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

    private void UpdateWidth(XamlRoot root)
    {
        panelWidth = Math.Clamp(root.Size.Width - 32, 0, preferredWidth);
        if (panel is not null)
            panel.Width = panelWidth;
    }
}
