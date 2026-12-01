using System.Globalization;
using System.Text.Json;
using System.Xml.Linq;

namespace Linky.Core;

public enum AppLanguage { English, Russian }
public enum AppTheme { System, Light, Dark }

public sealed record AppPreferences(AppLanguage Language, AppTheme Theme)
{
    public static AppPreferences Default(CultureInfo culture) => new(
        culture.TwoLetterISOLanguageName == "ru" ? AppLanguage.Russian : AppLanguage.English, AppTheme.System);
}

public sealed class AppPreferencesStorage(string path)
{
    public AppPreferences Load(CultureInfo culture)
    {
        try
        {
            var value = JsonSerializer.Deserialize<AppPreferences>(File.ReadAllText(path));
            if (value is not null && Enum.IsDefined(value.Language) && Enum.IsDefined(value.Theme))
                return value;
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or JsonException)
        {
        }

        return AppPreferences.Default(culture);
    }

    public void Save(AppPreferences preferences) => AtomicTextFile.Write(path, JsonSerializer.Serialize(preferences));
}

public sealed class AppText
{
    private static readonly IReadOnlyDictionary<string, string> English = Read("en-US");
    private static readonly IReadOnlyDictionary<string, string> Russian = Read("ru-RU");

    public AppLanguage Language { get; set; }
    public string LanguageTag => Language == AppLanguage.Russian ? "ru-RU" : "en-US";

    public string this[string key] => Language == AppLanguage.Russian && Russian.TryGetValue(key, out var value)
        ? value : English[key];

    public string Format(string key, params object[] args) =>
        string.Format(CultureInfo.GetCultureInfo(LanguageTag), this[key], args);

    private static Dictionary<string, string> Read(string language)
    {
        using var resource = typeof(AppText).Assembly.GetManifestResourceStream($"Linky.Core.Strings.{language}")
            ?? throw new InvalidOperationException($"Missing language resource: {language}.");
        return XDocument.Load(resource).Root!.Elements("data").ToDictionary(
            entry => entry.Attribute("name")!.Value, entry => entry.Element("value")!.Value, StringComparer.Ordinal);
    }
}
