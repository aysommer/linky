using Linky.Core;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Windows.Storage;
using Windows.Storage.Pickers;
using WinRT.Interop;

namespace Linky.App;

internal sealed class SettingsDialog : ContentDialog
{
    private readonly Window owner;
    private readonly RelationshipBook book;
    private readonly Button import = new() { Content = "Import JSON" };
    private readonly Button export = new() { Content = "Export JSON" };
    private readonly InfoBar status = new() { IsClosable = false };
    private readonly TextBlock confirmationText = new() { TextWrapping = TextWrapping.Wrap };
    private readonly StackPanel confirmation = new() { Spacing = 8, Visibility = Visibility.Collapsed };
    private IReadOnlyList<Relationship>? pending;
    private bool busy;

    public bool GraphReplaced { get; private set; }

    public SettingsDialog(Window owner, RelationshipBook book)
    {
        this.owner = owner;
        this.book = book;
        Title = "Settings";
        CloseButtonText = "Done";
        DefaultButton = ContentDialogButton.Close;
        Closing += (_, args) => args.Cancel = busy;

        var replace = new Button { Content = "Replace graph" };
        var cancel = new Button { Content = "Cancel import" };
        var actions = new StackPanel
        {
            Orientation = Orientation.Horizontal,
            Spacing = 8,
            Children = { replace, cancel },
        };
        confirmation.Children.Add(confirmationText);
        confirmation.Children.Add(actions);
        import.Click += async (_, _) => await PrepareImportAsync();
        export.Click += async (_, _) => await ExportAsync();
        replace.Click += (_, _) => ReplaceGraph();
        cancel.Click += (_, _) => ClearImport();

        Content = new ScrollViewer
        {
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            Content = new StackPanel
            {
                Spacing = 12,
                Children =
                {
                    new TextBlock { Text = "Backup and restore", FontWeight = Microsoft.UI.Text.FontWeights.SemiBold },
                    new TextBlock
                    {
                        Text = "Download a backup or restore a Linky JSON file.",
                        TextWrapping = TextWrapping.Wrap,
                    },
                    new StackPanel { Orientation = Orientation.Horizontal, Spacing = 8, Children = { import, export } },
                    confirmation,
                    status,
                },
            },
        };
    }

    private async Task PrepareImportAsync()
    {
        ClearImport();
        SetBusy(true);
        status.IsOpen = false;
        try
        {
            var picker = new FileOpenPicker();
            picker.FileTypeFilter.Add(".json");
            InitializeWithWindow.Initialize(picker, WindowNative.GetWindowHandle(owner));
            var file = await picker.PickSingleFileAsync();
            if (file is null)
                return;

            var contents = await FileIO.ReadTextAsync(file);
            pending = RelationshipBackup.Parse(contents, DateTime.Today.Year);
            confirmationText.Text = $"{file.Name} contains {pending.Count} relationship(s). " +
                "Replacing the graph removes all current relationships.";
            confirmation.Visibility = Visibility.Visible;
        }
        catch (InvalidDataException exception)
        {
            ShowStatus(InfoBarSeverity.Error, exception.Message);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or System.Runtime.InteropServices.COMException)
        {
            ShowStatus(InfoBarSeverity.Error, "Could not read the backup. Choose the file again.");
        }
        finally
        {
            SetBusy(false);
        }
    }

    private async Task ExportAsync()
    {
        SetBusy(true);
        status.IsOpen = false;
        try
        {
            var picker = new FileSavePicker { SuggestedFileName = "linky-backup" };
            picker.FileTypeChoices.Add("JSON backup", [".json"]);
            InitializeWithWindow.Initialize(picker, WindowNative.GetWindowHandle(owner));
            var file = await picker.PickSaveFileAsync();
            if (file is null)
                return;

            await FileIO.WriteTextAsync(file, RelationshipBackup.Serialize(book.People));
            ShowStatus(InfoBarSeverity.Success, "Backup exported.");
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or System.Runtime.InteropServices.COMException)
        {
            ShowStatus(InfoBarSeverity.Error, "Could not export the backup. Choose another location and try again.");
        }
        finally
        {
            SetBusy(false);
        }
    }

    private void ReplaceGraph()
    {
        if (busy || pending is null)
            return;

        try
        {
            var count = pending.Count;
            book.Replace(pending);
            GraphReplaced = true;
            ClearImport();
            ShowStatus(InfoBarSeverity.Success, $"Restored relationships: {count}.");
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            ShowStatus(InfoBarSeverity.Error, exception.Message);
        }
    }

    private void ClearImport()
    {
        pending = null;
        confirmation.Visibility = Visibility.Collapsed;
    }

    private void SetBusy(bool busy)
    {
        import.IsEnabled = !busy;
        export.IsEnabled = !busy;
        this.busy = busy;
    }

    private void ShowStatus(InfoBarSeverity severity, string message)
    {
        status.Severity = severity;
        status.Message = message;
        status.IsOpen = true;
    }
}
