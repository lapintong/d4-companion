; D4 Companion: custom steps for the electron-builder NSIS installer (and uninstaller).
;
; 1. Before installing, look for D4 Companion (or the older "D4 Event Tracker") running
;    anywhere for this user, not only from the install folder: a copy started from a
;    portable zip or a local build also blocks the new version, because the app keeps
;    a single instance. Ask (English or French) to close it; "No" cancels the setup.
;    Silent runs (the in-app updater) close it without asking.
; 2. Remove an old "D4 Event Tracker" install (appId com.d4tracker.app), which the
;    standard upgrade step does not know about. Earlier D4 Companion versions are
;    uninstalled by electron-builder's own upgrade step right after this.

; Defining customCheckAppRunning makes electron-builder skip these two, but its
; _CHECK_APP_RUNNING (reused below) needs them.
!include "getProcessInfo.nsh"
Var pid

!define D4_EXE "D4 Companion.exe"
!define D4_OLD_EXE "D4 Event Tracker.exe"
; electron-builder GUID for appId com.d4tracker.app (UUID v5 in its namespace)
!define D4_OLD_GUID "f6ea0b04-7bbc-5c18-8de6-a969ae5ae191"

; ${_RET} = 0 when either app is running for the current user
!macro d4FindApp _RET
  nsExec::Exec `"$SYSDIR\cmd.exe" /C tasklist /FI "USERNAME eq %USERNAME%" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${D4_EXE}\"" /C:"\"${D4_OLD_EXE}\""`
  Pop ${_RET}
!macroend

!macro d4KillApp _FLAGS
  nsExec::Exec `"$SYSDIR\cmd.exe" /C taskkill ${_FLAGS} /IM "${D4_EXE}" /IM "${D4_OLD_EXE}" /FI "USERNAME eq %USERNAME%"`
  Pop $R9
!macroend

; $R8 = 1 when Windows' display language is French (LANG_FRENCH = 0x0C), else 0
!macro d4IsFrench
  System::Call 'kernel32::GetUserDefaultUILanguage() i .R8'
  IntOp $R8 $R8 & 0x3FF
  ${If} $R8 == 12
    StrCpy $R8 1
  ${Else}
    StrCpy $R8 0
  ${EndIf}
!macroend

!macro d4RemoveLegacy ROOT
  ReadRegStr $R0 ${ROOT} "Software\Microsoft\Windows\CurrentVersion\Uninstall\${D4_OLD_GUID}" "UninstallString"
  ${If} $R0 != ""
    !insertmacro GetInQuotes $R2 "$R0"
    ReadRegStr $R1 ${ROOT} "Software\${D4_OLD_GUID}" "InstallLocation"
    ${If} $R1 == ""
    ${AndIf} $R2 != ""
      Push $R2
      Call GetFileParent
      Pop $R1
    ${EndIf}
    ${If} ${FileExists} "$R2"
      DetailPrint "Removing D4 Event Tracker"
      InitPluginsDir
      CopyFiles /SILENT "$R2" "$PLUGINSDIR\d4-event-tracker-uninstall.exe"
      ; /KEEP_APP_DATA + --updated keep the user's settings for D4 Companion to migrate
      ExecWait '"$PLUGINSDIR\d4-event-tracker-uninstall.exe" /S /KEEP_APP_DATA --updated _?=$R1' $R3
      Delete "$PLUGINSDIR\d4-event-tracker-uninstall.exe"
    ${EndIf}
  ${EndIf}
!macroend

!macro customCheckAppRunning
  !insertmacro d4FindApp $R0
  ${If} $R0 == 0
    ${IfNot} ${Silent}
      !insertmacro d4IsFrench
      ${If} $R8 == 1
        StrCpy $R7 "D4 Companion est en cours d'exécution.$\r$\n$\r$\nVoulez-vous le fermer pour continuer ?$\r$\n(Choisissez Non pour annuler.)"
      ${Else}
        StrCpy $R7 "D4 Companion is running.$\r$\n$\r$\nClose it and continue?$\r$\n(Choose No to cancel.)"
      ${EndIf}
      ${IfNot} ${Cmd} `MessageBox MB_YESNO|MB_ICONEXCLAMATION "$R7" IDYES`
        Quit
      ${EndIf}
    ${EndIf}

    DetailPrint "Closing D4 Companion"
    !insertmacro d4KillApp ""
    Sleep 1000
    StrCpy $R1 0
    ${Do}
      !insertmacro d4FindApp $R0
      ${If} $R0 != 0
        ${ExitDo}
      ${EndIf}
      IntOp $R1 $R1 + 1
      !insertmacro d4KillApp "/F"
      Sleep 1000
      ${If} $R1 >= 5
        !insertmacro d4FindApp $R0
        ${If} $R0 != 0
          ${ExitDo}
        ${EndIf}
        !insertmacro d4IsFrench
        ${If} $R8 == 1
          StrCpy $R7 "Impossible de fermer D4 Companion. Fermez-le vous-même (icône près de l'horloge, puis Quitter), puis cliquez sur Réessayer."
        ${Else}
          StrCpy $R7 "D4 Companion could not be closed. Close it yourself (icon next to the clock, then Quit), then click Retry."
        ${EndIf}
        ${IfNot} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$R7" /SD IDCANCEL IDRETRY`
          Quit
        ${EndIf}
        StrCpy $R1 0
      ${EndIf}
    ${Loop}
  ${EndIf}

  ; electron-builder's own check (any process started from the install folder)
  !insertmacro IS_POWERSHELL_AVAILABLE
  !insertmacro _CHECK_APP_RUNNING

  !ifndef BUILD_UNINSTALLER
    !insertmacro d4RemoveLegacy HKEY_CURRENT_USER
    !insertmacro d4RemoveLegacy HKEY_LOCAL_MACHINE
  !endif
!macroend
