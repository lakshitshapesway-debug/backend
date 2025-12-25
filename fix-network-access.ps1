# Script to fix network access for backend server
# Run this as Administrator to allow mobile devices to connect

Write-Host "🔧 Configuring Windows Firewall for Backend Server..." -ForegroundColor Cyan
Write-Host ""

# Check if running as administrator
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Host "❌ This script requires Administrator privileges!" -ForegroundColor Red
    Write-Host ""
    Write-Host "Please run PowerShell as Administrator and try again:" -ForegroundColor Yellow
    Write-Host "1. Right-click on PowerShell" -ForegroundColor Yellow
    Write-Host "2. Select 'Run as Administrator'" -ForegroundColor Yellow
    Write-Host "3. Navigate to backend directory" -ForegroundColor Yellow
    Write-Host "4. Run: .\fix-network-access.ps1" -ForegroundColor Yellow
    exit 1
}

# Get current IP address
$ipAddress = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like "192.168.*" -or $_.IPAddress -like "10.*" }).IPAddress | Select-Object -First 1

Write-Host "✅ Detected IP Address: $ipAddress" -ForegroundColor Green
Write-Host ""

# Add firewall rule for port 3001
Write-Host "Adding firewall rule for port 3001..." -ForegroundColor Cyan
try {
    $existingRule = Get-NetFirewallRule -DisplayName "Node.js Backend Port 3001" -ErrorAction SilentlyContinue
    if ($existingRule) {
        Write-Host "⚠️  Firewall rule already exists, removing old rule..." -ForegroundColor Yellow
        Remove-NetFirewallRule -DisplayName "Node.js Backend Port 3001" -ErrorAction SilentlyContinue
    }
    
    New-NetFirewallRule -DisplayName "Node.js Backend Port 3001" -Direction Inbound -LocalPort 3001 -Protocol TCP -Action Allow -Profile Domain,Private
    Write-Host "✅ Firewall rule added successfully!" -ForegroundColor Green
} catch {
    Write-Host "❌ Error adding firewall rule: $_" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ Network access configured!" -ForegroundColor Green
Write-Host ""
Write-Host "📱 For your mobile app, use this URL:" -ForegroundColor Cyan
Write-Host "   http://$ipAddress:3001/api" -ForegroundColor Yellow
Write-Host ""
Write-Host "📝 Make sure:" -ForegroundColor Cyan
Write-Host "   1. Your phone and computer are on the same Wi-Fi network" -ForegroundColor White
Write-Host "   2. Backend server is running (npm start)" -ForegroundColor White
Write-Host "   3. Mobile app API URL is set to: http://$ipAddress:3001/api" -ForegroundColor White
Write-Host ""

