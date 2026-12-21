; D4 Companion: custom steps for the electron-builder NSIS installer (and uninstaller).
;
; 1. Before installing, look for D4 Companion (or the older "D4 Event Tracker") running
;    from any folder: a copy started from a portable zip or a local build also blocks the
;    new version, because the app keeps a single instance. Ask (English or French) to
;    close it; "No" cancels the setup. Silent runs (the in-app updater) close it without
;    asking. The check uses the nsProcess plugin, which answers at once: the earlier
;    tasklist / PowerShell queries took several seconds each and made the setup look stuck.
; 2. Remove an old "D4 Event Tracker" install (appId com.d4tracker.app), which the
;    standard upgrade step does not know about. Earlier D4 Companion versions are
;    uninstalled by electron-builder's own upgrade step right after this.
; 3. Default install folder: "D4 Companion" next to the setup file (interactive installs).
; 4. Finish page: thanks to Naner, Zeltragh and Tibz (English or French).

!define D4_EXE "D4 Companion.exe"
!define D4_OLD_EXE "D4 Event Tracker.exe"
; electron-builder GUID for appId com.d4tracker.app (UUID v5 in its namespace)
!define D4_OLD_GUID "f6ea0b04-7bbc-5c18-8de6-a969ae5ae191"

; ${_RET} = 0 when either app is running
!macro d4FindApp _RET
  ${nsProcess::FindProcess} "${D4_EXE}" ${_RET}
  ${If} ${_RET} != 0
    ${nsProcess::FindProcess} "${D4_OLD_EXE}" ${_RET}
  ${EndIf}
!macroend

!macro d4KillApp
  ${nsProcess::KillProcess} "${D4_EXE}" $R9
  ${nsProcess::KillProcess} "${D4_OLD_EXE}" $R9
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

; Replaces electron-builder's check (a PowerShell process query, slow). The same exe
; name started from the install folder is found by name here too.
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
    StrCpy $R1 0
    ${Do}
      !insertmacro d4KillApp
      ; poll every 100 ms for up to 3 s instead of fixed waits
      StrCpy $R2 0
      ${Do}
        Sleep 100
        !insertmacro d4FindApp $R0
        IntOp $R2 $R2 + 1
        ${If} $R0 != 0
        ${OrIf} $R2 >= 30
          ${ExitDo}
        ${EndIf}
      ${Loop}
      ${If} $R0 != 0
        ${ExitDo}
      ${EndIf}
      IntOp $R1 $R1 + 1
      ${If} $R1 >= 2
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
    ; let Windows release the exe and DLL files before they are replaced
    Sleep 300
  ${EndIf}
  ${nsProcess::Unload}

  !ifndef BUILD_UNINSTALLER
    !insertmacro d4RemoveLegacy HKEY_CURRENT_USER
    !insertmacro d4RemoveLegacy HKEY_LOCAL_MACHINE
  !endif
!macroend

!ifndef BUILD_UNINSTALLER
  ; No welcome page is added: this only hooks the leave callback of the next page,
  ; "Install for all users / only for me", which resets the folder to the default.
  ; Propose "<folder of the setup file>\D4 Companion" for a per-user install. All-users
  ; installs keep Program Files; the folder can still be changed on the next page.
  !macro customWelcomePage
    Function d4InstallModeLeave
      ${If} $installMode == "CurrentUser"
        StrCpy $INSTDIR "$EXEDIR\${APP_FILENAME}"
      ${EndIf}
    FunctionEnd
    !define MUI_PAGE_CUSTOMFUNCTION_LEAVE d4InstallModeLeave
  !macroend

  !macro customPageAfterChangeDir
    !define MUI_FINISHPAGE_TEXT "$(d4FinishText)"
  !macroend

  ; Language strings must come after the languages are loaded (customHeader does).
  !macro customHeader
    LangString d4FinishText ${LANG_ENGLISH} "D4 Companion is installed on your computer.$\r$\n$\r$\nWarm thanks to Naner and Zeltragh for their help and feedback, and to Tibz for his $\"special$\" talented tongue. All three stood by us through the long hours.$\r$\n$\r$\nClick Finish to close this window."
    LangString d4FinishText ${LANG_FRENCH} "D4 Companion est installé sur votre ordinateur.$\r$\n$\r$\nUn grand merci chaleureux à Naner et Zeltragh pour leur aide et leurs retours, et à Tibz pour sa langue au talent $\"spécial$\". Tous les trois nous ont soutenus pendant de longues heures.$\r$\n$\r$\nCliquez sur Terminer pour fermer cette fenêtre."
  !macroend
!endif
