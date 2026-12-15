!macro customInstall
  Delete "$SMSTARTUP\JCI Cast Player.lnk"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "JCICastPlayer" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --autostart'
!macroend

!macro customUnInstall
  Delete "$SMSTARTUP\JCI Cast Player.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "JCICastPlayer"
!macroend
