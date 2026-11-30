# Linky for Windows

The Windows app uses WinUI 3 and the Windows App SDK. The first stage provides
an unpackaged shell and a platform-independent model for relationships and
family branches.

## Requirements

- Windows 11 for running the app.
- .NET 10 SDK.
- Windows SDK 10.0.26100.0 and the Windows application development tools
  available through Visual Studio.

Open `Linky.sln` in Visual Studio, select **x64**, and start `Linky.App`.
Alternatively, from this directory run:

```powershell
dotnet build src/Linky.App --configuration Debug -p:Platform=x64
.\src\Linky.App\bin\x64\Debug\net10.0-windows10.0.26100.0\win-x64\Linky.App.exe
```

The core tests also run on systems with the .NET SDK for Linux and macOS.

```sh
dotnet test tests/Linky.Core.Tests
```

`Linky.App` contains the Windows shell. `Linky.Core` owns relationship types,
parent uniqueness, meeting-year checks, and family branch rules. The web
application remains at the repository root.
