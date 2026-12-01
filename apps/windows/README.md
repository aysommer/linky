# Linky for Windows

The Windows app uses WinUI 3 and the Windows App SDK. It runs on Windows 11
and exchanges JSON backups with the web app.

## Install or update

When a signed Windows release is available, download and open
`Linky.appinstaller` from [Releases](https://github.com/aysommer/linky/releases).
App Installer selects the x64 or ARM64 package from the bundle. This route
registers the update source. If you have only the `.msixbundle`, you can open
it directly to install the app.

Open Settings → App updates to see the installed version and check the
registered update source. If a new version is available, Open update opens
the App Installer download. Close Linky if Windows prompts you to do so.

## Build from source

Install the .NET 10 SDK and Windows SDK 10.0.26100.0. For Visual Studio,
install the Windows application development tools, open `Linky.sln`, and
start `Linky.App` with the x64 configuration.

To build and open Linky on x64, run this command in PowerShell from
`apps/windows`.

```powershell
dotnet run --project src/Linky.App/Linky.App.csproj --configuration Debug -p:Platform=x64
```

For ARM64, change `-p:Platform=x64` to `-p:Platform=ARM64`. To compile
without opening the app, use `dotnet build`.

```powershell
dotnet build src/Linky.App/Linky.App.csproj --configuration Debug -p:Platform=x64
```

The core tests also run with the .NET SDK on Linux and macOS.

```sh
dotnet test tests/Linky.Core.Tests
```

## Edit and back up a graph

Choose the family or social layer, then add a person. Click a card to edit
it. Right-click it, or focus it and press Shift+F10, for Edit and Delete.
Drag the blank canvas to pan. Use the zoom buttons or Fit view to show the
whole graph.

Choose a theme and language under Settings → Appearance. Linky applies the
selection when you change it and saves it for the next launch.

Under Settings → Backup and restore, export a version 3 backup or import a
version 1 to 3 backup. Review the person count before choosing Replace graph.
Use this to transfer a graph from an unpackaged build to an installed build.

An unpackaged build saves `relationships.json` and `preferences.json` in
`%LOCALAPPDATA%\Linky`. An MSIX installation uses its package's `LocalState`
folder. Updating a package with the same identity keeps that folder.
Export a backup before uninstalling if you need to keep the graph.

## Prepare a release

The [Windows packages workflow](../../.github/workflows/windows-release.yml)
builds and signs individual x64 and ARM64 packages, a bundle, and the App
Installer manifest. A manual run builds test packages and uses a temporary
certificate. Use those packages on a test machine. They are signed by a
different publisher from a production release.

For a local test install, extract the workflow artifact. Import
`Linky-Test.cer` into the machine's Trusted People store, then install
`Linky.msixbundle`. Use an elevated PowerShell session for the certificate
step.

```powershell
Import-Certificate -FilePath .\Linky-Test.cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople
Add-AppxPackage -Path .\Linky.msixbundle
```

For a production release, configure `WINDOWS_SIGNING_PFX` with a
Base64-encoded code-signing PFX and `WINDOWS_SIGNING_PASSWORD` with its password.
Keep the same certificate subject for updates. Push an increasing tag in
the form `windows-v1.2.3`. The workflow uses version `1.2.3.0` for the
package and publishes the signed assets to GitHub Releases.

By default, the App Installer manifest points to the latest GitHub release
downloads. To use a separate HTTPS update host, set `WINDOWS_UPDATE_BASE_URI`
to its directory URL and publish `Linky.appinstaller` and
`Linky.msixbundle` there on each release. Keep the directory URL stable
between releases.
