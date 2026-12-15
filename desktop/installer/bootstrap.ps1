param(
  [Parameter(Mandatory = $true)][string]$AppExe,
  [string]$BootstrapScript = "",
  [string]$DbConfig = ""
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrEmpty($BootstrapScript)) {
  $BootstrapScript = Join-Path $PSScriptRoot "bootstrap.cjs"
}

if (-not (Test-Path -LiteralPath $BootstrapScript)) {
  Write-Error "Missing installer bootstrap script: $BootstrapScript"
  exit 1
}

if (-not (Test-Path -LiteralPath $AppExe)) {
  Write-Error "Missing application executable: $AppExe"
  exit 1
}

$env:ELECTRON_RUN_AS_NODE = "1"
if (-not [string]::IsNullOrEmpty($DbConfig)) {
  $env:PALLAS_DB_CONFIG = $DbConfig
}
$quotedScript = '"' + $BootstrapScript + '"'
$process = Start-Process -FilePath $AppExe -ArgumentList $quotedScript -Wait -PassThru -NoNewWindow
$code = $process.ExitCode
if ($null -eq $code) {
  $code = 1
}
exit $code
