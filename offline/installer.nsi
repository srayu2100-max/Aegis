; Windows installer of one offline app (offline/build.mjs gives NAME, EXE, VERSION, SRC, OUT, ICON, KEY, EXTS).
; For the person installing it only: no administrator rights are asked for, and no file type is taken over
; (the app is added to "Open with").
Unicode true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
Name "${NAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Aegis\${NAME}"
RequestExecutionLevel user
BrandingText "${NAME} ${VERSION} - Aegis by Talio"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${NAME}"
VIAddVersionKey "FileDescription" "${NAME} installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Talio"
VIAddVersionKey "LegalCopyright" "Talio"
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Aegis.${NAME}"

Section
  SetOutPath "$INSTDIR"
  ; An update while the app is open would leave it half replaced: ask to close it first.
  retry:
  IfFileExists "$INSTDIR\${EXE}" 0 copy
  ClearErrors
  FileOpen $0 "$INSTDIR\${EXE}" a
  IfErrors 0 closed
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${NAME} is open. Save your work and close it, then press Retry." /SD IDCANCEL IDRETRY retry
  Abort
  closed:
  FileClose $0
  copy:
  RMDir /r "$INSTDIR\resources"
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall ${NAME}.exe"
  CreateDirectory "$SMPROGRAMS\Aegis"
  CreateShortcut "$SMPROGRAMS\Aegis\${NAME}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$DESKTOP\${NAME}.lnk" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "Software\Classes\Aegis.${NAME}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\Aegis.${NAME}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\Aegis.${NAME}" "FriendlyTypeName" "${NAME} file"
  !insertmacro OPENWITH
  WriteRegStr HKCU "${UN}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UN}" "Publisher" "Talio"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall ${NAME}.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  ; The person's files in Documents\Aegis are never touched.
  RMDir /r "$INSTDIR"
  Delete "$SMPROGRAMS\Aegis\${NAME}.lnk"
  RMDir "$SMPROGRAMS\Aegis"
  Delete "$DESKTOP\${NAME}.lnk"
  !insertmacro UNOPENWITH
  DeleteRegKey HKCU "Software\Classes\Aegis.${NAME}"
  DeleteRegKey HKCU "${UN}"
SectionEnd
