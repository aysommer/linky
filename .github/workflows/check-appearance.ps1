$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class LinkyInput
{
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint x, uint y, uint data, UIntPtr extra);
}
'@
[LinkyInput]::SetProcessDPIAware() | Out-Null
$exe = Get-ChildItem apps/windows/src/Linky.App/bin -Recurse -Filter Linky.App.exe | Select-Object -First 1
$app = Start-Process -FilePath $exe.FullName -WorkingDirectory $exe.DirectoryName -PassThru

function Find-Element($property, [string]$value, [bool]$required = $true) {
    $conditions = [System.Windows.Automation.Condition[]]@(
        [System.Windows.Automation.PropertyCondition]::new(
            [System.Windows.Automation.AutomationElement]::ProcessIdProperty, $app.Id),
        [System.Windows.Automation.PropertyCondition]::new($property, $value)
    )
    $condition = [System.Windows.Automation.AndCondition]::new($conditions)
    for ($index = 0; $index -lt 40; $index++) {
        $app.Refresh()
        if ($app.HasExited) {
            $errorFile = Join-Path ([System.IO.Path]::GetTempPath()) "linky-appearance-error.txt"
            if (Test-Path $errorFile) { Get-Content $errorFile | Write-Host }
            throw "Linky exited with code $($app.ExitCode)."
        }
        $element = [System.Windows.Automation.AutomationElement]::RootElement.FindFirst(
            [System.Windows.Automation.TreeScope]::Descendants, $condition)
        if ($null -ne $element) { return $element }
        if (-not $required) { return $null }
        Start-Sleep -Milliseconds 250
    }
    throw "Element not found: $value."
}

function Invoke-Element($element) {
    $element.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
}

function Set-Field($element, [string]$value) {
    $element.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue($value)
}

$name = [System.Windows.Automation.AutomationElement]::NameProperty
$id = [System.Windows.Automation.AutomationElement]::AutomationIdProperty
function Select-Option($comboId, $optionName) {
    $combo = Find-Element $id $comboId
    $expand = $combo.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
    $expand.Expand()
    $option = Find-Element $name $optionName
    $option.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
    if ($expand.Current.ExpandCollapseState -eq 'Expanded') { $expand.Collapse() }
}

function Russian([string]$key) {
    [xml] $catalog = Get-Content 'apps/windows/src/Linky.Core/Resources/ru-RU/Resources.resw' -Raw
    return $catalog.root.data.Where({ $_.name -eq $key })[0].value
}

try {
    Write-Output "Running appearance action 46."
    Invoke-Element (Find-Element $name 'Settings')
    Write-Output "Running appearance action 38."
    Select-Option 'ThemePreference' 'Dark'
    Write-Output "Running appearance action 44."
    Select-Option 'LanguagePreference' 'Russian'
    Find-Element $name (Russian 'Appearance') | Out-Null
    Find-Element $name (Russian 'Backup') | Out-Null
    Find-Element $name (Russian 'Updates') | Out-Null
    Write-Output "Running appearance action 52."
    Invoke-Element (Find-Element $name (Russian 'Done'))
    Find-Element $name (Russian 'AddRelative') | Out-Null
    Find-Element $name (Russian 'Me') | Out-Null

    $path = Join-Path $env:LOCALAPPDATA 'Linky/preferences.json'
    $saved = Get-Content $path -Raw | ConvertFrom-Json
    if ($saved.Language -ne 1 -or $saved.Theme -ne 2) { throw 'Appearance choices were not saved.' }
    Stop-Process -Id $app.Id
    $app.WaitForExit()
    $app = Start-Process -FilePath $exe.FullName -WorkingDirectory $exe.DirectoryName -PassThru
    Find-Element $name (Russian 'AddRelative') | Out-Null
    Invoke-Element (Find-Element $name (Russian 'Settings'))
    Select-Option 'LanguagePreference' 'English'
    Select-Option 'ThemePreference' 'Light'
    Invoke-Element (Find-Element $name 'Done')
    Find-Element $name 'Add relative' | Out-Null
    Write-Output 'Verified live localization, theme selection, and preference persistence.'
} finally {
    if (-not $app.HasExited) { Stop-Process -Id $app.Id }
}
