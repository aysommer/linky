using Microsoft.UI.Xaml;

namespace Linky.App;

public partial class App : Application
{
    private Window? window;

    public App()
    {
        UnhandledException += (_, args) => Record(args.Exception);
        try { InitializeComponent(); }
        catch (Exception exception) { Record(exception); throw; }
    }

    private static void Record(Exception exception) =>
        System.IO.File.AppendAllText(System.IO.Path.Combine(System.IO.Path.GetTempPath(), "linky-graph-startup.txt"),
            exception.ToString() + Environment.NewLine);

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        try
        {
            window = new MainWindow();
            window.Activate();
        }
        catch (Exception exception) { Record(exception); throw; }
    }
}
