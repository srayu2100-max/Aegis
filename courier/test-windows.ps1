# On Windows: Courier installs, opens a .pst file, and comes off again leaving the person's mail.  test-windows.ps1 <folder with the installer> <a .pst file>
param($files, $pst); $ErrorActionPreference = "Stop"; function Need($ok, $why) { if (-not $ok) { throw $why }; "ok  $why" }
$root = "$env:LOCALAPPDATA\Programs\Aegis\Courier"; New-Item -Force -ItemType Directory shots | Out-Null
Start-Process (Get-Item "$files\Courier-*-Windows-Setup.exe").FullName -ArgumentList "/S" -Wait; Need (Test-Path "$root\Courier.exe") "Courier is installed"
Need (Test-Path "$([Environment]::GetFolderPath('Programs'))\Aegis\Courier.lnk") "it is in the Start menu"
Need ((Get-Item "HKCU:\Software\Classes\.pst\OpenWithProgids").Property -contains "Aegis.Courier") "it is offered for .pst files"
$p = Start-Process "$root\Courier.exe" -ArgumentList "`"$((Get-Item $pst).FullName)`"" -PassThru; Start-Sleep 40; $p.Refresh(); Need (-not $p.HasExited) "Courier starts"; Need ($p.MainWindowTitle -match "Courier") "its window says Courier ($($p.MainWindowTitle))"
Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $i.Size); $i.Save("$pwd\shots\courier-windows.png")
Get-Process Courier | Stop-Process -Force; Start-Sleep 3
Start-Process "$root\Uninstall Courier.exe" -ArgumentList "/S" -Wait; Start-Sleep 8; Need (-not (Test-Path "$root\Courier.exe")) "Courier comes off again"; Need (Test-Path "$env:APPDATA\Courier") "the person's mail stays"
