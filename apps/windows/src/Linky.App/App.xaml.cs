using Microsoft.UI.Xaml;

namespace Linky.App;

public partial class App : Application
{
    private Window? window;

    public App()
    {
        UnhandledException += (_, args) => File.WriteAllText(
            Path.Combine(Path.GetTempPath(), "linky-appearance-error.txt"), args.Exception.ToString());
        InitializeComponent();
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        window = new MainWindow();
        window.Activate();
    }
}
