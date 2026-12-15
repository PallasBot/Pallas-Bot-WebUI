!include LogicLib.nsh

!macro customInstall
  ; This marker classifies NSIS installations, not the portable executable.
  ClearErrors
  FileOpen $0 "$INSTDIR\resources\desktop-installed" w
  ${If} ${Errors}
    MessageBox MB_ICONSTOP "无法记录 Pallas-Bot 桌面应用安装状态。"
    Abort
  ${EndIf}
  FileClose $0
!macroend

!macro customUnInstall
  DetailPrint "保留 Pallas-Bot 后端数据与配置，不会自动删除。"
!macroend
