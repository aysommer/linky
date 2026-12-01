using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Windows.Foundation;

namespace Linky.App;

public sealed class GraphToolbar : Panel
{
    private const double Gap = 12;

    protected override Size MeasureOverride(Size availableSize)
    {
        var actions = Children[0];
        var layers = Children[1];
        actions.Measure(availableSize);
        layers.Measure(availableSize);

        var width = actions.DesiredSize.Width + Gap + layers.DesiredSize.Width;
        var height = width <= availableSize.Width
            ? Math.Max(actions.DesiredSize.Height, layers.DesiredSize.Height)
            : actions.DesiredSize.Height + Gap + layers.DesiredSize.Height;
        return new Size(Math.Min(width, availableSize.Width), height);
    }

    protected override Size ArrangeOverride(Size finalSize)
    {
        var actions = Children[0];
        var layers = Children[1];
        var actionSize = actions.DesiredSize;
        var layerSize = layers.DesiredSize;
        if (actionSize.Width + Gap + layerSize.Width <= finalSize.Width)
        {
            actions.Arrange(new Rect(0, (finalSize.Height - actionSize.Height) / 2, actionSize.Width, actionSize.Height));
            layers.Arrange(new Rect(finalSize.Width - layerSize.Width, (finalSize.Height - layerSize.Height) / 2,
                layerSize.Width, layerSize.Height));
        }
        else
        {
            actions.Arrange(new Rect(0, 0, actionSize.Width, actionSize.Height));
            layers.Arrange(new Rect(0, actionSize.Height + Gap, layerSize.Width, layerSize.Height));
        }

        return finalSize;
    }
}
