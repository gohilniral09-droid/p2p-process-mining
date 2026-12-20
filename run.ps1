# P2P Lens: one-command start (Windows PowerShell)
#   .\run.ps1            start the app on http://127.0.0.1:8000
#   .\run.ps1 -Reset     rebuild the synthetic dataset first (removes saved notes, initiatives, scenarios)
param([switch]$Reset, [int]$Port = 8000)

Set-Location $PSScriptRoot
if (-not (Test-Path .venv)) {
    Write-Host "Creating virtual environment..." -ForegroundColor Cyan
    python -m venv .venv
    .\.venv\Scripts\python.exe -m pip install --quiet --upgrade pip
    .\.venv\Scripts\python.exe -m pip install --quiet -r requirements.txt
}
if ($Reset) { .\.venv\Scripts\python.exe -m backend.generate_data }
Write-Host "P2P Lens running at http://127.0.0.1:$Port  (API docs: /docs)" -ForegroundColor Green
.\.venv\Scripts\python.exe -m uvicorn backend.app:app --port $Port
