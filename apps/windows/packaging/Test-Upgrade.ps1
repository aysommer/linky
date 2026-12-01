param([Parameter(Mandatory)] [string] $PackageDirectory)

$ErrorActionPreference = 'Stop'

function Open-Linky($package) {
    Start-Process explorer.exe -ArgumentList "shell:AppsFolder\$($package.PackageFamilyName)!Linky"
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        Start-Sleep -Milliseconds 500
        $process = Get-Process -Name 'Linky.App' -ErrorAction SilentlyContinue |
            Where-Object MainWindowTitle -eq 'Linky' | Select-Object -First 1
        if ($process) { return $process }
    }
    throw 'The installed Linky window did not open.'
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
