!include LogicLib.nsh
!include nsDialogs.nsh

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

  ${NSD_CreateRadioButton} 0 0 100% 10u "SQLite（单机，推荐，无需安装数据库服务）"
  Pop $PallasDbSqliteRadio
  ${NSD_Check} $PallasDbSqliteRadio

  ${NSD_CreateRadioButton} 0 13u 100% 10u "PostgreSQL"
  Pop $PallasDbPgRadio

  ${NSD_CreateRadioButton} 0 26u 100% 10u "MongoDB（3.x 旧版数据）"
  Pop $PallasDbMongoRadio

  ${NSD_CreateLabel} 0 42u 58u 12u "主机"
  Pop $0
  ${NSD_CreateText} 64u 40u 175u 12u "127.0.0.1"
  Pop $PallasDbHostEdit

  ${NSD_CreateLabel} 0 56u 58u 12u "端口"
  Pop $0
  ${NSD_CreateText} 64u 54u 80u 12u "5432"
  Pop $PallasDbPortEdit

  ${NSD_CreateLabel} 0 70u 58u 12u "用户名"
  Pop $0
  ${NSD_CreateText} 64u 68u 175u 12u "pallas"
  Pop $PallasDbUserEdit

  ${NSD_CreateLabel} 0 84u 58u 12u "密码"
  Pop $0
  ${NSD_CreatePassword} 64u 82u 175u 12u ""
  Pop $PallasDbPasswordEdit

  ${NSD_CreateLabel} 0 98u 58u 12u "数据库名"
  Pop $0
  ${NSD_CreateText} 64u 96u 175u 12u "PallasBot"
  Pop $PallasDbNameEdit

  ${NSD_CreateLabel} 0 114u 100% 18u "连接信息仅在选择 PostgreSQL 或 MongoDB 时使用；MongoDB 默认端口为 27017。"
  Pop $0

  nsDialogs::Show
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
  WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "backend" "$PallasDbBackend"
  WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "host" "$PallasDbHost"
  WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "port" "$PallasDbPort"
  WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "user" "$PallasDbUser"
  WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "password" "$PallasDbPassword"
  WriteINIStr "$PLUGINSDIR\pallas-install-db.ini" "db" "name" "$PallasDbName"

  DetailPrint "正在准备 Pallas-Bot 单机运行环境（首次安装需要联网下载依赖，可能需要几分钟）..."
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

!macro customUnInstall
  DetailPrint "保留 Pallas-Bot 后端数据与配置，不会自动删除。"
!macroend
