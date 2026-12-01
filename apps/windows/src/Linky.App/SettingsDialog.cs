using Linky.Core;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Automation;
using Windows.Storage;
using Windows.Storage.Pickers;
using WinRT.Interop;

namespace Linky.App;

internal sealed class SettingsDialog : ContentDialog
{
    private readonly Window owner;
    private readonly RelationshipBook book;
    private readonly AppText text;
    private readonly Action<AppPreferences> savePreferences;
    private AppPreferences preferences;
    private bool applying;
    private readonly ComboBox theme = new() { HorizontalAlignment = HorizontalAlignment.Stretch };
    private readonly ComboBox language = new() { HorizontalAlignment = HorizontalAlignment.Stretch };
    private readonly TextBlock appearanceHeading = Heading();
    private readonly TextBlock backupHeading = Heading();
    private readonly TextBlock backupDescription = new() { TextWrapping = TextWrapping.Wrap };
    private readonly TextBlock updatesHeading = Heading();
    private readonly TextBlock installedVersion = new();
    private readonly TextBlock updateStatus = new() { TextWrapping = TextWrapping.Wrap };
    private readonly Button checkUpdates = new();
    private readonly Button openUpdate = new() { Visibility = Visibility.Collapsed };
    private readonly Button replace = new();
    private readonly Button cancel = new();
    private readonly Button import = new();
    private readonly Button export = new();
    private readonly InfoBar status = new() { IsClosable = false };
    private readonly TextBlock confirmationText = new() { TextWrapping = TextWrapping.Wrap };
    private readonly StackPanel confirmation = new()
    {
        Spacing = Appearance.Resource<double>("LinkyInlineGap"),
        Visibility = Visibility.Collapsed,
    };
    private IReadOnlyList<Relationship>? pending;
    private bool busy;
    private string? pendingName;
    private string? statusKey;
    private object[] statusValues = [];
    private string? updateKey;

    public bool GraphReplaced { get; private set; }

    public SettingsDialog(Window owner, RelationshipBook book, AppText text, AppPreferences preferences,
        Action<AppPreferences> savePreferences)
    {
        Style = Appearance.Resource<Style>("LinkyDialogStyle");
        this.owner = owner;
        this.book = book;
        this.text = text;
        this.preferences = preferences;
        this.savePreferences = savePreferences;
        DefaultButton = ContentDialogButton.Close;
        Closing += (_, args) => args.Cancel = busy;
        AutomationProperties.SetAutomationId(theme, "ThemePreference");
        AutomationProperties.SetAutomationId(language, "LanguagePreference");

        confirmation.Children.Add(confirmationText);
        confirmation.Children.Add(Actions(replace, cancel));
        import.Click += async (_, _) => await PrepareImportAsync();
        export.Click += async (_, _) => await ExportAsync();
        replace.Click += (_, _) => ReplaceGraph();
        cancel.Click += (_, _) => ClearImport();
        checkUpdates.Click += async (_, _) => await CheckUpdatesAsync();
        openUpdate.Click += async (_, _) => await OpenUpdateAsync();
        theme.SelectionChanged += (_, _) => ChangePreferences();
        language.SelectionChanged += (_, _) => ChangePreferences();

        Content = new ScrollViewer
        {
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            Content = new StackPanel
            {
                Spacing = Appearance.Resource<double>("LinkySectionGap"),
                Children =
                {
                    Section(appearanceHeading, theme, language),
                    Section(backupHeading, backupDescription, Actions(import, export), confirmation, status),
                    Section(updatesHeading, installedVersion, updateStatus, Actions(checkUpdates, openUpdate)),
                },
            },
        };
        checkUpdates.IsEnabled = WindowsDistribution.CanCheckUpdates;
        updateKey = checkUpdates.IsEnabled ? null : "UpdateUnavailable";
        ApplyAppearance();
    }

    private static TextBlock Heading() => new()
    {
        Style = Appearance.Resource<Style>("LinkySectionTitleStyle"),
    };

    private static StackPanel Actions(params Button[] buttons)
    {
        var actions = new StackPanel
        {
            Orientation = Orientation.Horizontal,
            Spacing = Appearance.Resource<double>("LinkyInlineGap"),
        };
        foreach (var button in buttons)
            actions.Children.Add(button);
        return actions;
    }

    private static StackPanel Section(params UIElement[] elements)
    {
        var section = new StackPanel { Spacing = Appearance.Resource<double>("LinkyInlineGap") };
        foreach (var element in elements)
            section.Children.Add(element);
        return section;
    }

    private void ApplyAppearance()
    {
        applying = true;
        RequestedTheme = preferences.Theme.ToElementTheme();
        Language = text.LanguageTag;
        Title = text["Settings"];
        CloseButtonText = text["Done"];
        appearanceHeading.Text = text["Appearance"];
        theme.Header = text["Theme"];
        ResetOptions(theme, (int)preferences.Theme, "System", "Light", "Dark");
        language.Header = text["Language"];
        ResetOptions(language, (int)preferences.Language, "English", "Russian");
        backupHeading.Text = text["Backup"];
        backupDescription.Text = text["BackupDescription"];
        import.Content = text["ImportJson"];
        export.Content = text["ExportJson"];
        replace.Content = text["ReplaceGraph"];
        cancel.Content = text["CancelImport"];
        updatesHeading.Text = text["Updates"];
        installedVersion.Text = text.Format("InstalledVersion", WindowsDistribution.Version);
        checkUpdates.Content = text["CheckUpdates"];
        openUpdate.Content = text["InstallUpdate"];
        UpdateMessages();
        applying = false;
    }

    private void ResetOptions(ComboBox selector, int selected, params string[] keys)
    {
        for (var index = 0; index < keys.Length; index++)
        {
            if (index == selector.Items.Count)
                selector.Items.Add(new ComboBoxItem { Content = text[keys[index]] });
            else
                ((ComboBoxItem)selector.Items[index]).Content = text[keys[index]];
        }
        if (selector.SelectedIndex != selected)
            selector.SelectedIndex = selected;
    }

    private void ChangePreferences()
    {
        if (applying || theme.SelectedIndex < 0 || language.SelectedIndex < 0)
            return;

        var updated = new AppPreferences((AppLanguage)language.SelectedIndex, (AppTheme)theme.SelectedIndex);
        if (updated == preferences)
            return;

        try
        {
            savePreferences(updated);
            preferences = updated;
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            ShowStatus(InfoBarSeverity.Error, "PreferencesError");
        }
        ApplyAppearance();
    }

    private void UpdateMessages()
    {
        if (statusKey is not null)
            status.Message = text.Format(statusKey, statusValues);
        if (pendingName is not null && pending is not null)
            confirmationText.Text = text.Format("ConfirmImport", pendingName, pending.Count);
        updateStatus.Text = updateKey is null ? "" : text[updateKey];
        updateStatus.Visibility = updateKey is null ? Visibility.Collapsed : Visibility.Visible;
    }

    private async Task CheckUpdatesAsync()
    {
        SetBusy(true);
        updateKey = "UpdateChecking";
        openUpdate.Visibility = Visibility.Collapsed;
        UpdateMessages();
        try
        {
            updateKey = await WindowsDistribution.CheckUpdateAsync();
            openUpdate.Visibility = updateKey == "UpdateAvailable" ? Visibility.Visible : Visibility.Collapsed;
            UpdateMessages();
        }
        finally
        {
            SetBusy(false);
        }
    }

    private async Task OpenUpdateAsync()
    {
        SetBusy(true);
        try
        {
            if (!await WindowsDistribution.OpenUpdateAsync())
            {
                updateKey = "UpdateError";
                UpdateMessages();
            }
        }
        finally
        {
            SetBusy(false);
        }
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
            pendingName = file.Name;
            UpdateMessages();
            confirmation.Visibility = Visibility.Visible;
        }
        catch (InvalidDataException)
        {
            ShowStatus(InfoBarSeverity.Error, "InvalidBackup");
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or System.Runtime.InteropServices.COMException)
        {
            ShowStatus(InfoBarSeverity.Error, "ImportError");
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
            ShowStatus(InfoBarSeverity.Success, "Exported");
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or System.Runtime.InteropServices.COMException)
        {
            ShowStatus(InfoBarSeverity.Error, "ExportError");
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
            ShowStatus(InfoBarSeverity.Success, "Restored", count);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            ShowStatus(InfoBarSeverity.Error, "SaveError");
        }
    }

    private void ClearImport()
    {
        pending = null;
        pendingName = null;
        confirmation.Visibility = Visibility.Collapsed;
    }

    private void SetBusy(bool busy)
    {
        import.IsEnabled = !busy;
        export.IsEnabled = !busy;
        checkUpdates.IsEnabled = !busy && WindowsDistribution.CanCheckUpdates;
        openUpdate.IsEnabled = !busy;
        this.busy = busy;
    }

    private void ShowStatus(InfoBarSeverity severity, string key, params object[] values)
    {
        status.Severity = severity;
        statusKey = key;
        statusValues = values;
        UpdateMessages();
        status.IsOpen = true;
    }
}
