[CmdletBinding()]
param(
    [ValidateSet('Web', 'Windows')] [string] $Target,
    [ValidateSet('Dev', 'Production')] [string] $Mode,
    [ValidateSet('x64', 'ARM64')] [string] $Platform,
    [switch] $NoOpen
)

$ErrorActionPreference = 'Stop'
$interactive = -not $Target -or -not $Mode
$root = Split-Path -Parent $PSScriptRoot

function Select-BuildOption([string] $Prompt, [string[]] $Options) {
    if ([Console]::IsInputRedirected -or [Console]::IsOutputRedirected) {
        throw 'Pass -Target and -Mode to build without an interactive console.'
    }

    Write-Host $Prompt -ForegroundColor Cyan
    Write-Host '  Up/Down to choose, Enter to continue, Esc to exit.' -ForegroundColor DarkGray
    foreach ($option in $Options) { Write-Host '' }

    $firstLine = [Console]::CursorTop - $Options.Count
    $selected = 0
    do {
        for ($index = 0; $index -lt $Options.Count; $index++) {
            [Console]::SetCursorPosition(0, $firstLine + $index)
            if ($index -eq $selected) {
                Write-Host "  > $($Options[$index])" -ForegroundColor Green
            } else {
                Write-Host "    $($Options[$index])"
            }
        }
        $key = [Console]::ReadKey($true).Key
        switch ($key) {
            'UpArrow' { $selected = ($selected + $Options.Count - 1) % $Options.Count }
            'DownArrow' { $selected = ($selected + 1) % $Options.Count }
        }
    } until ($key -eq 'Enter' -or $key -eq 'Escape')

    if ($key -eq 'Enter') { return $selected }
    return -1
}

function Invoke-BuildTool([string] $Executable, [string[]] $Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$(Split-Path -Leaf $Executable) exited with code $LASTEXITCODE."
    }
}

Push-Location -LiteralPath $root
try {
    Write-Host ''
    Write-Host '  Linky' -ForegroundColor Cyan
    Write-Host ''

    if (-not $Target) {
        $selection = Select-BuildOption 'Choose an application' @('Web', 'Windows application')
        if ($selection -lt 0) { exit 0 }
        $Target = @('Web', 'Windows')[$selection]
    }

    if (-not $Mode) {
        $selection = Select-BuildOption 'Choose a build mode' @('Development', 'Production')
        if ($selection -lt 0) { exit 0 }
        $Mode = @('Dev', 'Production')[$selection]
    }

    Write-Host ''
    Write-Host "  $Target / $Mode" -ForegroundColor Cyan
    Write-Host ''

    if ($Target -eq 'Web') {
        $npm = Get-Command npm.cmd -CommandType Application -ErrorAction SilentlyContinue
        if (-not $npm) { throw 'Install Node.js 24 LTS and reopen your terminal.' }

        $installedLock = Join-Path $root 'node_modules/.package-lock.json'
        if (-not (Test-Path -LiteralPath $installedLock) -or
            (Get-Item -LiteralPath 'package-lock.json').LastWriteTimeUtc -gt (Get-Item -LiteralPath $installedLock).LastWriteTimeUtc) {
            Invoke-BuildTool $npm.Source @('ci')
        }

        if ($Mode -eq 'Production') {
            Invoke-BuildTool $npm.Source @('run', 'build')
            Write-Host "Built $(Join-Path $root 'dist')" -ForegroundColor Green
            if (-not $NoOpen) { Invoke-BuildTool $npm.Source @('run', 'preview', '--', '--open') }
        } else {
            $arguments = @('run', 'dev')
            if (-not $NoOpen) { $arguments += @('--', '--open') }
            Invoke-BuildTool $npm.Source $arguments
        }
    } else {
        $dotnet = Get-Command dotnet.exe -CommandType Application -ErrorAction SilentlyContinue
        if (-not $dotnet) { throw 'Install the .NET 10 SDK and reopen your terminal.' }

        if (-not $Platform) {
            $nativeArchitecture = $env:PROCESSOR_ARCHITEW6432
            if (-not $nativeArchitecture) { $nativeArchitecture = $env:PROCESSOR_ARCHITECTURE }
            $Platform = if ($nativeArchitecture -eq 'ARM64') { 'ARM64' } else { 'x64' }
        }

        $project = Join-Path $root 'apps/windows/src/Linky.App/Linky.App.csproj'
        $configuration = if ($Mode -eq 'Production') { 'Release' } else { 'Debug' }
        $properties = @("-p:Configuration=$configuration", "-p:Platform=$Platform")
        if ($Mode -eq 'Production') { $properties += '-p:SelfContained=true' }
        Invoke-BuildTool $dotnet.Source (@('build', $project) + $properties)

        $targetDirectory = Invoke-BuildTool $dotnet.Source (@('msbuild', $project, '-getProperty:TargetDir') + $properties)
        $executable = Join-Path ($targetDirectory | Select-Object -Last 1) 'Linky.App.exe'
        if (-not (Test-Path -LiteralPath $executable -PathType Leaf)) { throw "No executable was built at $executable." }

        Write-Host "Built $executable" -ForegroundColor Green
        if (-not $NoOpen) {
            Start-Process -FilePath $executable -WorkingDirectory (Split-Path -Parent $executable)
        }
        if ($interactive) { Read-Host 'Press Enter to close this build window' | Out-Null }
    }
}
catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
finally {
    Pop-Location
}
