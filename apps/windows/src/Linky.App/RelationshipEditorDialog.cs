using System.Globalization;
using Linky.Core;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Automation.Peers;
using Microsoft.UI.Xaml.Controls;

namespace Linky.App;

internal sealed class RelationshipEditorDialog : LinkyDialog
{
    private readonly RelationshipBook book;
    private readonly AppText text;
    private readonly Relationship? original;
    private readonly string relationshipId;
    private readonly ComboBox category = new() { HorizontalAlignment = HorizontalAlignment.Stretch };
    private readonly ComboBox kinship = new() { HorizontalAlignment = HorizontalAlignment.Stretch };
    private readonly ComboBox branch = new() { HorizontalAlignment = HorizontalAlignment.Stretch };
    private readonly TextBox name = new();
    private readonly TextBox year = new() { MaxLength = 4 };
    private readonly TextBlock yearError = ErrorMessage();
    private readonly TextBlock error = ErrorMessage();
    private bool restoreDeleteFocus;

    private sealed record CategoryOption(RelationshipCategory Value, string Label);
    private sealed record KinshipOption(KinshipType? Value, string? LegacyLabel, string Label);
    private sealed record BranchOption(string? Id, string Label);

    public Relationship? SavedRelationship { get; private set; }

    public RelationshipEditorDialog(RelationshipBook book, RelationshipCategory initialCategory, Relationship? original, AppText text)
    {
        this.book = book;
        this.original = original;
        this.text = text;
        relationshipId = original?.Id ?? Guid.NewGuid().ToString();
        Title = original is null ? text[$"Add{initialCategory}"] : text["EditRelationship"];
        PrimaryButtonText = text["Save"];
        CloseButtonText = text["Cancel"];
        SecondaryButtonText = original is null ? "" : text["Delete"];
        DefaultButton = ContentDialogButton.Primary;

        name.Text = original?.DisplayName ?? "";
        AutomationProperties.SetAutomationId(name, "RelationshipName");
        AutomationProperties.SetAutomationId(kinship, "RelationshipKinship");
        AutomationProperties.SetAutomationId(year, "RelationshipMeetingYear");
        year.Text = original?.MeetingYear?.ToString(CultureInfo.InvariantCulture) ?? "";
        year.InputScope = new Microsoft.UI.Xaml.Input.InputScope
        {
            Names = { new Microsoft.UI.Xaml.Input.InputScopeName(Microsoft.UI.Xaml.Input.InputScopeNameValue.Number) },
        };

        var categories = Enum.GetValues<RelationshipCategory>()
            .Select(value => new CategoryOption(value, text[value.ToString()])).ToArray();
        foreach (var option in categories)
            category.Items.Add(new ComboBoxItem { Content = option.Label, Tag = option });
        category.SelectedIndex = Array.FindIndex(categories, option => option.Value == initialCategory);

        var kinshipOptions = Enum.GetValues<KinshipType>()
            .Select(value => new KinshipOption(value, null, RelationshipLabels.Kinship(text, value))).ToList();
        if (original is { KinshipType: null, KinshipLabel: { } legacyLabel })
            kinshipOptions.Insert(0, new KinshipOption(null, legacyLabel, text.Format("SavedLabel", legacyLabel)));
        kinship.PlaceholderText = text["ChooseKinship"];
        foreach (var option in kinshipOptions)
        {
            var occupied = option.Value is { } type && RelationshipRules.IsParentTypeOccupied(book.People, type, original?.Id);
            kinship.Items.Add(new ComboBoxItem { Content = option.Label, Tag = option, IsEnabled = !occupied });
        }
        if (original is { KinshipType: not null } or { KinshipLabel: not null })
            kinship.SelectedIndex = kinshipOptions.FindIndex(option => option.Value == original.KinshipType);

        var categoryField = Field(text["Category"], category);
        var kinshipField = Field(text["Kinship"], kinship);
        var branchField = Field(text["FamilyBranch"], branch);
        var yearField = Field(text["MeetingYear"], year, yearError);
        categoryField.Visibility = original is null ? Visibility.Collapsed : Visibility.Visible;
        Content = new StackPanel
        {
            Padding = new Thickness(20),
            Spacing = 16,
            Children = { Field(text["DisplayName"], name), categoryField, kinshipField, branchField, yearField, error },
        };

        void RefreshFields(string? initialBranch = null)
        {
            UpdateBranches(initialBranch);
            var relative = SelectedCategory == RelationshipCategory.Relative;
            kinshipField.Visibility = relative ? Visibility.Visible : Visibility.Collapsed;
            yearField.Visibility = relative ? Visibility.Collapsed : Visibility.Visible;
            branchField.Visibility = relative && Math.Abs(RelationshipRules.FamilyGeneration(Draft())) > 1
                ? Visibility.Visible : Visibility.Collapsed;
            UpdateValidation();
        }

        RefreshFields(original?.LineageViaId);
        category.SelectionChanged += (_, _) => RefreshFields();
        kinship.SelectionChanged += (_, _) => RefreshFields();
        name.TextChanged += (_, _) => UpdateValidation();
        year.TextChanged += (_, _) => UpdateValidation();
        Opened += (_, _) =>
        {
            if (restoreDeleteFocus && GetTemplateChild("SecondaryButton") is Button delete)
                delete.Focus(FocusState.Programmatic);
            else
                name.Focus(FocusState.Programmatic);
            restoreDeleteFocus = false;
        };
        PrimaryButtonClick += Save;
    }

    public void RestoreDeleteFocus() => restoreDeleteFocus = true;

    private static StackPanel Field(string label, Control input, TextBlock? validation = null)
    {
        var heading = new TextBlock { Text = label, Style = Appearance.Resource<Style>("LinkyFieldLabelStyle") };
        AutomationProperties.SetLabeledBy(input, heading);
        var field = new StackPanel { Spacing = 6, Children = { heading, input } };
        if (validation is not null)
            field.Children.Add(validation);
        return field;
    }

    private static TextBlock ErrorMessage()
    {
        var message = new TextBlock
        {
            Style = Appearance.Resource<Style>("LinkyFormErrorStyle"),
            Visibility = Visibility.Collapsed,
        };
        AutomationProperties.SetLiveSetting(message, AutomationLiveSetting.Assertive);
        return message;
    }

    private bool TryReadYear(out int? meetingYear)
    {
        meetingYear = null;
        if (SelectedCategory == RelationshipCategory.Relative || year.Text.Length == 0)
            return true;
        if (year.Text.Length != 4 ||
            !int.TryParse(year.Text, NumberStyles.None, CultureInfo.InvariantCulture, out var value) ||
            !RelationshipRules.IsMeetingYear(value, DateTime.Today.Year))
            return false;
        meetingYear = value;
        return true;
    }

    private void UpdateValidation()
    {
        var yearValid = TryReadYear(out _);
        yearError.Text = yearValid ? "" : text["InvalidYear"];
        yearError.Visibility = yearValid ? Visibility.Collapsed : Visibility.Visible;
        AutomationProperties.SetHelpText(year, yearError.Text);
        IsPrimaryButtonEnabled = !string.IsNullOrWhiteSpace(name.Text) && yearValid &&
            (SelectedCategory != RelationshipCategory.Relative || kinship.SelectedItem is ComboBoxItem { IsEnabled: true });
        error.Visibility = Visibility.Collapsed;
    }

    private RelationshipCategory SelectedCategory =>
        SelectedOption<CategoryOption>(category)!.Value;

    private static T? SelectedOption<T>(ComboBox box) where T : class =>
        (box.SelectedItem as ComboBoxItem)?.Tag as T;

    private Relationship Draft(int? meetingYear = null, string? lineageViaId = null)
    {
        var selected = SelectedOption<KinshipOption>(kinship);
        return SelectedCategory == RelationshipCategory.Relative
            ? new Relationship(relationshipId, name.Text.Trim(), SelectedCategory,
                selected?.Value, selected?.LegacyLabel, lineageViaId)
            : new Relationship(relationshipId, name.Text.Trim(), SelectedCategory, MeetingYear: meetingYear);
    }

    private void UpdateBranches(string? initialBranch)
    {
        var draft = Draft();
        var preferredBranch = initialBranch ?? SelectedOption<BranchOption>(branch)?.Id;
        var options = book.People.Where(person => RelationshipRules.CanLinkFamilyBranch(draft, person))
            .Select(person => new BranchOption(person.Id, $"{person.DisplayName} — {RelationshipLabels.Kinship(text, person)}"))
            .Prepend(new BranchOption(null, text["Unassigned"]))
            .ToArray();
        branch.Items.Clear();
        foreach (var option in options)
            branch.Items.Add(new ComboBoxItem { Content = option.Label, Tag = option });
        var index = Array.FindIndex(options, option => option.Id == preferredBranch);
        branch.SelectedIndex = Math.Max(index, 0);
    }

    private void Save(ContentDialog sender, ContentDialogButtonClickEventArgs args)
    {
        if (!IsPrimaryButtonEnabled || !TryReadYear(out var meetingYear))
        {
            args.Cancel = true;
            return;
        }

        var proposed = Draft(meetingYear, SelectedOption<BranchOption>(branch)?.Id);
        IReadOnlyList<RelationshipError> errors;
        try
        {
            errors = book.Save(proposed, DateTime.Today.Year, original is not null);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            Reject(text["SaveError"], args);
            return;
        }

        if (errors.Count != 0)
        {
            Reject(errors[0] switch
            {
                RelationshipError.MissingDisplayName => text["MissingName"],
                RelationshipError.DuplicateParent => text["DuplicateParent"],
                RelationshipError.InvalidFamilyBranch => text["InvalidBranch"],
                RelationshipError.InvalidMeetingYear => text["InvalidYear"],
                RelationshipError.RelationshipNotFound => text["NotFound"],
                _ => text["InvalidDetails"],
            }, args);
            return;
        }

        SavedRelationship = proposed;
    }

    private void Reject(string text, ContentDialogButtonClickEventArgs args)
    {
        args.Cancel = true;
        error.Text = text;
        error.Visibility = Visibility.Visible;
    }
}
