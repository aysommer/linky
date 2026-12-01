using System.Reflection;
using System.Runtime.InteropServices;
using Windows.ApplicationModel;
using Windows.System;

namespace Linky.App;

internal static class WindowsDistribution
{
    private static Package? CurrentPackage()
    {
        try { return Package.Current; }
        catch (Exception exception) when (exception is InvalidOperationException or COMException) { return null; }
    }

    private static AppInstallerInfo? Installer(Package? package)
    {
        try { return package?.GetAppInstallerInfo(); }
        catch (Exception exception) when (exception is InvalidOperationException or COMException) { return null; }
    }

    public static string DataDirectory =>
        CurrentPackage() is null
            ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Linky")
            : Windows.Storage.ApplicationData.Current.LocalFolder.Path;

    public static string Version
    {
        get
        {
            if (CurrentPackage()?.Id.Version is { } version)
                return $"{version.Major}.{version.Minor}.{version.Build}.{version.Revision}";
            return Assembly.GetExecutingAssembly().GetName().Version?.ToString() ?? "0.0.0.0";
        }
    }

    public static bool CanCheckUpdates => Installer(CurrentPackage())?.Uri is not null;

    public static async Task<string> CheckUpdateAsync()
    {
        var package = CurrentPackage();
        if (package is null || Installer(package)?.Uri is null)
            return "UpdateUnavailable";

        try
        {
            var result = await package.CheckUpdateAvailabilityAsync();
            return result.Availability switch
            {
                PackageUpdateAvailability.Available or PackageUpdateAvailability.Required => "UpdateAvailable",
                PackageUpdateAvailability.NoUpdates => "UpdateCurrent",
                _ => "UpdateError",
            };
        }
        catch (Exception exception) when (exception is InvalidOperationException or COMException)
        {
            return "UpdateError";
        }
    }

    public static async Task<bool> OpenUpdateAsync()
    {
        var uri = Installer(CurrentPackage())?.Uri;
        if (uri is null || uri.Scheme != Uri.UriSchemeHttps)
            return false;
        try { return await Launcher.LaunchUriAsync(uri); }
        catch (Exception exception) when (exception is InvalidOperationException or COMException) { return false; }
    }
}
