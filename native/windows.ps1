$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -Path (Join-Path $PSScriptRoot 'Desktop.cs') -ReferencedAssemblies System.Windows.Forms,System.Drawing
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
[AerDesktop]::Init()
while ($null -ne ($line = [Console]::ReadLine())) {
  $request = $null
  try {
    $request = $line | ConvertFrom-Json
    $result = $null
    switch ($request.op) {
      'status' { $result = @{ displays = @([AerDesktop]::Displays()); platform = 'windows'; inputSequence = [AerDesktop]::Sequence() } }
      'capture' {
        $width = 1440; if ($request.maxWidth) { $width = [int]$request.maxWidth }
        $result = [AerDesktop]::Capture([int]$request.monitor,$width)
        try {
          $focused = [System.Windows.Automation.AutomationElement]::FromHandle([AerDesktop]::FocusedHandle())
          if ($null -eq $result.focusedText -and $null -ne $focused -and -not $focused.Current.IsPassword) {
            $result.focusedRole = $focused.Current.ControlType.ProgrammaticName
            $pattern = $null
            if ($focused.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern,[ref]$pattern)) {
              $value = ([System.Windows.Automation.ValuePattern]$pattern).Current.Value
              $result.focusedText = $value.Substring(0,[Math]::Min(1000,$value.Length))
            }
          }
        } catch { $result.accessibilityError = $_.Exception.Message } # Screenshot remains usable.
      }
      'action' {
        $a = $request.action
        switch ($a.type) {
          'type' { [AerDesktop]::Type([string]$a.text,[long]$request.inputSequence) }
          'keypress' { [AerDesktop]::Keys([int[]]$a.codes,[long]$request.inputSequence) }
          { $_ -in 'click','double_click','move','drag','scroll' } { [AerDesktop]::Pointer([string]$a.type,[int]$a.x,[int]$a.y,[int]$a.toX,[int]$a.toY,[string]$a.button,[int]$a.amount,[long]$request.inputSequence) }
          default { throw 'Unsupported native action' }
        }
        $result = @{ ok = $true }
      }
      default { throw 'Unknown desktop operation' }
    }
    [AerDesktop]::Emit((@{id=$request.id;result=$result} | ConvertTo-Json -Compress -Depth 8))
  } catch {
    [AerDesktop]::Emit((@{id=$request.id;error=$_.Exception.Message} | ConvertTo-Json -Compress))
  }
}
