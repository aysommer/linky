param(
    [Parameter(Mandatory)] [version] $Version,
    [Parameter(Mandatory)] [System.Security.Cryptography.X509Certificates.X509Certificate2] $Certificate,
    [Parameter(Mandatory)] [uri] $UpdateBaseUri,
    [Parameter(Mandatory)] [string] $OutputDirectory,
    [uri] $TimestampUri,
    [switch] $IncludeUpgradeBaseline
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

if ($Version.Revision -lt 0 -or $Version.Major -lt 1 -or
    @($Version.Major, $Version.Minor, $Version.Build, $Version.Revision).Where({ $_ -gt 65535 }).Count) {
    throw 'Set an MSIX version with four components, a major version of at least 1, and components below 65536.'
}
if ($UpdateBaseUri.Scheme -ne 'https' -or $UpdateBaseUri.Query -or $UpdateBaseUri.Fragment) {
    throw 'The update base URI must be an HTTPS directory without a query string or fragment.'
}

$sdkRoot = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits/10/bin'
$sdk = Get-ChildItem $sdkRoot -Directory |
    Where-Object { (Test-Path (Join-Path $_.FullName 'x64/makeappx.exe')) -and (Test-Path (Join-Path $_.FullName 'x64/signtool.exe')) -and (Test-Path (Join-Path $_.FullName 'x64/makepri.exe')) } |
    Sort-Object Name -Descending | Select-Object -First 1
if (-not $sdk) { throw 'Install the Windows SDK with MakeAppx, MakePri, and SignTool.' }
$makeAppx = Join-Path $sdk.FullName 'x64/makeappx.exe'
$signTool = Join-Path $sdk.FullName 'x64/signtool.exe'
$makePri = Join-Path $sdk.FullName 'x64/makepri.exe'
$project = Join-Path $PSScriptRoot '../src/Linky.App/Linky.App.csproj'
$output = (New-Item $OutputDirectory -ItemType Directory -Force).FullName
$scratch = Join-Path ([System.IO.Path]::GetTempPath()) "linky-msix-$([Guid]::NewGuid().ToString('N'))"
$packages = New-Item (Join-Path $scratch 'packages') -ItemType Directory -Force

function Sign-Package([string] $Path) {
    $signArgs = @('sign', '/fd', 'SHA256', '/sha1', $Certificate.Thumbprint)
    if ($TimestampUri) { $signArgs += @('/tr', $TimestampUri.AbsoluteUri, '/td', 'SHA256') }
    & $signTool @signArgs $Path
}

function Copy-CompiledXaml([string] $Platform, [string] $Architecture, [string] $Payload) {
    $target = (& dotnet msbuild $project -p:Configuration=Release -p:Platform=$Platform -p:RuntimeIdentifier="win-$Architecture" -getProperty:TargetDir | Select-Object -Last 1).Trim()
    foreach ($file in Get-ChildItem -LiteralPath $target -Recurse -File |
        Where-Object Extension -eq '.xbf') {
        $relative = [IO.Path]::GetRelativePath($target, $file.FullName)
        $destination = Join-Path $Payload $relative
        if (-not (Test-Path $destination)) {
            New-Item (Split-Path $destination) -ItemType Directory -Force | Out-Null
            Copy-Item $file.FullName -Destination $destination
        }
    }

    if (-not (Get-ChildItem $Payload -Recurse -Filter 'MainWindow.xbf')) {
        throw 'The packaged app is missing its compiled MainWindow XAML.'
    }
}

function Add-RuntimeManifestExtensions([xml] $Manifest, [string] $Payload) {
    $assetsPath = Join-Path (Split-Path $project) 'obj/project.assets.json'
    $assets = Get-Content $assetsPath -Raw | ConvertFrom-Json -AsHashtable
    $extensions = $Manifest.CreateElement('Extensions', $Manifest.Package.NamespaceURI)
    foreach ($library in $assets.libraries.Values) {
        if ($library.type -ne 'package' -or $library.path -notlike 'microsoft.windowsappsdk.*/*') { continue }
        foreach ($folder in $assets.packageFolders.Keys) {
            $fragment = Join-Path $folder "$($library.path)/runtimes-framework/package.appxfragment"
            if (-not (Test-Path $fragment)) { continue }
            [xml] $sdkManifest = Get-Content $fragment -Raw
            foreach ($extension in $sdkManifest.Fragment.Extensions.Extension) {
                if ($extension.Category -ne 'windows.activatableClass.inProcessServer') { continue }
                if (Test-Path (Join-Path $Payload $extension.InProcessServer.Path)) {
                    $extensions.AppendChild($Manifest.ImportNode($extension, $true)) | Out-Null
                }
            }
            break
        }
    }

    if (-not ($extensions.InnerXml.Contains('ActivatableClassId="Microsoft.UI.Xaml.Application"'))) {
        throw 'The packaged WinUI runtime requires its Windows App SDK activation entries.'
    }
    $Manifest.Package.AppendChild($extensions) | Out-Null
}

function Pack-Architecture([string] $Payload, [string] $Architecture, [version] $PackageVersion, [string] $Destination) {
    [xml] $manifest = Get-Content (Join-Path $PSScriptRoot 'AppxManifest.xml') -Raw
    $manifest.Package.Identity.ProcessorArchitecture = $Architecture
    $manifest.Package.Identity.Version = $PackageVersion.ToString()
    $manifest.Package.Identity.Publisher = $Certificate.Subject
    Add-RuntimeManifestExtensions $manifest $Payload
    $manifestPath = Join-Path $Payload 'AppxManifest.xml'
    $manifest.Save($manifestPath)
    & $makeAppx pack /d $Payload /p $Destination /o
    Sign-Package $Destination
}

try {
    foreach ($architecture in 'x64', 'arm64') {
        $platform = if ($architecture -eq 'x64') { 'x64' } else { 'ARM64' }
        $payload = Join-Path $scratch $architecture
        & dotnet publish $project --configuration Release -p:Platform=$platform -r "win-$architecture" -p:WindowsAppSdkUndockedRegFreeWinRTInitialize=false --self-contained true -o $payload
        Copy-CompiledXaml $platform $architecture $payload
        Copy-Item (Join-Path $PSScriptRoot 'Assets') -Destination $payload -Recurse
        Copy-Item (Join-Path $PSScriptRoot '../../../LICENSE') -Destination $payload
        $resourceRoot = New-Item (Join-Path $scratch "resources-$architecture") -ItemType Directory
        Copy-Item (Join-Path $payload 'Assets') -Destination $resourceRoot.FullName -Recurse
        foreach ($file in Get-ChildItem -LiteralPath $payload -Recurse -Filter '*.xbf' -File) {
            $destination = Join-Path $resourceRoot.FullName ([IO.Path]::GetRelativePath($payload, $file.FullName))
            New-Item (Split-Path $destination) -ItemType Directory -Force | Out-Null
            Copy-Item $file.FullName -Destination $destination
        }
        $priConfig = Join-Path $scratch 'priconfig.xml'
        & $makePri createconfig /cf $priConfig /dq en-US /o
        & $makePri new /pr $resourceRoot.FullName /cf $priConfig /in 'aysommer.Linky' /of (Join-Path $payload 'resources.pri') /o
        $packageName = "Linky-$architecture.msix"
        $packagePath = Join-Path $packages.FullName $packageName
        Pack-Architecture $payload $architecture $Version $packagePath
        Copy-Item $packagePath -Destination $output
        if ($IncludeUpgradeBaseline -and $architecture -eq 'x64') {
            $baseline = [version]'1.0.0.0'
            if ($Version -le $baseline) { throw 'The verification build must be newer than 1.0.0.0.' }
            Pack-Architecture $payload $architecture $baseline (Join-Path $output 'Linky-upgrade-baseline.msix')
        }
    }

    $bundle = Join-Path $output 'Linky.msixbundle'
    & $makeAppx bundle /d $packages.FullName /p $bundle /bv $Version.ToString() /o
    Sign-Package $bundle

    $base = $UpdateBaseUri.AbsoluteUri.TrimEnd('/')
    $publisher = [System.Security.SecurityElement]::Escape($Certificate.Subject)
    $base = [System.Security.SecurityElement]::Escape($base)
    @"
<?xml version="1.0" encoding="utf-8"?>
<AppInstaller xmlns="http://schemas.microsoft.com/appx/appinstaller/2018"
              Version="$Version" Uri="$base/Linky.appinstaller">
  <MainBundle Name="aysommer.Linky" Publisher="$publisher"
              Version="$Version" Uri="$base/Linky.msixbundle" />
  <UpdateSettings>
    <OnLaunch HoursBetweenUpdateChecks="0" ShowPrompt="true" />
  </UpdateSettings>
</AppInstaller>
"@ | Set-Content (Join-Path $output 'Linky.appinstaller') -Encoding utf8
}
finally {
    Remove-Item $scratch -Recurse -Force
}
