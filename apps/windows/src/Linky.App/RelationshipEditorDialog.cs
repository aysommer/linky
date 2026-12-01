using System.Globalization;
using Linky.Core;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;

namespace Linky.App;

internal sealed class RelationshipEditorDialog : ContentDialog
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
    private readonly InfoBar error = new() { Severity = InfoBarSeverity.Error, IsClosable = false };

    private sealed record CategoryOption(RelationshipCategory Value, string Label);
    private sealed record KinshipOption(KinshipType? Value, string? LegacyLabel, string Label);
    private sealed record BranchOption(string? Id, string Label);

    public Relationship? SavedRelationship { get; private set; }

    public RelationshipEditorDialog(RelationshipBook book, RelationshipCategory initialCategory, Relationship? original, AppText text)
    {
        Style = Appearance.Resource<Style>("LinkyDialogStyle");
        this.book = book;
        this.original = original;
        this.text = text;
        category.Header = text["Category"];
        kinship.Header = text["Kinship"];
        branch.Header = text["FamilyBranch"];
        name.Header = text["DisplayName"];
        year.Header = text["MeetingYear"];
        relationshipId = original?.Id ?? Guid.NewGuid().ToString();
        Title = original is null ? text[$"Add{initialCategory}"] : text["EditRelationship"];
        PrimaryButtonText = text["Save"];
        CloseButtonText = text["Cancel"];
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
        category.Visibility = original is null ? Visibility.Collapsed : Visibility.Visible;

        var kinshipOptions = Enum.GetValues<KinshipType>()
            .Select(value => new KinshipOption(value, null, RelationshipLabels.Kinship(text, value))).ToList();
        if (original is { KinshipType: null, KinshipLabel: { } legacyLabel })
            kinshipOptions.Insert(0, new KinshipOption(null, legacyLabel, text.Format("SavedLabel", legacyLabel)));
        foreach (var option in kinshipOptions)
            kinship.Items.Add(new ComboBoxItem { Content = option.Label, Tag = option });
        if (original is { KinshipType: not null } or { KinshipLabel: not null })
            kinship.SelectedIndex = kinshipOptions.FindIndex(option => option.Value == original.KinshipType);

        Content = new ScrollViewer
        {
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            Content = new StackPanel
            {
                Spacing = Appearance.Resource<double>("LinkyFieldGap"),
                Children = { name, category, kinship, branch, year, error },
            },
        };

        UpdateFields(original?.LineageViaId);
        category.SelectionChanged += (_, _) => UpdateFields();
        kinship.SelectionChanged += (_, _) => UpdateFields();
        Opened += (_, _) => name.Focus(FocusState.Programmatic);
        PrimaryButtonClick += Save;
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

    private void UpdateFields(string? initialBranch = null)
    {
        var draft = Draft();
        var isRelative = draft.Category == RelationshipCategory.Relative;
        kinship.Visibility = isRelative ? Visibility.Visible : Visibility.Collapsed;
        year.Visibility = isRelative ? Visibility.Collapsed : Visibility.Visible;

        var preferredBranch = initialBranch ?? SelectedOption<BranchOption>(branch)?.Id;
        var options = book.People.Where(person => RelationshipRules.CanLinkFamilyBranch(draft, person))
            .Select(person => new BranchOption(person.Id, $"{person.DisplayName} ({RelationshipLabels.Kinship(text, person)})"))
            .Prepend(new BranchOption(null, text["Unassigned"]))
            .ToArray();
        branch.Visibility = isRelative && Math.Abs(RelationshipRules.FamilyGeneration(draft)) > 1
            ? Visibility.Visible : Visibility.Collapsed;
        branch.Items.Clear();
        foreach (var option in options)
            branch.Items.Add(new ComboBoxItem { Content = option.Label, Tag = option });
        var index = Array.FindIndex(options, option => option.Id == preferredBranch);
        branch.SelectedIndex = Math.Max(index, 0);
    }

    private void Save(ContentDialog sender, ContentDialogButtonClickEventArgs args)
    {
        int? meetingYear = null;
        if (SelectedCategory == RelationshipCategory.Relative)
        {
            if (kinship.SelectedItem is null)
            {
                Reject(text["ChooseKinship"], args);
                return;
            }
        }
        else
        {
            var input = year.Text.Trim();
            if (input.Length != 0)
            {
                if (input.Length != 4 || !int.TryParse(input, NumberStyles.None, CultureInfo.InvariantCulture, out var value))
                {
                    Reject(text["InvalidYear"], args);
                    return;
                }
                meetingYear = value;
            }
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
        error.Message = text;
        error.IsOpen = true;
    }
}
