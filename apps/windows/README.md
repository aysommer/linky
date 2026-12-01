# Linky for Windows

The Windows app uses WinUI 3 and the Windows App SDK. The current build
provides an unpackaged app for creating, editing, and deleting relationships
in separate family and social graphs.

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

## Graph controls

Choose **Relatives** or **Friends and acquaintances** above the graph. Drag
the canvas with the left mouse button or use the middle button anywhere on
the canvas to pan. Touch users can drag and pinch. Use **+**, **−**, and
**Fit view** to zoom. The app starts with an empty graph in each layer,
represented by the **Me** node.

## Edit relationships

Use the add action for the current layer. Choose a kinship type for relatives
or enter an optional four-digit meeting year for friends and acquaintances.
For relatives in later generations, you can select an existing family branch.

Click a person to edit their details. Right-click a card to open **Edit** and
**Delete**. Deletion requires confirmation and leaves any dependent relatives
on the graph with their branch unassigned.

Changes are saved automatically in `%LOCALAPPDATA%\Linky\relationships.json`.
If the saved graph cannot be read, use **Settings** to restore a valid backup.

## Back up or restore

Open **Settings** and choose **Export JSON** to write a version 3 backup.
Choose **Import JSON** to open a version 1–3 backup from Linky for Windows or
the web app. Review the number of people, then choose **Replace graph** to
save the imported graph. Invalid files and canceled imports leave current
relationships intact.

The core tests also run on systems with the .NET SDK for Linux and macOS.

```sh
dotnet test tests/Linky.Core.Tests
```

`Linky.App` contains the Windows shell. `Linky.Core` owns relationship types,
parent uniqueness, meeting-year checks, and family branch rules. The web
application remains at the repository root.
