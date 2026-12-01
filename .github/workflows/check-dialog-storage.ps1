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
        if ($app.HasExited) { throw "Linky exited with code $($app.ExitCode)." }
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
try {
    Invoke-Element (Find-Element $id 'AddRelative')
    Set-Field (Find-Element $id 'RelationshipName') 'Alex'
    $kinship = Find-Element $id 'RelationshipKinship'
    $kinship.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand()
    $father = Find-Element $name 'Father'
    $father.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
    if ($kinship.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Current.ExpandCollapseState -eq 'Expanded') {
        $kinship.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Collapse()
    }
    Invoke-Element (Find-Element $name 'Save')
    Find-Element $name 'Alex, Relative, Father' | Out-Null
    Write-Output 'Created a relative through the WinUI dialog.'

    $exportPath = Join-Path $env:RUNNER_TEMP 'linky-export.json'
    Invoke-Element (Find-Element $name 'Settings')
    Invoke-Element (Find-Element $name 'Export JSON')
    Start-Sleep -Seconds 2
    [System.Windows.Forms.SendKeys]::SendWait('%n')
    [System.Windows.Forms.SendKeys]::SendWait('^a')
    [System.Windows.Forms.SendKeys]::SendWait($exportPath)
    [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
    for ($index = 0; $index -lt 40 -and -not (Test-Path $exportPath); $index++) {
        Start-Sleep -Milliseconds 250
    }
    $exported = Get-Content $exportPath -Raw | ConvertFrom-Json
    if ($exported.version -ne 3 -or $exported.people[0].displayName -ne 'Alex') {
        throw 'The exported backup did not contain the saved relative.'
    }
    Write-Output 'Exported a version 3 backup through the Windows file picker.'

    Stop-Process -Id $app.Id
    $app.WaitForExit()
    $app = Start-Process -FilePath $exe.FullName -WorkingDirectory $exe.DirectoryName -PassThru
    Find-Element $name 'Alex, Relative, Father' | Out-Null
    Write-Output 'The relationship was restored after relaunch.'

    $importPath = (Resolve-Path shared/contracts/backup/fixtures/v3.json).Path
    Invoke-Element (Find-Element $name 'Settings')
    Invoke-Element (Find-Element $name 'Import JSON')
    Start-Sleep -Seconds 2
    [System.Windows.Forms.SendKeys]::SendWait('%n')
    [System.Windows.Forms.SendKeys]::SendWait('^a')
    [System.Windows.Forms.SendKeys]::SendWait($importPath)
    [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
    Invoke-Element (Find-Element $name 'Replace graph')
    Invoke-Element (Find-Element $name 'Done')
    Find-Element $name 'Jordan, Relative, Great-grandmother' | Out-Null
    if (Find-Element $name 'Alex, Relative, Father' $false) { throw 'Import did not replace the old graph.' }
    $savedPath = Join-Path $env:LOCALAPPDATA 'Linky/relationships.json'
    $saved = Get-Content $savedPath -Raw | ConvertFrom-Json
    if ($saved.people.Count -ne 4 -or $saved.people[0].lineageViaId -ne 'grandmother') {
        throw 'Imported family branches were not saved.'
    }
    Write-Output 'Imported a shared backup through the Windows file picker and confirmed replacement.'
} finally {
    if (-not $app.HasExited) { Stop-Process -Id $app.Id }
}
