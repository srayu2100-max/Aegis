# On Windows: Quill installed over WordCraft 1.0.1 takes its place, keeps its settings, starts, and comes off again.  test-windows.ps1 <folder with the installers>
param($files); $ErrorActionPreference = "Stop"; function Need($ok, $why) { if (-not $ok) { throw $why }; "ok  $why" }
$root = "$env:LOCALAPPDATA\Programs\Aegis"; $keep = "$env:APPDATA\Aegis WordCraft\keep.txt"
gh release download offline-v1.0.1 --repo srayu2100-max/DeskSpace --pattern "WordCraft-1.0.1-Windows-Setup.exe" --dir old
Start-Process old\WordCraft-1.0.1-Windows-Setup.exe -ArgumentList "/S" -Wait; Need (Test-Path "$root\WordCraft\WordCraft.exe") "WordCraft 1.0.1 is installed"
New-Item -Force -ItemType Directory (Split-Path $keep) | Out-Null; "settings" | Set-Content $keep
Start-Process (Get-Item "$files\Quill-*-Windows-Setup.exe").FullName -ArgumentList "/S" -Wait; Start-Sleep 15
Need (Test-Path "$root\Quill\Quill.exe") "Quill is installed"; Need (-not (Test-Path "$root\WordCraft\WordCraft.exe")) "WordCraft is gone"; Need (Test-Path $keep) "the settings are still there"
$un = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall"; Need ((Test-Path "$un\Aegis.Quill") -and -not (Test-Path "$un\Aegis.WordCraft")) "only Quill is in the list of apps"
Need (Test-Path "$([Environment]::GetFolderPath('Programs'))\Aegis\Quill.lnk") "Quill is in the Start menu"
$p = Start-Process "$root\Quill\Quill.exe" -PassThru; Start-Sleep 20; $p.Refresh(); Need (-not $p.HasExited) "Quill starts"; Need ($p.MainWindowTitle -match "Quill") "its window says Quill ($($p.MainWindowTitle))"
Get-Process Quill | Stop-Process -Force; Start-Sleep 3
Start-Process "$root\Quill\Uninstall Quill.exe" -ArgumentList "/S" -Wait; Start-Sleep 10; Need (-not (Test-Path "$root\Quill\Quill.exe")) "Quill comes off again"
