# SecureChat - MongoDB Startup Script for Windows
# Run this script as Administrator if needed

Write-Host "🔍 Checking for MongoDB..." -ForegroundColor Cyan

# Check if mongod is in PATH
$mongod = Get-Command mongod -ErrorAction SilentlyContinue

if (-not $mongod) {
    # Try common install paths
    $paths = @(
        "C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe",
        "C:\Program Files\MongoDB\Server\6.0\bin\mongod.exe",
        "C:\Program Files\MongoDB\Server\5.0\bin\mongod.exe",
        "C:\Program Files\MongoDB\Server\4.4\bin\mongod.exe"
    )
    foreach ($p in $paths) {
        if (Test-Path $p) { $mongod = $p; break }
    }
}

if (-not $mongod) {
    Write-Host "❌ MongoDB not found!" -ForegroundColor Red
    Write-Host ""
    Write-Host "📥 Please install MongoDB Community Edition:" -ForegroundColor Yellow
    Write-Host "   https://www.mongodb.com/try/download/community" -ForegroundColor White
    Write-Host ""
    Write-Host "   Or use winget:" -ForegroundColor Yellow
    Write-Host "   winget install MongoDB.Server" -ForegroundColor White
    Write-Host ""
    Write-Host "   Or use Chocolatey:" -ForegroundColor Yellow
    Write-Host "   choco install mongodb" -ForegroundColor White
    exit 1
}

# Create data directory
$dataDir = "C:\data\db"
if (-not (Test-Path $dataDir)) {
    Write-Host "📁 Creating data directory: $dataDir" -ForegroundColor Yellow
    New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
}

Write-Host "✅ Found MongoDB: $mongod" -ForegroundColor Green
Write-Host "🚀 Starting MongoDB on port 27017..." -ForegroundColor Cyan
Write-Host "   Data directory: $dataDir" -ForegroundColor Gray
Write-Host "   Press Ctrl+C to stop" -ForegroundColor Gray
Write-Host ""

& $mongod --dbpath $dataDir --port 27017
