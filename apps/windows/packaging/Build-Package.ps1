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

if ($IncludeUpgradeBaseline -and $Version -le [version]'1.0.0.0') {
    throw 'The verification build must be newer than 1.0.0.0.'
}

$sdkRoot = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits/10/bin'
$sdk = Get-ChildItem $sdkRoot -Directory |
    Where-Object { (Test-Path (Join-Path $_.FullName 'x64/makeappx.exe')) -and
        (Test-Path (Join-Path $_.FullName 'x64/signtool.exe')) } |
    Sort-Object Name -Descending | Select-Object -First 1
if (-not $sdk) { throw 'Install the Windows SDK with MakeAppx and SignTool.' }
$makeAppx = Join-Path $sdk.FullName 'x64/makeappx.exe'
$signTool = Join-Path $sdk.FullName 'x64/signtool.exe'
$output = (New-Item $OutputDirectory -ItemType Directory -Force).FullName
$scratch = Join-Path ([System.IO.Path]::GetTempPath()) "linky-msix-$([Guid]::NewGuid().ToString('N'))"
$source = Join-Path $PSScriptRoot '../src'

function Sign-Package([string] $Path) {
    $signArgs = @('sign', '/fd', 'SHA256', '/sha1', $Certificate.Thumbprint)
    if ($TimestampUri) { $signArgs += @('/tr', $TimestampUri.AbsoluteUri, '/td', 'SHA256') }
    & $signTool @signArgs $Path
}

function Build-Architecture([string] $Platform, [version] $PackageVersion, [string] $Destination) {
    # Give each package its own manifest and build output.
    $build = New-Item (Join-Path $scratch "$Platform-$PackageVersion") -ItemType Directory
    foreach ($projectName in 'Linky.App', 'Linky.Core') {
        $stagedProject = New-Item (Join-Path $build.FullName "apps/windows/src/$projectName") -ItemType Directory -Force
        Get-ChildItem (Join-Path $source $projectName) -Exclude bin, obj |
            Copy-Item -Destination $stagedProject.FullName -Recurse
    }
    Copy-Item (Join-Path $PSScriptRoot '../../../LICENSE') -Destination $build.FullName

    $app = Join-Path $build.FullName 'apps/windows/src/Linky.App'
    $manifestPath = Join-Path $app 'Package.appxmanifest'
    [xml] $manifest = Get-Content $manifestPath -Raw
    $manifest.Package.Identity.Publisher = $Certificate.Subject
    $manifest.Package.Identity.Version = $PackageVersion.ToString()
    $manifest.Save($manifestPath)

    $buildOutput = Join-Path $build.FullName 'package'
    & dotnet build (Join-Path $app 'Linky.App.csproj') --configuration Release -p:Platform=$Platform `
        -p:SelfContained=true -p:EnableMsixTooling=true -p:GenerateAppxPackageOnBuild=true `
        -p:AppxPackageSigningEnabled=false -p:AppxBundle=Never -p:UapAppxPackageBuildMode=SideloadOnly `
        "-p:AppxPackageDir=$buildOutput/"
    $msix = @(Get-ChildItem $buildOutput -Recurse -Filter '*.msix' -File)
    if ($msix.Count -ne 1) { throw "Expected one $Platform MSIX package for version $PackageVersion." }
    Copy-Item $msix[0].FullName -Destination $Destination
    Sign-Package $Destination
}

try {
    $packages = New-Item (Join-Path $scratch 'packages') -ItemType Directory -Force
    foreach ($platform in 'x64', 'ARM64') {
        $packageName = "Linky-$($platform.ToLowerInvariant()).msix"
        $packagePath = Join-Path $packages.FullName $packageName
        Build-Architecture $platform $Version $packagePath
        Copy-Item $packagePath -Destination $output
    }
    if ($IncludeUpgradeBaseline) {
        Build-Architecture 'x64' ([version]'1.0.0.0') (Join-Path $output 'Linky-upgrade-baseline.msix')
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
