#!/bin/bash
# Hostinger Deployment Script
# Run this on your Hostinger VPS after uploading the backend code

echo "🚀 Starting Hostinger Backend Deployment..."
echo ""

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Please run as root (use sudo)"
    exit 1
fi

# Update system
echo "📦 Updating system packages..."
apt update && apt upgrade -y

# Install Node.js
echo "📦 Installing Node.js..."
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt install -y nodejs
else
    echo "✅ Node.js already installed: $(node --version)"
fi

# Install PM2
echo "📦 Installing PM2..."
if ! command -v pm2 &> /dev/null; then
    npm install -g pm2
else
    echo "✅ PM2 already installed"
fi

# Install Git
echo "📦 Installing Git..."
apt install -y git

# Install Nginx
echo "📦 Installing Nginx..."
apt install -y nginx

# Install dependencies
echo "📦 Installing backend dependencies..."
cd "$(dirname "$0")"
npm install --production

# Check if .env exists
if [ ! -f .env ]; then
    echo "⚠️  .env file not found!"
    echo "Creating .env template..."
    cat > .env << EOF
# MongoDB Atlas Connection
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/gold-silver-app?retryWrites=true&w=majority

# JWT Secret (CHANGE THIS!)
JWT_SECRET=your-very-strong-random-secret-key-minimum-32-characters

# Server Port
PORT=3001

# Email Configuration (optional)
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-password
EOF
    echo "✅ .env template created. Please edit it with your actual values!"
    echo "Run: nano .env"
fi

echo ""
echo "✅ Installation complete!"
echo ""
echo "📝 Next steps:"
echo "1. Edit .env file: nano .env"
echo "2. Start backend: pm2 start server.js --name goldapp-backend"
echo "3. Save PM2: pm2 save"
echo "4. Configure Nginx (see HOSTINGER_DEPLOYMENT.md)"
echo "5. Install SSL: certbot --nginx -d your-domain.com"
echo ""

