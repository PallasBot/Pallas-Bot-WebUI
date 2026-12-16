!include LogicLib.nsh

!ifndef BUILD_UNINSTALLER
  !ifndef ONE_CLICK
    ; Keep the native directory and finish pages (including tab order and DPI scaling).
    !define MUI_DIRECTORYPAGE_TEXT_TOP "$(PallasDirectoryText)"

    !macro customFinishPage
      !define MUI_FINISHPAGE_TEXT "$(PallasFinishText)"
      !ifndef HIDE_RUN_AFTER_FINISH
        Function PallasStartApp
          ${If} ${isUpdated}
            StrCpy $1 "--updated"
          ${Else}
            StrCpy $1 ""
          ${EndIf}
          ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
        FunctionEnd
        !define MUI_FINISHPAGE_RUN
        !define MUI_FINISHPAGE_RUN_TEXT "$(PallasLaunchText)"
        !define MUI_FINISHPAGE_RUN_FUNCTION "PallasStartApp"
      !endif
      !insertmacro MUI_PAGE_FINISH
    !macroend
  !endif
!endif

!macro PallasEnglishFallback language
  !ifdef LANG_${language}
    LangString PallasDirectoryText ${LANG_${language}} "Choose where to install the desktop app. Bot data and database settings are stored separately."
    LangString PallasFinishText ${LANG_${language}} "The desktop app is installed.$\r$\n$\r$\nIf local Bot setup is needed, the app will guide you after opening. This installer does not install or change the database."
    LangString PallasLaunchText ${LANG_${language}} "Open Pallas-Bot"
  !endif
!macroend

!macro customHeader
  !ifndef BUILD_UNINSTALLER
    !ifndef ONE_CLICK
      !ifdef LANG_SIMPCHINESE
        LangString PallasDirectoryText ${LANG_SIMPCHINESE} "选择桌面应用的安装位置。Bot 数据和数据库设置会单独保存，不受此位置影响。"
        LangString PallasFinishText ${LANG_SIMPCHINESE} "桌面应用已安装。$\r$\n$\r$\n如需配置本地 Bot，打开应用后会有引导。安装器不会安装或修改数据库。"
        LangString PallasLaunchText ${LANG_SIMPCHINESE} "打开 Pallas-Bot"
      !endif
      ; Keep standard translations in MUI; the project-specific notes fall back to English.
      !insertmacro PallasEnglishFallback ENGLISH
      !insertmacro PallasEnglishFallback GERMAN
      !insertmacro PallasEnglishFallback FRENCH
      !insertmacro PallasEnglishFallback SPANISHINTERNATIONAL
      !insertmacro PallasEnglishFallback TRADCHINESE
      !insertmacro PallasEnglishFallback JAPANESE
      !insertmacro PallasEnglishFallback KOREAN
      !insertmacro PallasEnglishFallback ITALIAN
      !insertmacro PallasEnglishFallback DUTCH
      !insertmacro PallasEnglishFallback DANISH
      !insertmacro PallasEnglishFallback SWEDISH
      !insertmacro PallasEnglishFallback NORWEGIAN
      !insertmacro PallasEnglishFallback FINNISH
      !insertmacro PallasEnglishFallback RUSSIAN
      !insertmacro PallasEnglishFallback PORTUGUESE
      !insertmacro PallasEnglishFallback PORTUGUESEBR
      !insertmacro PallasEnglishFallback POLISH
      !insertmacro PallasEnglishFallback UKRAINIAN
      !insertmacro PallasEnglishFallback CZECH
      !insertmacro PallasEnglishFallback SLOVAK
      !insertmacro PallasEnglishFallback HUNGARIAN
      !insertmacro PallasEnglishFallback ARABIC
      !insertmacro PallasEnglishFallback TURKISH
      !insertmacro PallasEnglishFallback THAI
      !insertmacro PallasEnglishFallback VIETNAMESE
    !endif
  !endif
!macroend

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
