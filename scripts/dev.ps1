# Start HomeStudio backend (dev profile, H2 file DB) and frontend dev server together
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root 'backend'
$frontendDir = Join-Path $root 'frontend'

Write-Host "Starting HomeStudio backend on http://localhost:8081 (profile: dev)..."
$backend = Start-Process -FilePath (Join-Path $backendDir 'mvnw.cmd') `
  -ArgumentList 'spring-boot:run', '-Dspring-boot.run.profiles=dev' `
  -WorkingDirectory $backendDir `
  -PassThru

try {
  Write-Host "Starting HomeStudio frontend on http://localhost:5173..."
  Set-Location $frontendDir
  npm run dev
} finally {
  if ($backend -and -not $backend.HasExited) {
    Write-Host "Stopping backend (PID $($backend.Id))..."
    Stop-Process -Id $backend.Id -Force -ErrorAction SilentlyContinue
  }
}
