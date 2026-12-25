$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class FixtureDpi {
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hwnd, int command);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
}
'@
[FixtureDpi]::SetProcessDpiAwarenessContext([IntPtr](-4)) | Out-Null
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Aer desktop control test'
$form.StartPosition = 'Manual'
$form.Location = New-Object System.Drawing.Point(120,120)
$form.Size = New-Object System.Drawing.Size(480,230)
$form.TopMost = $true
$label = New-Object System.Windows.Forms.Label
$label.Text = 'Native input verification — this window closes automatically.'
$label.Location = New-Object System.Drawing.Point(20,20)
$label.Size = New-Object System.Drawing.Size(420,40)
$box = New-Object System.Windows.Forms.TextBox
$box.Location = New-Object System.Drawing.Point(20,70)
$box.Size = New-Object System.Drawing.Size(420,60)
$box.Multiline = $false
$form.Controls.Add($label)
$form.Controls.Add($box)
$box.Add_TextChanged({ [Console]::WriteLine((@{text=$box.Text} | ConvertTo-Json -Compress)); [Console]::Out.Flush() })
$box.Add_KeyDown({ param($sender,$eventArgs) [Console]::WriteLine((@{key=[string]$eventArgs.KeyCode;modifiers=[string]$eventArgs.Modifiers} | ConvertTo-Json -Compress)); [Console]::Out.Flush() })
$form.Add_Shown({ [FixtureDpi]::ShowWindow($form.Handle,5) | Out-Null; [FixtureDpi]::SetForegroundWindow($form.Handle) | Out-Null; $form.Activate(); $box.Focus() | Out-Null; $point=$box.PointToScreen((New-Object System.Drawing.Point(20,20)));[Console]::WriteLine((@{ready=$true;x=$point.X;y=$point.Y} | ConvertTo-Json -Compress));[Console]::Out.Flush() })
[System.Windows.Forms.Application]::Run($form)
