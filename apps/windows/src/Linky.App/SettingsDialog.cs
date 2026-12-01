using Linky.Core;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Automation.Peers;
using Windows.Storage;
using Windows.Storage.Pickers;
using WinRT.Interop;

namespace Linky.App;

internal sealed class SettingsDialog : LinkyDialog
{
    private readonly Window owner;
    private readonly RelationshipBook book;
    private readonly AppText text;
    private readonly Action<AppPreferences> savePreferences;
    private AppPreferences preferences;
    private bool applying;
    private readonly ComboBox theme = new() { Width = 160 };
    private readonly ComboBox language = new() { Width = 160 };
    private readonly TextBlock appearanceHeading = Heading();
    private readonly TextBlock themeLabel = Text("LinkyFieldLabelStyle");
    private readonly TextBlock themeDescription = Text();
    private readonly TextBlock languageLabel = Text("LinkyFieldLabelStyle");
    private readonly TextBlock backupHeading = Heading();
    private readonly TextBlock exportHeading = Text("LinkySettingsHeadingStyle");
    private readonly TextBlock exportDescription = Text();
    private readonly TextBlock importHeading = Text("LinkySettingsHeadingStyle");
    private readonly TextBlock importDescription = Text();
    private readonly TextBlock updatesHeading = Heading();
    private readonly TextBlock installedVersion = Text();
    private readonly TextBlock updateStatus = Text();
    private readonly Button checkUpdates = new();
    private readonly Button openUpdate = new() { Visibility = Visibility.Collapsed };
    private readonly Button replace = new() { Style = Appearance.Resource<Style>("LinkyDangerButtonStyle") };
    private readonly Button cancel = new();
    private readonly Button import = new();
    private readonly Button export = new();
    private readonly TextBlock status = Text();
    private readonly TextBlock preferencesStatus = Text("LinkyFormErrorStyle");
    private readonly TextBlock confirmationText = Text("LinkyTextStyle");
    private readonly Border importDetails = new() { Style = Appearance.Resource<Style>("LinkySettingsImportStyle") };
    private readonly Border preferencesDetails = new() { Style = Appearance.Resource<Style>("LinkySettingsRowStyle") };
    private readonly StackPanel confirmation = new() { Spacing = 12, Visibility = Visibility.Collapsed };
    private IReadOnlyList<Relationship>? pending;
    private bool busy;
    private string? pendingName;
    private string? statusKey;
    private object[] statusValues = [];
    private string? updateKey;

    public bool GraphReplaced { get; private set; }

    public SettingsDialog(Window owner, RelationshipBook book, AppText text, AppPreferences preferences,
        Action<AppPreferences> savePreferences) : base(672)
    {
        CloseButtonStyle = Appearance.Resource<Style>("LinkyPrimaryButtonStyle");
        this.owner = owner;
        this.book = book;
        this.text = text;
        this.preferences = preferences;
        this.savePreferences = savePreferences;
        DefaultButton = ContentDialogButton.Close;
        Closing += (_, args) => args.Cancel = busy;
        AutomationProperties.SetAutomationId(theme, "ThemePreference");
        AutomationProperties.SetAutomationId(language, "LanguagePreference");

        confirmationText.TextWrapping = TextWrapping.Wrap;
        AutomationProperties.SetLiveSetting(confirmationText, AutomationLiveSetting.Polite);
        AutomationProperties.SetLiveSetting(status, AutomationLiveSetting.Polite);
        AutomationProperties.SetLiveSetting(preferencesStatus, AutomationLiveSetting.Assertive);
        AutomationProperties.SetLiveSetting(updateStatus, AutomationLiveSetting.Polite);
        confirmation.Children.Add(confirmationText);
        var confirmationActions = Labels(cancel, replace);
        confirmationActions.Orientation = Orientation.Horizontal;
        confirmationActions.HorizontalAlignment = HorizontalAlignment.Right;
        confirmationActions.Spacing = 8;
        confirmation.Children.Add(confirmationActions);
        importDetails.Child = Labels(confirmation, status);
        preferencesDetails.Child = preferencesStatus;
        import.Click += async (_, _) => await PrepareImportAsync();
        export.Click += async (_, _) => await ExportAsync();
        replace.Click += (_, _) => ReplaceGraph();
        cancel.Click += (_, _) =>
        {
            ClearImport();
            import.Focus(FocusState.Programmatic);
        };
        checkUpdates.Click += async (_, _) => await CheckUpdatesAsync();
        openUpdate.Click += async (_, _) => await OpenUpdateAsync();
        theme.SelectionChanged += (_, _) => ChangePreferences();
        language.SelectionChanged += (_, _) => ChangePreferences();

        var cards = new StackPanel
        {
            Padding = new Thickness(20),
            Spacing = 16,
            Children =
            {
                Section(appearanceHeading,
                    Row(Labels(themeLabel, themeDescription), theme),
                    Row(languageLabel, language), preferencesDetails),
                Section(updatesHeading,
                    Row(Labels(installedVersion, updateStatus), new Grid { Children = { checkUpdates, openUpdate } })),
                Section(backupHeading,
                    Row(Labels(exportHeading, exportDescription), export),
                    Row(Labels(importHeading, importDescription), import), importDetails),
            },
        };
        var body = new Border { Style = Appearance.Resource<Style>("LinkySettingsImportStyle"), Child = cards };
        body.Padding = new Thickness(0);
        body.CornerRadius = new CornerRadius(0);
        Content = body;
        checkUpdates.IsEnabled = WindowsDistribution.CanCheckUpdates;
        updateKey = checkUpdates.IsEnabled ? null : "UpdateUnavailable";
        ApplyAppearance();
    }

    private static TextBlock Text(string style = "LinkyDescriptionStyle") =>
        new() { Style = Appearance.Resource<Style>(style) };

    private static TextBlock Heading()
    {
        var heading = Text("LinkySettingsHeadingStyle");
        AutomationProperties.SetHeadingLevel(heading, AutomationHeadingLevel.Level2);
        return heading;
    }

    private static StackPanel Labels(params UIElement[] elements)
    {
        var panel = new StackPanel { Spacing = 4 };
        foreach (var element in elements)
            panel.Children.Add(element);
        return panel;
    }

    private static Border Row(UIElement labels, UIElement action) => new()
    {
        Style = Appearance.Resource<Style>("LinkySettingsRowStyle"),
        Child = new SettingsRow(labels, action),
    };

    private static Border Section(TextBlock heading, params Border[] rows)
    {
        var section = new StackPanel
        {
            Children = { new Border { Padding = new Thickness(16, 14, 16, 14), Child = heading } },
        };
        foreach (var row in rows)
            section.Children.Add(row);
        return new Border { Style = Appearance.Resource<Style>("LinkySettingsCardStyle"), Child = section };
    }

    private void ApplyAppearance()
    {
        applying = true;
        RequestedTheme = preferences.Theme.ToElementTheme();
        Language = text.LanguageTag;
        Title = text["Settings"];
        CloseButtonText = text["Done"];
        appearanceHeading.Text = text["Appearance"];
        themeLabel.Text = text["Theme"];
        themeDescription.Text = text["ThemeDescription"];
        AutomationProperties.SetLabeledBy(theme, themeLabel);
        AutomationProperties.SetHelpText(theme, themeDescription.Text);
        ResetOptions(theme, (int)preferences.Theme, "System", "Light", "Dark");
        languageLabel.Text = text["Language"];
        AutomationProperties.SetLabeledBy(language, languageLabel);
        ResetOptions(language, (int)preferences.Language, "English", "Russian");
        backupHeading.Text = text["Backup"];
        exportHeading.Text = text["ExportBackup"];
        exportDescription.Text = text["ExportDescription"];
        importHeading.Text = text["RestoreBackup"];
        importDescription.Text = text["RestoreDescription"];
        import.Content = text["ImportJson"];
        export.Content = text["ExportJson"];
        replace.Content = text["ReplaceGraph"];
        cancel.Content = text["Cancel"];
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
            preferencesStatus.Tag = null;
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            preferencesStatus.Tag = "PreferencesError";
        }
        ApplyAppearance();
    }

    private void UpdateMessages()
    {
        status.Text = statusKey is null ? "" : text.Format(statusKey, statusValues);
        status.Visibility = statusKey is null ? Visibility.Collapsed : Visibility.Visible;
        if (pendingName is not null && pending is not null)
            confirmationText.Text = text.Format("ConfirmImport", pendingName, pending.Count);
        confirmation.Visibility = pending is null ? Visibility.Collapsed : Visibility.Visible;
        importDetails.Visibility = pending is null && statusKey is null ? Visibility.Collapsed : Visibility.Visible;
        preferencesStatus.Text = preferencesStatus.Tag is string preferenceError ? text[preferenceError] : "";
        preferencesDetails.Visibility = preferencesStatus.Tag is null ? Visibility.Collapsed : Visibility.Visible;
        updateStatus.Text = updateKey is null ? "" : text[updateKey];
        updateStatus.Visibility = updateKey is null ? Visibility.Collapsed : Visibility.Visible;
    }

    private async Task CheckUpdatesAsync()
    {
        SetBusy(true);
        updateKey = "UpdateChecking";
        openUpdate.Visibility = Visibility.Collapsed;
        checkUpdates.Visibility = Visibility.Visible;
        UpdateMessages();
        try
        {
            updateKey = await WindowsDistribution.CheckUpdateAsync();
            var available = updateKey == "UpdateAvailable";
            openUpdate.Visibility = available ? Visibility.Visible : Visibility.Collapsed;
            checkUpdates.Visibility = available ? Visibility.Collapsed : Visibility.Visible;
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
        statusKey = null;
        UpdateMessages();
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
        }
        catch (InvalidDataException)
        {
            ShowStatus(true, "InvalidBackup");
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or System.Runtime.InteropServices.COMException)
        {
            ShowStatus(true, "ImportError");
        }
        finally
        {
            SetBusy(false);
        }
    }

    private async Task ExportAsync()
    {
        SetBusy(true);
        statusKey = null;
        UpdateMessages();
        try
        {
            var picker = new FileSavePicker { SuggestedFileName = "linky-backup" };
            picker.FileTypeChoices.Add("JSON backup", [".json"]);
            InitializeWithWindow.Initialize(picker, WindowNative.GetWindowHandle(owner));
            var file = await picker.PickSaveFileAsync();
            if (file is null)
                return;

            await FileIO.WriteTextAsync(file, RelationshipBackup.Serialize(book.People));
            ShowStatus(false, "Exported");
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or System.Runtime.InteropServices.COMException)
        {
            ShowStatus(true, "ExportError");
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
            ShowStatus(false, "Restored", count);
            import.Focus(FocusState.Programmatic);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            ShowStatus(true, "SaveError");
        }
    }

    private void ClearImport()
    {
        pending = null;
        pendingName = null;
        UpdateMessages();
    }

    private void SetBusy(bool busy)
    {
        import.IsEnabled = !busy;
        export.IsEnabled = !busy;
        checkUpdates.IsEnabled = !busy && WindowsDistribution.CanCheckUpdates;
        openUpdate.IsEnabled = !busy;
        this.busy = busy;
    }

    private void ShowStatus(bool isError, string key, params object[] values)
    {
        status.Style = Appearance.Resource<Style>(isError ? "LinkyFormErrorStyle" : "LinkyDescriptionStyle");
        AutomationProperties.SetLiveSetting(status, isError ? AutomationLiveSetting.Assertive : AutomationLiveSetting.Polite);
        statusKey = key;
        statusValues = values;
        UpdateMessages();
    }
}
