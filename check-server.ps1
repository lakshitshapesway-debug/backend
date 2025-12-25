# Quick script to check if backend server is running
$port = 3001
$listening = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue

if ($listening) {
    Write-Host "✅ Backend server is running on port $port"
    Write-Host "🌐 Server URL: http://localhost:$port"
    Write-Host "📊 API URL: http://localhost:$port/api"
} else {
    Write-Host "❌ Backend server is not running on port $port"
    Write-Host "Run 'npm start' in the backend directory to start it"
}

