Set-Location -LiteralPath $PSScriptRoot

$address = 'http://127.0.0.1:8765/?kiosk=1'
$edgePath = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path -LiteralPath $edgePath)) {
    $edgePath = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
}

$server = $null
try {
    Invoke-WebRequest -Uri 'http://127.0.0.1:8765/' -UseBasicParsing -TimeoutSec 2 | Out-Null
} catch {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'The Butterfly Garden build failed.' }
    $server = Start-Process -FilePath node -ArgumentList 'node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '8765', '--strictPort' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        try {
            Invoke-WebRequest -Uri 'http://127.0.0.1:8765/' -UseBasicParsing -TimeoutSec 1 | Out-Null
            break
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    if ($attempt -eq 30) { throw 'The Butterfly Garden server did not start.' }
}

$profilePath = Join-Path $env:LOCALAPPDATA 'ButterflyGardenKiosk'
$display = Start-Process -FilePath $edgePath -ArgumentList '--kiosk', $address, '--edge-kiosk-type=fullscreen', '--no-first-run', "--user-data-dir=$profilePath" -PassThru
if ($server) {
    Wait-Process -Id $display.Id
    Stop-Process -Id $server.Id -ErrorAction SilentlyContinue
}
