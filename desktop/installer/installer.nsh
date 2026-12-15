!include LogicLib.nsh
!include nsDialogs.nsh

; Database wizard and bootstrap run only in the installer, not the uninstaller build.
!ifndef BUILD_UNINSTALLER
Var PallasDbBackend
Var PallasDbHost
Var PallasDbPort
Var PallasDbUser
Var PallasDbPassword
Var PallasDbName
Var PallasDbSqliteRadio
Var PallasDbPgRadio
Var PallasDbMongoRadio
Var PallasDbHostEdit
Var PallasDbPortEdit
Var PallasDbUserEdit
Var PallasDbPasswordEdit
Var PallasDbNameEdit
Var PallasDbLastDefaultPort
Var PallasDbModeHint

!macro customPageAfterChangeDir
  Page custom PallasDbPageCreate PallasDbPageLeave
!macroend

Function PallasDbPageCreate
  ${If} ${FileExists} "$LOCALAPPDATA\PallasBot\backend\config\pallas.toml"
    Abort
  ${EndIf}
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 16u "数据库配置：安装器不会安装 PostgreSQL 或 MongoDB 服务。"
  Pop $0

  ${NSD_CreateRadioButton} 0 17u 100% 11u "使用本机 SQLite（单机推荐，无需数据库服务）"
  Pop $PallasDbSqliteRadio
  ${NSD_OnClick} $PallasDbSqliteRadio PallasDbPageDatabaseClick
  ${NSD_Check} $PallasDbSqliteRadio

  ${NSD_CreateRadioButton} 0 30u 100% 11u "连接已有 PostgreSQL"
  Pop $PallasDbPgRadio
  ${NSD_OnClick} $PallasDbPgRadio PallasDbPageDatabaseClick

  ${NSD_CreateRadioButton} 0 43u 100% 11u "连接已有 MongoDB（兼容旧版数据）"
  Pop $PallasDbMongoRadio
  ${NSD_OnClick} $PallasDbMongoRadio PallasDbPageDatabaseClick

  ${NSD_CreateLabel} 0 59u 58u 12u "主机"
  Pop $0
  ${NSD_CreateText} 64u 57u 175u 12u "127.0.0.1"
  Pop $PallasDbHostEdit

  ${NSD_CreateLabel} 0 72u 58u 12u "端口"
  Pop $0
  ${NSD_CreateText} 64u 70u 80u 12u "5432"
  Pop $PallasDbPortEdit

  ${NSD_CreateLabel} 0 85u 58u 12u "用户名"
  Pop $0
  ${NSD_CreateText} 64u 83u 175u 12u "pallas"
  Pop $PallasDbUserEdit

  ${NSD_CreateLabel} 0 98u 58u 12u "密码"
  Pop $0
  ${NSD_CreatePassword} 64u 96u 175u 12u ""
  Pop $PallasDbPasswordEdit

  ${NSD_CreateLabel} 0 111u 58u 12u "数据库名"
  Pop $0
  ${NSD_CreateText} 64u 109u 175u 12u "PallasBot"
  Pop $PallasDbNameEdit

  ${NSD_CreateLabel} 0 124u 100% 16u ""
  Pop $PallasDbModeHint

  StrCpy $PallasDbLastDefaultPort "5432"
  Call PallasDbPageUpdateControls
  nsDialogs::Show
FunctionEnd

Function PallasDbPageDatabaseClick
  Pop $0
  Call PallasDbPageUpdateControls
FunctionEnd

Function PallasDbPageUpdateControls
  ${NSD_GetState} $PallasDbSqliteRadio $0
  ${If} $0 == "1"
    StrCpy $1 "0"
    ${NSD_SetText} $PallasDbModeHint "Bot 会使用本地数据库文件，无需填写连接信息。"
  ${Else}
    StrCpy $1 "1"
    ${NSD_GetState} $PallasDbMongoRadio $0
    ${If} $0 == "1"
      StrCpy $2 "27017"
      ${NSD_SetText} $PallasDbModeHint "填写已运行的 MongoDB 实例。默认端口：27017。"
    ${Else}
      StrCpy $2 "5432"
      ${NSD_SetText} $PallasDbModeHint "填写已运行的 PostgreSQL 实例。默认端口：5432。"
    ${EndIf}
    ${NSD_GetText} $PallasDbPortEdit $0
    ${If} $0 == ""
    ${OrIf} $0 == $PallasDbLastDefaultPort
      ${NSD_SetText} $PallasDbPortEdit $2
    ${EndIf}
    StrCpy $PallasDbLastDefaultPort $2
  ${EndIf}
  EnableWindow $PallasDbHostEdit $1
  EnableWindow $PallasDbPortEdit $1
  EnableWindow $PallasDbUserEdit $1
  EnableWindow $PallasDbPasswordEdit $1
  EnableWindow $PallasDbNameEdit $1
FunctionEnd

Function PallasDbPageLeave
  ${NSD_GetState} $PallasDbSqliteRadio $0
  ${If} $0 == "1"
    StrCpy $PallasDbBackend "sqlite"
  ${Else}
    ${NSD_GetState} $PallasDbPgRadio $0
    ${If} $0 == "1"
      StrCpy $PallasDbBackend "postgresql"
    ${Else}
      StrCpy $PallasDbBackend "mongodb"
    ${EndIf}
  ${EndIf}

  ${NSD_GetText} $PallasDbHostEdit $PallasDbHost
  ${NSD_GetText} $PallasDbPortEdit $PallasDbPort
  ${NSD_GetText} $PallasDbUserEdit $PallasDbUser
  ${NSD_GetText} $PallasDbPasswordEdit $PallasDbPassword
  ${NSD_GetText} $PallasDbNameEdit $PallasDbName

  ${If} $PallasDbBackend != "sqlite"
    ${If} $PallasDbHost == ""
      MessageBox MB_OK|MB_ICONEXCLAMATION "请填写数据库主机地址"
      Abort
    ${EndIf}
    ${If} $PallasDbPort == ""
      MessageBox MB_OK|MB_ICONEXCLAMATION "请填写数据库端口"
      Abort
    ${EndIf}
    IntOp $0 $PallasDbPort + 0
    ${If} $0 != $PallasDbPort
      MessageBox MB_OK|MB_ICONEXCLAMATION "数据库端口必须是数字"
      Abort
    ${EndIf}
    ${If} $0 < 1
    ${OrIf} $0 > 65535
      MessageBox MB_OK|MB_ICONEXCLAMATION "数据库端口必须在 1～65535 之间"
      Abort
    ${EndIf}
    ${If} $PallasDbName == ""
      MessageBox MB_OK|MB_ICONEXCLAMATION "请填写数据库名"
      Abort
    ${EndIf}
    ${If} $PallasDbBackend == "postgresql"
      ${If} $PallasDbUser == ""
        MessageBox MB_OK|MB_ICONEXCLAMATION "请填写 PostgreSQL 用户名"
        Abort
      ${EndIf}
    ${EndIf}
  ${EndIf}
FunctionEnd

!macro customInstall
  InitPluginsDir
  ; WritePrivateProfileStringW needs a Unicode BOM to preserve database credentials.
  ClearErrors
  FileOpen $0 "$PLUGINSDIR\pallas-install-db.ini" w
  ${If} ${Errors}
    MessageBox MB_ICONSTOP "无法写入安装器的临时数据库配置。"
    Abort
  ${EndIf}
  FileWriteByte $0 255
  FileWriteByte $0 254
  FileClose $0
  WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "backend" "$PallasDbBackend"
  ${If} $PallasDbBackend != "sqlite"
  ${AndIf} $PallasDbBackend != ""
    WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "host" "$PallasDbHost"
    WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "port" "$PallasDbPort"
    WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "user" "$PallasDbUser"
    WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "password" "$PallasDbPassword"
    WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "name" "$PallasDbName"
  ${EndIf}

  DetailPrint "正在准备 Pallas-Bot 运行环境（首次安装需要联网下载依赖，可能需要几分钟）..."
  ${IfNot} ${FileExists} "$INSTDIR\resources\installer\bootstrap.ps1"
    MessageBox MB_ICONSTOP "安装包缺少运行环境引导脚本：$INSTDIR\resources\installer\bootstrap.ps1"
    Abort
  ${EndIf}
  nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$INSTDIR\resources\installer\bootstrap.ps1" -AppExe "$appExe" -DbConfig "$PLUGINSDIR\pallas-install-db.ini"'
  Pop $0
  ${If} $0 != "0"
    MessageBox MB_ICONSTOP "Pallas-Bot 运行环境准备失败（退出码：$0）。$\r$\n请查看日志：$APPDATA\pallas-bot-desktop\logs\install.log$\r$\n修复网络或权限问题后重新运行安装程序。"
    Abort
  ${EndIf}
  DetailPrint "Pallas-Bot 运行环境已准备完成。"
!macroend

!endif

!macro customUnInstall
  DetailPrint "保留 Pallas-Bot 后端数据与配置，不会自动删除。"
!macroend
