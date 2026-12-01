using System.Globalization;
using Xunit;

namespace Linky.Core.Tests;

public sealed class AppPreferencesTests : IDisposable
{
    private readonly string directory = Directory.CreateTempSubdirectory("linky-appearance-tests-").FullName;

    [Fact]
    public void UsesWindowsLanguageAndRetainsOverridesAfterReload()
    {
        var path = Path.Combine(directory, "preferences.json");
        var storage = new AppPreferencesStorage(path);
        Assert.Equal(new AppPreferences(AppLanguage.Russian, AppTheme.System),
            storage.Load(CultureInfo.GetCultureInfo("ru-RU")));
        Assert.Equal(new AppPreferences(AppLanguage.English, AppTheme.System),
            storage.Load(CultureInfo.GetCultureInfo("fr-FR")));

        var selected = new AppPreferences(AppLanguage.English, AppTheme.Dark);
        storage.Save(selected);
        Assert.Equal(selected, new AppPreferencesStorage(path).Load(CultureInfo.GetCultureInfo("ru-RU")));

        File.WriteAllText(path, "invalid");
        Assert.Equal(AppPreferences.Default(CultureInfo.GetCultureInfo("en-US")),
            storage.Load(CultureInfo.GetCultureInfo("en-US")));
    }

    [Fact]
    public void LocalizesKinshipAndFormatsMessagesWithoutChangingTheData()
    {
        var text = new AppText();
        Assert.Equal("Settings", text["Settings"]);
        text.Language = AppLanguage.Russian;
        Assert.Equal("ru-RU", text.LanguageTag);
        Assert.Equal("\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438", text["Settings"]);
        Assert.Contains("Alex", text.Format("DeleteDescription", "Alex"));
        foreach (var type in Enum.GetValues<KinshipType>())
        {
            var name = KinshipNames.Get(type);
            Assert.NotEqual(name, text[$"Kinship.{name}"]);
        }
    }

    public void Dispose() => Directory.Delete(directory, recursive: true);
}
