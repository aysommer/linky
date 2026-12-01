using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Windows.Foundation;

namespace Linky.App;

internal sealed class SettingsRow : Panel
{
    private const double Gap = 12;
    private const double MinimumLabelWidth = 208;
    private readonly UIElement labels;
    private readonly UIElement action;
    private bool stacked;

    public SettingsRow(UIElement labels, UIElement action)
    {
        this.labels = labels;
        this.action = action;
        Children.Add(labels);
        Children.Add(action);
    }

    protected override Size MeasureOverride(Size availableSize)
    {
        action.Measure(availableSize);
        var remainingWidth = availableSize.Width - action.DesiredSize.Width - Gap;
        stacked = remainingWidth < MinimumLabelWidth;
        labels.Measure(new Size(stacked ? availableSize.Width : remainingWidth, availableSize.Height));
        var height = stacked
            ? labels.DesiredSize.Height + Gap + action.DesiredSize.Height
            : Math.Max(labels.DesiredSize.Height, action.DesiredSize.Height);
        var width = stacked
            ? Math.Max(labels.DesiredSize.Width, action.DesiredSize.Width)
            : labels.DesiredSize.Width + Gap + action.DesiredSize.Width;
        return new Size(width, height);
    }

    protected override Size ArrangeOverride(Size finalSize)
    {
        var actionSize = action.DesiredSize;
        if (stacked)
        {
            labels.Arrange(new Rect(0, 0, finalSize.Width, labels.DesiredSize.Height));
            action.Arrange(new Rect(0, labels.DesiredSize.Height + Gap, actionSize.Width, actionSize.Height));
        }
        else
        {
            labels.Arrange(new Rect(0, (finalSize.Height - labels.DesiredSize.Height) / 2,
                Math.Max(0, finalSize.Width - actionSize.Width - Gap), labels.DesiredSize.Height));
            action.Arrange(new Rect(Math.Max(0, finalSize.Width - actionSize.Width),
                (finalSize.Height - actionSize.Height) / 2, actionSize.Width, actionSize.Height));
        }
        return finalSize;
    }
}
