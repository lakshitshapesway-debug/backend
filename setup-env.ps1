# Backend Environment Setup Script
# This script creates a .env file for the backend

$envContent = @"
# MongoDB Connection
# For local MongoDB (default)
MONGODB_URI=mongodb://localhost:27017/gold-silver-app

# For MongoDB Atlas (cloud) - uncomment and replace with your connection string
# MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/gold-silver-app?retryWrites=true&w=majority

# JWT Secret (change in production!)
JWT_SECRET=your-secret-key-change-in-production-please-change-this

# Server Port
PORT=3001

# Email Configuration (optional - for sending OTPs)
# EMAIL_USER=your-email@gmail.com
# EMAIL_PASS=your-app-password
"@

$envPath = Join-Path $PSScriptRoot ".env"

if (Test-Path $envPath) {
    Write-Host "⚠️  .env file already exists. Skipping creation."
    Write-Host "📝 Current .env file location: $envPath"
} else {
    $envContent | Out-File -FilePath $envPath -Encoding UTF8
    Write-Host "✅ .env file created successfully at: $envPath"
    Write-Host ""
    Write-Host "📋 Next steps:"
    Write-Host "1. Make sure MongoDB is running (local or Atlas)"
    Write-Host "2. Update MONGODB_URI in .env if using MongoDB Atlas"
    Write-Host "3. Run 'npm start' to start the backend server"
}

