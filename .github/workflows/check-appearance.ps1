$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class LinkyInput
{
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);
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
    $add = Find-Element $id 'AddRelative'
    $app.Refresh()
    [LinkyInput]::SetWindowPos($app.MainWindowHandle, [IntPtr]::Zero, 0, 0, 512, 384, 6) | Out-Null
    [LinkyInput]::SetForegroundWindow($app.MainWindowHandle) | Out-Null
    $add.SetFocus()
    [System.Windows.Forms.SendKeys]::SendWait('{TAB}')
    Start-Sleep -Milliseconds 250
    $focused = [System.Windows.Automation.AutomationElement]::FocusedElement
    if ($focused.Current.Name -ne 'Settings') { throw "Tab focused '$($focused.Current.Name)' instead of Settings." }
    [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
    Write-Output 'Opened Settings by keyboard in a 512 by 384 window.'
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
    Invoke-Element (Find-Element $id 'AddRelative')
    Find-Element $id 'RelationshipName' | Out-Null
    Find-Element $id 'RelationshipKinship' | Out-Null
    Invoke-Element (Find-Element $name 'Cancel')

    $themeColors = Get-Content (Join-Path ([System.IO.Path]::GetTempPath()) 'linky-theme-values.txt')
    $themeColors | Out-Host
    if ($themeColors -notcontains 'Dark #FF0A0A0A #FFEDEDED #FF111111') { throw 'Dark control palette was not applied.' }
    if ($themeColors -notcontains 'Light #FFFAFAFA #FF171717 #FFFFFFFF') { throw 'Light control palette was not applied.' }
    Write-Output 'Verified keyboard access, live light and dark palettes, localization, and the relationship editor.' 
} finally {
    if (-not $app.HasExited) { Stop-Process -Id $app.Id }
}
