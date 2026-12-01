using Linky.Core;
using Microsoft.UI.Xaml;

namespace Linky.App;

internal static class Appearance
{
    public static ElementTheme ToElementTheme(this AppTheme theme) => theme switch
    {
        AppTheme.Light => ElementTheme.Light,
        AppTheme.Dark => ElementTheme.Dark,
        _ => ElementTheme.Default,
    };
}
