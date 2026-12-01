using Microsoft.UI.Xaml;

namespace Linky.App;

public partial class App : Application
{
    private Window? window;

    [System.Runtime.CompilerServices.ModuleInitializer]
    internal static void RecordStartup()
    {
        WriteStartup("Managed entry loaded.");
        AppDomain.CurrentDomain.UnhandledException += (_, args) => WriteStartup(args.ExceptionObject.ToString()!);
    }

    private static void WriteStartup(string message)
    {
        try
        {
            var directory = Windows.Storage.ApplicationData.Current.LocalFolder.Path;
            File.AppendAllText(Path.Combine(directory, "linky-package-startup.log"), message + Environment.NewLine);
        }
        catch (Exception) { }
    }

    public App()
    {
        WriteStartup("App constructor.");
        UnhandledException += (_, args) => WriteStartup(args.Exception.ToString());
        InitializeComponent();
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        WriteStartup("OnLaunched.");
        window = new MainWindow();
        WriteStartup("MainWindow initialized.");
        window.Activate();
    }
}
