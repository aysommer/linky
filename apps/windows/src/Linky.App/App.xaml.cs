using Microsoft.UI.Xaml;
using Linky.Core;

namespace Linky.App;

public partial class App : Application
{
    private Window? window;

    public App()
    {
        UnhandledException += (_, args) => File.WriteAllText(
            Path.Combine(Path.GetTempPath(), "linky-winui-error.txt"), args.Exception.ToString());
        InitializeComponent();
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        window = new MainWindow(
        (Relationship[])[
            new("grandmother", "Alice", RelationshipCategory.Relative, KinshipType.Grandmother, LineageViaId: "mother"),
            new("mother", "Emma", RelationshipCategory.Relative, KinshipType.Mother),
            new("father", "James", RelationshipCategory.Relative, KinshipType.Father),
            new("grandfather", "Henry", RelationshipCategory.Relative, KinshipType.Grandfather),
            new("sister", "Sophie", RelationshipCategory.Relative, KinshipType.Sister),
            new("daughter", "Olivia", RelationshipCategory.Relative, KinshipType.Daughter),
            new("grandson", "Noah", RelationshipCategory.Relative, KinshipType.Grandson, LineageViaId: "daughter"),
            new("friend", "Sam", RelationshipCategory.Friend, MeetingYear: 2011),
            new("acquaintance", "Taylor", RelationshipCategory.Acquaintance),
        ]);
        window.Activate();
    }
}
