<#
.SYNOPSIS

.DESCRIPTION
  1. Copia el modelo Qwen3-4B desde Ollama a user_data/models/Qwen3-4B-Ollama.gguf (si no está ya).
  2. Instala textgen/CMD_FLAGS.txt en user_data/ para que TextGen arranque con la API y el modelo cargado.
     Si ya había un CMD_FLAGS.txt con parámetros propios, se guarda una copia en CMD_FLAGS.txt.bak.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File textgen\preparar_textgen.ps1 -TextGen "C:\ruta\a\textgen"
#>
param(
  [Parameter(Mandatory = $true)][string]$TextGen,
  [string]$ModeloOllama = 'qwen3:4b',
  [string]$NombreModelo = 'Qwen3-4B-Ollama.gguf'
)
$ErrorActionPreference = 'Stop'

$userData = Join-Path $TextGen 'user_data'
if (-not (Test-Path $userData)) {
  throw "No se encuentra '$userData'. Indica la carpeta raíz de TextGen (la que contiene user_data)."
}
$models = Join-Path $userData 'models'
New-Item -ItemType Directory -Force $models | Out-Null

# ---- 1. Modelo ----
$destino = Join-Path $models $NombreModelo
if (Test-Path $destino) {
  Write-Host "· El modelo ya existe: $destino"
} else {
  if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
    throw "No se encuentra Ollama. Descarga el modelo con 'ollama pull $ModeloOllama' o copia un .gguf a '$destino'."
  }
  $origen = (ollama show --modelfile $ModeloOllama | Select-String '^FROM ' | Select-Object -First 1).Line -replace '^FROM\s+', ''
  if (-not $origen -or -not (Test-Path $origen)) {
    throw "Ollama no tiene el modelo '$ModeloOllama'. Ejecuta antes: ollama pull $ModeloOllama"
  }
  Write-Host "· Copiando el modelo desde Ollama (varios GB, puede tardar)..."
  Copy-Item $origen $destino
  Write-Host "· Modelo copiado: $destino"
}

# ---- 2. CMD_FLAGS.txt ----
$flagsDestino = Join-Path $userData 'CMD_FLAGS.txt'
$flagsOrigen = Join-Path $PSScriptRoot 'CMD_FLAGS.txt'
if (Test-Path $flagsDestino) {
  $propios = Get-Content $flagsDestino | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith('#') }
  if ($propios -and ((Get-FileHash $flagsDestino).Hash -ne (Get-FileHash $flagsOrigen).Hash)) {
    Copy-Item $flagsDestino "$flagsDestino.bak" -Force
    Write-Host "· Tenías parámetros propios en CMD_FLAGS.txt: copia guardada en CMD_FLAGS.txt.bak"
  }
}
Copy-Item $flagsOrigen $flagsDestino -Force
Write-Host "· CMD_FLAGS.txt instalado en $flagsDestino"

Write-Host ""
Write-Host "Listo. Arranca TextGen (textgen.bat) y comprueba: Invoke-RestMethod http://127.0.0.1:5000/v1/models"
