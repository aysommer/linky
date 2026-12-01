$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Drawing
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
            $failure = Join-Path ([System.IO.Path]::GetTempPath()) 'linky-graph-startup.txt'
            if (Test-Path $failure) { Get-Content $failure | Out-Host }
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
try {
    $settings = (Find-Element $name 'Settings').Current.BoundingRectangle
    $add = (Find-Element $id 'AddRelative').Current.BoundingRectangle
    $layers = (Find-Element $name 'Friends and acquaintances').Current.BoundingRectangle
    $graph = (Find-Element $name 'Relationship graph').Current.BoundingRectangle
    $zoom = (Find-Element $name 'Zoom in').Current.BoundingRectangle
    if ($settings.Y -ge $add.Y -or $add.X -ge $layers.X -or
        $zoom.X -lt $graph.X -or $zoom.X -ge ($graph.X + $graph.Width / 2) -or
        $zoom.Y -lt ($graph.Y + $graph.Height / 2)) {
        throw 'The header, toolbar, or graph controls are out of position.'
    }
    if (-not (Test-Path (Join-Path $exe.DirectoryName 'Assets/Fonts/Geist.ttf'))) {
        throw 'Geist was not copied to the build output.'
    }
    $iconPath = Join-Path $exe.DirectoryName 'Assets/Linky.ico'
    $fileIcon = [System.Drawing.Icon]::new($iconPath, 32, 32)
    $exeIcon = [System.Drawing.Icon]::ExtractAssociatedIcon($exe.FullName)
    $expectedIcon = $fileIcon.ToBitmap()
    $actualIcon = $exeIcon.ToBitmap()
    try {
        $x = [int]($actualIcon.Width / 2)
        $y = [int]($actualIcon.Height / 2)
        $expectedColor = $expectedIcon.GetPixel(16,16)
        $actualColor = $actualIcon.GetPixel($x,$y)
        if ($actualColor.ToArgb() -ne $expectedColor.ToArgb()) { throw 'The executable icon differs from Linky.ico.' }
    } finally {
        $expectedIcon.Dispose()
        $actualIcon.Dispose()
        $fileIcon.Dispose()
        $exeIcon.Dispose()
    }

    $me = (Find-Element $name 'Me').Current.BoundingRectangle
    Invoke-Element (Find-Element $name 'Zoom in')
    Start-Sleep -Milliseconds 250
    $zoomed = (Find-Element $name 'Me').Current.BoundingRectangle
    if ($zoomed.Width -le $me.Width) { throw 'Zoom did not enlarge Me.' }
    Invoke-Element (Find-Element $name 'Zoom out')
    Write-Output 'Verified the header, toolbar, bundled font, and graph zoom.'

    Invoke-Element (Find-Element $name 'Settings')
    Find-Element $name 'Appearance' | Out-Null
    Find-Element $name 'App updates' | Out-Null
    Find-Element $name 'Backup and restore' | Out-Null
    Find-Element $name 'Export backup' | Out-Null
    Find-Element $name 'Restore backup' | Out-Null
    $theme = Find-Element $id 'ThemePreference'
    $theme.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand()
    (Find-Element $name 'Dark').GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
    if ($theme.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Current.ExpandCollapseState -eq 'Expanded') {
        $theme.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Collapse()
    }
    Invoke-Element (Find-Element $name 'Done')
    Write-Output 'Verified settings cards and changing the theme.'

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

    $social = Find-Element $name 'Friends and acquaintances'
    $social.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
    Invoke-Element (Find-Element $id 'AddFriend')
    Set-Field (Find-Element $id 'RelationshipName') 'Sam'
    Set-Field (Find-Element $id 'RelationshipMeetingYear') '9999'
    Find-Element $name 'Enter a four-digit year up to the current year.' | Out-Null
    if ((Find-Element $name 'Save').Current.IsEnabled) { throw 'Save is active for an invalid year.' }
    Set-Field (Find-Element $id 'RelationshipMeetingYear') '2015'
    Invoke-Element (Find-Element $name 'Save')

    $card = Find-Element $name 'Sam, Friend, Met in 2015'
    Invoke-Element $card
    Set-Field (Find-Element $id 'RelationshipName') 'Taylor'
    Invoke-Element (Find-Element $name 'Delete')
    Find-Element $name 'Delete relationship?' | Out-Null
    Invoke-Element (Find-Element $name 'Cancel')
    $draft = (Find-Element $id 'RelationshipName').GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value
    if ($draft -ne 'Taylor') { throw 'Canceling deletion lost the draft.' }
    Invoke-Element (Find-Element $name 'Save')
    $card = Find-Element $name 'Taylor, Friend, Met in 2015'
    Write-Output 'Created and edited a friend in the social graph.'

    [LinkyInput]::SetForegroundWindow($app.MainWindowHandle) | Out-Null
    $bounds = $card.Current.BoundingRectangle
    [LinkyInput]::SetCursorPos([int]($bounds.X + $bounds.Width / 2), [int]($bounds.Y + $bounds.Height / 2)) | Out-Null
    [LinkyInput]::mouse_event(8, 0, 0, 0, [UIntPtr]::Zero)
    [LinkyInput]::mouse_event(16, 0, 0, 0, [UIntPtr]::Zero)
    Find-Element $name 'Edit' | Out-Null
    Invoke-Element (Find-Element $name 'Delete')
    Find-Element $name 'Delete relationship?' | Out-Null
    Invoke-Element (Find-Element $name 'Delete')
    for ($index = 0; $index -lt 40; $index++) {
        if (-not (Find-Element $name 'Taylor, Friend, Met in 2015' $false)) { break }
        Start-Sleep -Milliseconds 250
    }
    if (Find-Element $name 'Taylor, Friend, Met in 2015' $false) { throw 'Deleted card is still present.' }
    Write-Output 'Opened the context menu and confirmed deletion.'
} finally {
    if (-not $app.HasExited) { Stop-Process -Id $app.Id }
}
