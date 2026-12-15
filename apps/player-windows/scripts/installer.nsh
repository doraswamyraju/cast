!macro customInstall
  CreateShortCut "$SMSTARTUP\JCI Cast Player.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--autostart"
!macroend

!macro customUnInstall
  Delete "$SMSTARTUP\JCI Cast Player.lnk"
!macroend
