param([Parameter(Mandatory)] [string] $PackageDirectory)

$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PackageActivation
{
    [ComImport, Guid("2E941141-7F97-4756-BA1D-9DECDE894A3D")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IApplicationActivationManager
    {
        void ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string appUserModelId,
            [MarshalAs(UnmanagedType.LPWStr)] string arguments, uint options, out uint processId);
    }

    public static uint Activate(string id)
    {
        var type = Type.GetTypeFromCLSID(new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C"));
        var manager = (IApplicationActivationManager)Activator.CreateInstance(type);
        manager.ActivateApplication(id, "", 0, out uint processId);
        return processId;
    }
}
'@

function Open-Linky($package) {
    $start = Get-Date
    try {
        $appId = "$($package.PackageFamilyName)!Linky"
        Write-Output "Activating $appId at version $($package.Version)." | Out-Host
        $processId = [PackageActivation]::Activate($appId)
        $process = Get-Process -Id $processId -ErrorAction Stop
        for ($attempt = 0; $attempt -lt 60; $attempt++) {
            Start-Sleep -Milliseconds 500
            $process.Refresh()
            if ($process.HasExited) { throw "Linky exited with code $($process.ExitCode)." }
            if ($process.MainWindowTitle -eq 'Linky') { return $process }
        }
        throw 'The installed Linky window did not open.'
    }
    catch {
        $local = Join-Path $env:LOCALAPPDATA "Packages/$($package.PackageFamilyName)"
        Get-ChildItem $local -Recurse -Filter 'linky-package-startup.log' -ErrorAction SilentlyContinue |
            ForEach-Object { Get-Content $_.FullName | Out-Host }
        foreach ($log in 'Application', 'Microsoft-Windows-AppModel-Runtime/Admin') {
            Get-WinEvent -FilterHashtable @{ LogName = $log; StartTime = $start } -ErrorAction SilentlyContinue |
                Select-Object -First 12 -ExpandProperty Message | Out-Host
        }
        throw
    }
}

function Stop-Linky($process) {
    Stop-Process -Id $process.Id
    $process.WaitForExit()
}

if (Get-AppxPackage -Name 'aysommer.Linky') {
    throw 'Run this check on a clean Windows test machine.'
}

$package = $null
$ruleName = "Linky packaging test $([Guid]::NewGuid())"
$process = $null
try {
    Add-AppxPackage -Path (Join-Path $PackageDirectory 'Linky-upgrade-baseline.msix')
    $package = Get-AppxPackage -Name 'aysommer.Linky'
    $process = Open-Linky $package
    return
    Stop-Linky $process
    $process = $null

    $local = Join-Path $env:LOCALAPPDATA "Packages/$($package.PackageFamilyName)/LocalState"
    New-Item $local -ItemType Directory -Force | Out-Null
    $graph = Join-Path $local 'relationships.json'
    $preferences = Join-Path $local 'preferences.json'
    '{"version":3,"people":[{"id":"upgrade-check","displayName":"Alex","category":"relative","kinshipType":"Father"}]}' |
        Set-Content $graph -Encoding utf8
    '{"Language":1,"Theme":2}' | Set-Content $preferences -Encoding utf8
    $initialGraph = Get-FileHash $graph
    $initialPreferences = Get-FileHash $preferences

    Add-AppxPackage -Path (Join-Path $PackageDirectory 'Linky.msixbundle')
    $newPackage = Get-AppxPackage -Name 'aysommer.Linky'
    if ($newPackage.Version -le $package.Version -or $newPackage.PackageFamilyName -ne $package.PackageFamilyName) {
        throw 'The bundle did not update the existing package.'
    }
    $package = $newPackage

    New-NetFirewallRule -DisplayName $ruleName -Direction Outbound -Action Block -Program (Join-Path $package.InstallLocation 'Linky.App.exe') | Out-Null
    $process = Open-Linky $package
    if ((Get-FileHash $graph).Hash -ne $initialGraph.Hash -or
        (Get-FileHash $preferences).Hash -ne $initialPreferences.Hash) {
        throw 'The update did not preserve the local graph and preferences.'
    }
    Write-Output 'Installed and updated Linky. The window opened with outbound network blocked.'
}
finally {
    if ($process -and -not $process.HasExited) { Stop-Linky $process }
    Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    if ($package) { Remove-AppxPackage -Package $package.PackageFullName }
}
