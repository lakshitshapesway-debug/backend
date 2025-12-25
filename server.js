const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const nodemailer = require('nodemailer');
const speakeasy = require('speakeasy');
const https = require('https');
const http = require('http');
const { XMLParser } = require('fast-xml-parser');
const multer = require('multer');
const mongoose = require('mongoose');
require('dotenv').config();

// Import MongoDB connection and models
const connectDB = require('./config/database');
const User = require('./models/User');
const Purchase = require('./models/Purchase');
const Payment = require('./models/Payment');
const Delivery = require('./models/Delivery');
const OTPStore = require('./models/OTPStore');
const Notification = require('./models/Notification');
const Activity = require('./models/Activity');
const Session = require('./models/Session');
const Coupon = require('./models/Coupon');
const RefundRequest = require('./models/RefundRequest');

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Middleware
// CORS configuration - allow all localhost ports for development
app.use(cors({
    origin: function (origin, callback) {
        // Allow requests with no origin (like mobile apps or curl requests)
        if (!origin) return callback(null, true);
        
        // Allow all localhost ports
        if (origin.match(/^http:\/\/localhost:\d+$/) || 
            origin.match(/^http:\/\/127\.0\.0\.1:\d+$/) ||
            origin.includes('localhost')) {
            return callback(null, true);
        }
        
        // Allow specific origins
        const allowedOrigins = [
            'http://localhost:3000',
            'http://localhost:3001',
            'http://localhost:3002',
            'http://localhost:3003',
            'http://127.0.0.1:3000',
            'http://127.0.0.1:3001',
            'http://127.0.0.1:3002',
            'http://127.0.0.1:3003'
        ];
        
        if (allowedOrigins.indexOf(origin) !== -1) {
            callback(null, true);
        } else {
            callback(null, true); // Allow all for development
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    preflightContinue: false,
    optionsSuccessStatus: 204
}));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));

// Configure multer for file uploads
const uploadsDir = path.join(__dirname, 'uploads', 'profiles');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadsDir);
    },
    filename: function (req, file, cb) {
        // Generate unique filename: userId_timestamp.extension
        const userId = req.user?.id || 'unknown';
        const timestamp = Date.now();
        const ext = path.extname(file.originalname);
        cb(null, `${userId}_${timestamp}${ext}`);
    }
});

const fileFilter = (req, file, cb) => {
    // Accept only image files
    if (file.mimetype.startsWith('image/')) {
        cb(null, true);
    } else {
        cb(new Error('Only image files are allowed'), false);
    }
};

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB limit
    },
    fileFilter: fileFilter
});

// Serve uploaded profile photos
app.use('/uploads/profiles', express.static(uploadsDir));

// Helper function to parse user agent and get device info
function getDeviceInfo(userAgent, ipAddress) {
    if (!userAgent) {
        return {
            type: 'unknown',
            name: 'Unknown Device',
            os: 'Unknown',
            browser: 'Unknown'
        };
    }

    const ua = userAgent.toLowerCase();
    let deviceType = 'desktop';
    let deviceName = 'Desktop';
    let os = 'Unknown';
    let browser = 'Unknown';

    // Detect device type
    if (ua.match(/mobile|android|iphone|ipod|blackberry|iemobile|opera mini/i)) {
        deviceType = 'mobile';
        if (ua.includes('iphone')) {
            deviceName = 'iPhone';
            os = 'iOS';
        } else if (ua.includes('android')) {
            deviceName = 'Android Phone';
            os = 'Android';
        } else {
            deviceName = 'Mobile Device';
        }
    } else if (ua.match(/tablet|ipad|playbook|silk/i)) {
        deviceType = 'tablet';
        if (ua.includes('ipad')) {
            deviceName = 'iPad';
            os = 'iOS';
        } else {
            deviceName = 'Tablet';
        }
    } else {
        if (ua.includes('mac')) {
            deviceName = 'Mac';
            os = 'macOS';
        } else if (ua.includes('win')) {
            deviceName = 'Windows PC';
            os = 'Windows';
        } else if (ua.includes('linux')) {
            deviceName = 'Linux PC';
            os = 'Linux';
        }
    }

    // Detect browser
    if (ua.includes('chrome') && !ua.includes('edg')) {
        browser = 'Chrome';
    } else if (ua.includes('firefox')) {
        browser = 'Firefox';
    } else if (ua.includes('safari') && !ua.includes('chrome')) {
        browser = 'Safari';
    } else if (ua.includes('edg')) {
        browser = 'Edge';
    } else if (ua.includes('opera') || ua.includes('opr')) {
        browser = 'Opera';
    }

    return {
        type: deviceType,
        name: deviceName,
        os: os,
        browser: browser
    };
}

// Helper function to create activity log
async function logActivity(userId, action, description, req, metadata = {}) {
    try {
        const ipAddress = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;
        const userAgent = req.headers['user-agent'] || '';
        const deviceInfo = getDeviceInfo(userAgent, ipAddress);

        await Activity.create({
            userId,
            action,
            description,
            ipAddress: ipAddress?.split(',')[0]?.trim() || 'Unknown',
            userAgent,
            deviceInfo,
            location: {}, // Can be enhanced with IP geolocation service
            metadata
        });
    } catch (error) {
        console.error('Error logging activity:', error);
        // Don't throw - activity logging shouldn't break the main flow
    }
}

// Root route - serve index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Serve dashboard
app.get('/dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// Serve admin panel
app.get('/admin.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Initialize database
async function initDatabase() {
    try {
        // Connect to MongoDB
        await connectDB();
        
        // ============================================
        // FIX: MongoDB couponCode index issue
        // ============================================
        try {
            console.log('🔧 Fixing MongoDB couponCode index...');
            const db = mongoose.connection.db;
            const purchasesCollection = db.collection('purchases');
            
            // Step 1: Drop old index if it exists
            try {
                await purchasesCollection.dropIndex('userId_1_couponCode_1');
                console.log('✅ Dropped old userId_1_couponCode_1 index');
            } catch (dropError) {
                if (dropError.code === 27) {
                    console.log('ℹ️  Old index does not exist, skipping drop');
                } else {
                    console.log('⚠️  Could not drop old index:', dropError.message);
                }
            }
            
            // Step 2: Remove couponCode field from all purchases where it's null or empty
            const updateResult = await purchasesCollection.updateMany(
                { 
                    $or: [
                        { couponCode: null },
                        { couponCode: '' },
                        { couponCode: { $exists: false } }
                    ]
                },
                { $unset: { couponCode: "" } }
            );
            console.log(`✅ Removed couponCode field from ${updateResult.modifiedCount} purchases`);
            
            // Step 3: Let Mongoose handle index creation
            // The index is defined in the Purchase model with partialFilterExpression
            // Mongoose will create it automatically when the model is loaded
            // We don't need to manually create it here - Mongoose handles it better
            console.log('ℹ️  Index will be created automatically by Mongoose model');
            
            console.log('✅ MongoDB couponCode index fix completed');
        } catch (fixError) {
            console.error('⚠️  Error fixing couponCode index:', fixError.message);
            // Don't exit - continue with server startup
        }
        
        // Create default admin user if it doesn't exist
        const adminExists = await User.findOne({ email: 'admin@goldapp.com' });
        if (!adminExists) {
            const hashedPassword = await bcrypt.hash('admin123', 10);
            await User.create({
                id: 'admin001',
                name: 'Admin',
                email: 'admin@goldapp.com',
                password: hashedPassword,
                role: 'admin',
                phone: '+1234567890'
            });
            console.log('✅ Default admin user created');
        }
        
        console.log('✅ Database initialized successfully');
    } catch (error) {
        console.error('❌ Database initialization error:', error);
        process.exit(1);
    }
}

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function generateOTP() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

function generateRandomPassword() {
    // Generate a secure random password with 12 characters
    const length = 12;
    const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < length; i++) {
        password += charset.charAt(Math.floor(Math.random() * charset.length));
    }
    return password;
}

// Email transporter (configure with your email service)
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'your-email@gmail.com', // Change this
        pass: 'your-app-password' // Change this
    }
});

// Middleware for authentication
async function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        console.log('❌ Authentication failed: No token provided for', req.path);
        return res.status(401).json({ error: 'Access token required' });
    }

    jwt.verify(token, JWT_SECRET, async (err, decoded) => {
        if (err) {
            console.log('❌ Authentication failed:', err.name, err.message, 'for', req.path);
            if (err.name === 'TokenExpiredError') {
                return res.status(403).json({ error: 'Token expired. Please login again.' });
            }
            return res.status(403).json({ error: 'Invalid token. Please login again.' });
        }

        // Verify user still exists in database
        try {
            const user = await User.findOne({ id: decoded.id });
            if (!user) {
                console.log('❌ Authentication failed: User not found in database:', decoded.id, 'for', req.path);
                return res.status(403).json({ error: 'User not found. Please login again.' });
            }
            console.log('✅ Authentication successful for user:', decoded.id, decoded.email, 'on', req.path);
            req.user = decoded;
            next();
        } catch (dbError) {
            console.error('❌ Database error in authentication:', dbError);
            return res.status(500).json({ error: 'Authentication error. Please try again.' });
        }
    });
}

// Routes

// Validate PAN Card
function validatePAN(pan) {
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    return pan && pan.length === 10 && panRegex.test(pan.toUpperCase());
}

// Validate Aadhaar Card
function validateAadhaar(aadhaar) {
    const aadhaarRegex = /^[2-9]{1}[0-9]{11}$/;
    return aadhaar && aadhaar.length === 12 && /^\d{12}$/.test(aadhaar) && aadhaarRegex.test(aadhaar);
}

// Register
app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password, phone, pan, aadhaar } = req.body;
        
        if (!name || !email || !password || !phone || !pan || !aadhaar) {
            return res.status(400).json({ error: 'All fields including KYC documents are required' });
        }

        // Validate PAN
        if (!validatePAN(pan)) {
            return res.status(400).json({ error: 'Invalid PAN card number. Format: ABCDE1234F' });
        }

        // Validate Aadhaar
        if (!validateAadhaar(aadhaar)) {
            return res.status(400).json({ error: 'Invalid Aadhaar card number. Must be 12 digits and cannot start with 0 or 1' });
        }

        // Check if email already exists
        const existingUser = await User.findOne({ email: email.toLowerCase() });
        if (existingUser) {
            return res.status(400).json({ error: 'Email already exists' });
        }

        // Check if PAN already exists
        const existingPAN = await User.findOne({ pan: pan.toUpperCase() });
        if (existingPAN) {
            return res.status(400).json({ error: 'PAN card number already registered' });
        }

        // Check if Aadhaar already exists
        const existingAadhaar = await User.findOne({ aadhaar: aadhaar });
        if (existingAadhaar) {
            return res.status(400).json({ error: 'Aadhaar card number already registered' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await User.create({
            id: generateId(),
            name,
            email: email.toLowerCase(),
            password: hashedPassword,
            phone,
            pan: pan.toUpperCase(),
            aadhaar: aadhaar,
            kycVerified: false,
            role: 'user'
        });

        res.json({ message: 'User registered successfully with KYC documents', userId: newUser.id });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Login
app.post('/api/login', async (req, res) => {
    try {
        console.log('Login request received:', { email: req.body.email, hasPassword: !!req.body.password });
        const { email, password } = req.body;

        if (!email || !password) {
            console.log('Missing email or password');
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const user = await User.findOne({ email: email.toLowerCase() });
        console.log('User found:', user ? { id: user.id, email: user.email } : 'Not found');

        if (!user) {
            console.log('User not found for email:', email);
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        console.log('Password valid:', isPasswordValid);
        
        if (!isPasswordValid) {
            console.log('Invalid password for user:', user.email);
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        // Get device info
        const ipAddress = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;
        const userAgent = req.headers['user-agent'] || '';
        const deviceInfo = getDeviceInfo(userAgent, ipAddress);

        // Create session
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 24); // 24 hours

        await Session.create({
            userId: user.id,
            token,
            deviceInfo,
            ipAddress: ipAddress?.split(',')[0]?.trim() || 'Unknown',
            userAgent,
            location: {}, // Can be enhanced with IP geolocation
            expiresAt,
            active: true
        });

        // Log login activity
        await logActivity(
            user.id,
            'login',
            `User logged in from ${deviceInfo.name} (${deviceInfo.os})`,
            req,
            { deviceType: deviceInfo.type }
        );

        console.log('Login successful for user:', user.email);
        res.json({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                phone: user.phone
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        console.error('Error stack:', error.stack);
        res.status(500).json({ error: error.message || 'An error occurred during login' });
    }
});

// Forgot Password - Send OTP
app.post('/api/auth/forgot-password', async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        const user = await User.findOne({ email: email.toLowerCase() });
        
        // For security, don't reveal if email exists
        if (!user) {
            // Still return success to prevent email enumeration
            return res.json({ 
                message: 'If an account exists with this email, a password reset OTP has been sent.' 
            });
        }

        // Generate OTP
        const otp = generateOTP();
        const otpKey = `password-reset-${user.id}`;
        
        // Store OTP with 15 minutes expiration
        await OTPStore.findOneAndUpdate(
            { key: otpKey },
            {
                key: otpKey,
                otp,
                purpose: 'password-reset',
                expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes
                verified: false
            },
            { upsert: true, new: true }
        );

        // Send OTP via email (in production, use actual email service)
        try {
            const mailOptions = {
                from: 'your-email@gmail.com',
                to: user.email,
                subject: 'Password Reset OTP - Shree Omji Saraf',
                html: `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                        <h2 style="color: #681412;">Password Reset Request</h2>
                        <p>Hello ${user.name},</p>
                        <p>You have requested to reset your password. Use the following OTP to reset your password:</p>
                        <div style="background-color: #f5f5f5; padding: 20px; text-align: center; margin: 20px 0;">
                            <h1 style="color: #681412; font-size: 32px; letter-spacing: 5px; margin: 0;">${otp}</h1>
                        </div>
                        <p>This OTP will expire in 15 minutes.</p>
                        <p>If you did not request this password reset, please ignore this email.</p>
                        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
                        <p style="color: #666; font-size: 12px;">Shree Omji Saraf - Gold & Silver Platform</p>
                    </div>
                `
            };

            // In production, uncomment this:
            // await transporter.sendMail(mailOptions);
            
            // For development, log OTP to console
            console.log(`Password reset OTP for ${user.email}: ${otp}`);
            
            res.json({ 
                message: 'If an account exists with this email, a password reset OTP has been sent.',
                // Remove in production:
                otp: otp 
            });
        } catch (emailError) {
            console.error('Email sending error:', emailError);
            // Still return success in case email service fails
            res.json({ 
                message: 'If an account exists with this email, a password reset OTP has been sent.',
                // Remove in production:
                otp: otp 
            });
        }
    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({ error: 'An error occurred. Please try again.' });
    }
});

// Recover Password - Generate new password and send via email
app.post('/api/auth/recover-password', async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        const user = await User.findOne({ email: email.toLowerCase() });
        
        // For security, don't reveal if email exists
        if (!user) {
            // Still return success to prevent email enumeration
            return res.json({ 
                message: 'If an account exists with this email, a new password has been sent.' 
            });
        }

        // Generate a new random password
        const newPassword = generateRandomPassword();
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        
        // Update user's password
        user.password = hashedPassword;
        user.updatedAt = new Date();
        await user.save();

        // Send new password via email
        try {
            const mailOptions = {
                from: 'your-email@gmail.com',
                to: user.email,
                subject: 'Password Recovery - Shree Omji Saraf',
                html: `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                        <h2 style="color: #681412;">Password Recovery</h2>
                        <p>Hello ${user.name},</p>
                        <p>You have requested to recover your password. Your new password is:</p>
                        <div style="background-color: #f5f5f5; padding: 20px; text-align: center; margin: 20px 0; border: 2px solid #681412; border-radius: 8px;">
                            <h1 style="color: #681412; font-size: 24px; letter-spacing: 2px; margin: 0; font-family: monospace;">${newPassword}</h1>
                        </div>
                        <p><strong>Please login with this new password and change it immediately for security.</strong></p>
                        <p>If you did not request this password recovery, please contact support immediately.</p>
                        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
                        <p style="color: #666; font-size: 12px;">Shree Omji Saraf - Gold & Silver Platform</p>
                    </div>
                `
            };

            // In production, uncomment this:
            // await transporter.sendMail(mailOptions);
            
            // For development, log password to console
            console.log(`New password for ${user.email}: ${newPassword}`);
            
            // Log password recovery activity
            await logActivity(
                user.id,
                'password_recovery',
                'Password recovered via email',
                req
            );

            // Create notification
            await Notification.create({
                id: generateId(),
                userId: user.id,
                type: 'system',
                title: 'Password Recovered',
                message: 'A new password has been sent to your email. Please login and change it immediately.',
                link: '/dashboard/profile'
            });
            
            res.json({ 
                message: 'If an account exists with this email, a new password has been sent to your registered email address.',
                // Remove in production - only for development:
                password: newPassword 
            });
        } catch (emailError) {
            console.error('Email sending error:', emailError);
            // Still return success in case email service fails
            res.json({ 
                message: 'If an account exists with this email, a new password has been sent to your registered email address.',
                // Remove in production - only for development:
                password: newPassword 
            });
        }
    } catch (error) {
        console.error('Recover password error:', error);
        res.status(500).json({ error: 'An error occurred. Please try again.' });
    }
});

// Reset Password - Verify OTP and Update Password
app.post('/api/auth/reset-password', async (req, res) => {
    try {
        const { email, otp, newPassword } = req.body;

        if (!email || !otp || !newPassword) {
            return res.status(400).json({ error: 'Email, OTP, and new password are required' });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long' });
        }

        const user = await User.findOne({ email: email.toLowerCase() });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const otpKey = `password-reset-${user.id}`;
        const storedOTP = await OTPStore.findOne({ key: otpKey });

        if (!storedOTP) {
            return res.status(400).json({ error: 'Invalid or expired OTP. Please request a new one.' });
        }

        if (storedOTP.expiresAt < new Date()) {
            await OTPStore.deleteOne({ key: otpKey });
            return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
        }

        if (storedOTP.verified) {
            return res.status(400).json({ error: 'OTP has already been used. Please request a new one.' });
        }

        if (storedOTP.otp !== otp) {
            return res.status(400).json({ error: 'Invalid OTP. Please check and try again.' });
        }

        // Verify OTP and reset password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        user.password = hashedPassword;
        user.updatedAt = new Date();
        await user.save();

        // Mark OTP as verified and delete it
        await OTPStore.deleteOne({ key: otpKey });

        // Log password reset activity
        await logActivity(
            user.id,
            'password_reset',
            'Password reset via OTP verification',
            req
        );

        // Create notification
        await Notification.create({
            id: generateId(),
            userId: user.id,
            type: 'system',
            title: 'Password Reset Successful',
            message: 'Your password has been reset successfully. If you did not make this change, please contact support immediately.',
            link: '/dashboard/profile'
        });

        res.json({ message: 'Password reset successfully. Please login with your new password.' });
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({ error: 'An error occurred. Please try again.' });
    }
});

// Get current user
app.get('/api/user', authenticateToken, async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }
        res.json({
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            phone: user.phone,
            pan: user.pan ? user.pan.substring(0, 2) + '****' + user.pan.substring(8) : null,
            aadhaar: user.aadhaar ? user.aadhaar.substring(0, 4) + '****' + user.aadhaar.substring(8) : null,
            hasPAN: !!user.pan,
            hasAadhaar: !!user.aadhaar,
            hasKYC: !!(user.pan && user.aadhaar),
            kycVerified: user.kycVerified || false,
            profilePhoto: user.profilePhoto || null,
            createdAt: user.createdAt
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Upload profile photo - with multer error handling
app.post('/api/user/profile-photo', authenticateToken, (req, res, next) => {
    upload.single('photo')(req, res, (err) => {
        if (err) {
            // Handle multer errors
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({ error: 'File too large. Maximum size is 5MB.' });
            }
            if (err.code && err.code.startsWith('LIMIT_')) {
                return res.status(400).json({ error: `Upload error: ${err.message}` });
            }
            if (err.message && err.message.includes('Only image files')) {
                return res.status(400).json({ error: 'Only image files are allowed.' });
            }
            // Handle other errors
            return res.status(400).json({ error: err.message || 'File upload error' });
        }
        next();
    });
}, async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded. Please select an image file.' });
        }

        console.log('📤 Profile photo upload request from user:', req.user.id, req.user.email);
        console.log('📤 Uploaded file:', req.file.filename, req.file.size, req.file.mimetype);

        const user = await User.findOne({ id: req.user.id });
        if (!user) {
            // Delete uploaded file if user not found
            if (req.file && req.file.path) {
                try {
                    fs.unlinkSync(req.file.path);
                } catch (unlinkError) {
                    console.error('Error deleting uploaded file:', unlinkError);
                }
            }
            return res.status(404).json({ error: 'User not found' });
        }

        // Delete old profile photo if exists
        if (user.profilePhoto) {
            const oldPhotoPath = path.join(uploadsDir, path.basename(user.profilePhoto));
            if (fs.existsSync(oldPhotoPath)) {
                try {
                    fs.unlinkSync(oldPhotoPath);
                    console.log('🗑️  Deleted old profile photo:', oldPhotoPath);
                } catch (unlinkError) {
                    console.error('Error deleting old photo:', unlinkError);
                }
            }
        }

        // Save new profile photo path
        const photoUrl = `/uploads/profiles/${req.file.filename}`;
        user.profilePhoto = photoUrl;
        user.updatedAt = new Date();
        await user.save();

        console.log('✅ Profile photo uploaded successfully:', photoUrl);

        res.json({
            message: 'Profile photo uploaded successfully',
            profilePhoto: photoUrl
        });
    } catch (error) {
        console.error('❌ Profile photo upload error:', error);
        // Delete uploaded file on error
        if (req.file && req.file.path) {
            try {
                fs.unlinkSync(req.file.path);
            } catch (unlinkError) {
                console.error('Error deleting uploaded file on error:', unlinkError);
            }
        }
        res.status(500).json({ error: error.message || 'Failed to upload profile photo' });
    }
});

// Delete profile photo
app.delete('/api/user/profile-photo', authenticateToken, async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        if (user.profilePhoto) {
            const photoPath = path.join(uploadsDir, path.basename(user.profilePhoto));
            if (fs.existsSync(photoPath)) {
                fs.unlinkSync(photoPath);
            }
            user.profilePhoto = null;
            user.updatedAt = new Date();
            await user.save();
        }

        res.json({ message: 'Profile photo deleted successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update user KYC documents
app.put('/api/user/kyc', authenticateToken, async (req, res) => {
    try {
        const { pan, aadhaar } = req.body;
        
        if (!pan || !aadhaar) {
            return res.status(400).json({ error: 'PAN and Aadhaar card numbers are required' });
        }

        // Validate PAN
        if (!validatePAN(pan)) {
            return res.status(400).json({ error: 'Invalid PAN card number. Format: ABCDE1234F' });
        }

        // Validate Aadhaar
        if (!validateAadhaar(aadhaar)) {
            return res.status(400).json({ error: 'Invalid Aadhaar card number. Must be 12 digits and cannot start with 0 or 1' });
        }

        const user = await User.findOne({ id: req.user.id });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Check if PAN is already used by another user
        const existingPAN = await User.findOne({ 
            pan: pan.toUpperCase(),
            id: { $ne: req.user.id }
        });
        if (existingPAN) {
            return res.status(400).json({ error: 'PAN card number already registered by another user' });
        }

        // Check if Aadhaar is already used by another user
        const existingAadhaar = await User.findOne({ 
            aadhaar: aadhaar,
            id: { $ne: req.user.id }
        });
        if (existingAadhaar) {
            return res.status(400).json({ error: 'Aadhaar card number already registered by another user' });
        }

        // Update KYC documents
        user.pan = pan.toUpperCase();
        user.aadhaar = aadhaar;
        user.kycVerified = false; // Reset verification status when KYC is updated
        user.updatedAt = new Date();
        await user.save();

        res.json({ 
            message: 'KYC documents updated successfully. Please wait for admin verification.',
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                pan: user.pan.substring(0, 2) + '****' + user.pan.substring(8),
                aadhaar: user.aadhaar.substring(0, 4) + '****' + user.aadhaar.substring(8),
                kycVerified: user.kycVerified
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        message: 'Server is running',
        timestamp: new Date().toISOString()
    });
});

// Test upload endpoint availability (no auth for testing)
app.get('/api/user/profile-photo/test', (req, res) => {
    res.json({ 
        message: 'Upload endpoint route is registered',
        uploadsDir: uploadsDir,
        dirExists: fs.existsSync(uploadsDir),
        multerConfigured: !!upload
    });
});

// Debug: List all registered routes
app.get('/api/debug/routes', (req, res) => {
    const routes = [];
    app._router.stack.forEach((middleware) => {
        if (middleware.route) {
            const methods = Object.keys(middleware.route.methods).join(', ').toUpperCase();
            routes.push(`${methods} ${middleware.route.path}`);
        }
    });
    res.json({ routes: routes.filter(r => r.includes('profile-photo')) });
});

// Get live prices from TickerMarket MCX API
app.get('/api/prices', async (req, res) => {
    try {
        // TickerMarket API Configuration
        const TICKERMARKET_TOKEN = process.env.TICKERMARKET_TOKEN || '';
        const GRAMS_PER_KG = 1000;
        const GOLD_24K_PURITY = 0.999;
        const GOLD_22K_PURITY = 0.916;
        const GOLD_PREMIUM = 1.025; // 2.5% premium
        const SILVER_PREMIUM = 1.03; // 3% premium

        // MCX TPIL Codes (common codes - adjust if needed)
        // Gold: Typically code around 4944-4950 range
        // Silver: Typically code around 4951-4960 range
        // Note: You may need to adjust these codes based on your API documentation

        let prices = null;

        // Method 1: Try TickerMarket MCX API
        if (TICKERMARKET_TOKEN) {
            try {
                console.log('Fetching prices from TickerMarket MCX API...');
                const mcxData = await fetchTickerMarketMCX(TICKERMARKET_TOKEN);
                
                if (mcxData && mcxData.McxComList && mcxData.McxComList.item) {
                    const items = Array.isArray(mcxData.McxComList.item) 
                        ? mcxData.McxComList.item 
                        : [mcxData.McxComList.item];
                    
                    console.log(`Received ${items.length} MCX items`);
                    
                    // Find gold and silver items
                    // Adjust TPIL codes based on your API documentation
                    // Common patterns: Gold codes often contain "GOLD" or specific numeric ranges
                    let goldItem = null;
                    let silverItem = null;
                    
                    // Try to find gold and silver by common patterns
                    for (const item of items) {
                        const indexName = (item.IndexName || '').toUpperCase();
                        const instrument = (item.Instrument || '').toUpperCase();
                        const tpilCode = item.TPILCode || '';
                        
                        // Look for gold (common patterns: GOLD, MCXGOLD, etc.)
                        if (!goldItem && (
                            indexName.includes('GOLD') || 
                            instrument.includes('GOLD') ||
                            (tpilCode >= 4944 && tpilCode <= 4950) // Adjust range as needed
                        )) {
                            goldItem = item;
                            console.log('Found Gold item:', item.IndexName || item.TPILCode);
                        }
                        
                        // Look for silver (common patterns: SILVER, MCXSILVER, etc.)
                        if (!silverItem && (
                            indexName.includes('SILVER') || 
                            instrument.includes('SILVER') ||
                            (tpilCode >= 4951 && tpilCode <= 4960) // Adjust range as needed
                        )) {
                            silverItem = item;
                            console.log('Found Silver item:', item.IndexName || item.TPILCode);
                        }
                    }
                    
                    // If not found by name, use first two items as fallback
                    if (!goldItem && items.length > 0) {
                        goldItem = items[0];
                        console.log('Using first item as Gold:', goldItem.IndexName || goldItem.TPILCode);
                    }
                    if (!silverItem && items.length > 1) {
                        silverItem = items[1];
                        console.log('Using second item as Silver:', silverItem.IndexName || silverItem.TPILCode);
                    }
                    
                    // Extract prices - MCX API might return prices in different units
                    // Common formats: per gram, per 10g, or per kg
                    if (goldItem && goldItem.CurrentIndexValue) {
                        const rawGoldValue = parseFloat(goldItem.CurrentIndexValue);
                        console.log(`📊 Raw Gold Value from API: ${rawGoldValue} (Index: ${goldItem.IndexName || goldItem.TPILCode})`);
                        
                        // Try to determine unit based on value magnitude
                        // MCX typically quotes: Gold per 10g (~60,000-70,000), Silver per kg (~80,000-90,000)
                        // If value is very large (>500,000), likely per kg
                        // If value is large (50,000-500,000), likely per 10g (most common for gold)
                        // If value is medium (5,000-50,000), likely per gram
                        let goldPricePerGram = 0;
                        
                        if (rawGoldValue > 500000) {
                            // Likely per kg - divide by 1000
                            console.log('📏 Interpreting as per kg');
                            goldPricePerGram = rawGoldValue / GRAMS_PER_KG;
                        } else if (rawGoldValue >= 50000) {
                            // Likely per 10g (most common MCX format for gold) - divide by 10
                            console.log('📏 Interpreting as per 10g (MCX standard)');
                            goldPricePerGram = rawGoldValue / 10;
                        } else if (rawGoldValue >= 5000) {
                            // Likely per gram - use as is
                            console.log('📏 Interpreting as per gram');
                            goldPricePerGram = rawGoldValue;
                        } else {
                            // Very small value - might be per 10g or needs different handling
                            console.log('📏 Interpreting as per 10g (small value)');
                            goldPricePerGram = rawGoldValue / 10;
                        }
                        
                        console.log(`💰 Gold price per gram (before premium): ₹${goldPricePerGram.toFixed(2)}`);
                        const goldPricePerGramWithPremium = goldPricePerGram * GOLD_PREMIUM;
                        console.log(`💰 Gold price per gram (with 2.5% premium): ₹${goldPricePerGramWithPremium.toFixed(2)}`);
                        
                        let silverPricePerGram = 0;
                        if (silverItem && silverItem.CurrentIndexValue) {
                            const rawSilverValue = parseFloat(silverItem.CurrentIndexValue);
                            console.log(`📊 Raw Silver Value from API: ${rawSilverValue} (Index: ${silverItem.IndexName || silverItem.TPILCode})`);
                            
                            // Similar logic for silver
                            // MCX typically quotes silver per kg (~80,000-90,000)
                            if (rawSilverValue > 50000) {
                                // Per kg (most common MCX format for silver)
                                silverPricePerGram = (rawSilverValue / GRAMS_PER_KG) * SILVER_PREMIUM;
                                console.log('📏 Silver: Interpreting as per kg (MCX standard)');
                            } else if (rawSilverValue >= 5000) {
                                // Per 10g
                                silverPricePerGram = (rawSilverValue / 10) * SILVER_PREMIUM;
                                console.log('📏 Silver: Interpreting as per 10g');
                            } else {
                                // Per gram
                                silverPricePerGram = rawSilverValue * SILVER_PREMIUM;
                                console.log('📏 Silver: Interpreting as per gram');
                            }
                            console.log(`💰 Silver price per gram (with 3% premium): ₹${silverPricePerGram.toFixed(2)}`);
                        } else {
                            // Estimate silver (typically 1/80th of gold)
                            silverPricePerGram = (goldPricePerGram / 80) * SILVER_PREMIUM;
                            console.log(`💰 Silver price estimated (1/80th of gold): ₹${silverPricePerGram.toFixed(2)}`);
                        }
                        
                        // Round prices to 2 decimal places for consistency
                        prices = {
                            gold24k: Math.round((goldPricePerGramWithPremium * GOLD_24K_PURITY) * 100) / 100,
                            gold22k: Math.round((goldPricePerGramWithPremium * GOLD_22K_PURITY) * 100) / 100,
                            silver: Math.round(silverPricePerGram * 100) / 100,
                            lastUpdated: new Date().toISOString(),
                            source: 'TickerMarket MCX',
                            rawData: {
                                goldIndex: goldItem.IndexName,
                                goldValue: goldItem.CurrentIndexValue,
                                silverIndex: silverItem?.IndexName,
                                silverValue: silverItem?.CurrentIndexValue
                            }
                        };
                        
                        console.log('✅ Successfully fetched prices from TickerMarket MCX API');
                        console.log(`📈 Final Prices - 24K: ₹${prices.gold24k}, 22K: ₹${prices.gold22k}, Silver: ₹${prices.silver}`);
                    }
                } else {
                    console.log('⚠️ TickerMarket API returned unexpected format');
                }
            } catch (e) {
                console.log(`❌ TickerMarket API failed: ${e.message}`);
            }
        } else {
            console.log('⚠️ TICKERMARKET_TOKEN not configured, skipping TickerMarket API');
        }

        // Method 2: Fallback to exchange rate API if TickerMarket fails
        if (!prices) {
            try {
                console.log('Trying fallback: Exchange rate API...');
                const exchangeData = await fetchURL('https://api.exchangerate-api.com/v4/latest/USD');
                if (exchangeData && exchangeData.rates && exchangeData.rates.INR) {
                    const usdToInr = exchangeData.rates.INR;
                    // Use approximate market rates
                    const goldPricePerOunceUSD = 2000; // Approximate
                    const GRAMS_PER_OUNCE = 31.1035;
                    const goldPricePerGramINR = (goldPricePerOunceUSD * usdToInr) / GRAMS_PER_OUNCE;
                    const goldPricePerGramINRWithPremium = goldPricePerGramINR * GOLD_PREMIUM;
                    const silverPricePerGramINR = (goldPricePerGramINR / 80) * SILVER_PREMIUM;
                    
                    // Round prices to 2 decimal places for consistency
                    prices = {
                        gold24k: Math.round((goldPricePerGramINRWithPremium * GOLD_24K_PURITY) * 100) / 100,
                        gold22k: Math.round((goldPricePerGramINRWithPremium * GOLD_22K_PURITY) * 100) / 100,
                        silver: Math.round(silverPricePerGramINR * 100) / 100,
                        lastUpdated: new Date().toISOString(),
                        source: 'fallback-estimated',
                        note: 'Using estimated prices - TickerMarket API unavailable'
                    };
                }
            } catch (e) {
                console.log('Fallback API also failed:', e.message);
            }
        }

        // Method 3: Final fallback with static prices
        if (!prices) {
            const baseGold24k = 12742;
            const variation = (Math.random() * 200) - 100; // ±100 variation
            
            // Round prices to 2 decimal places for consistency
            const gold24kPrice = baseGold24k + variation;
            prices = {
                gold24k: Math.round(gold24kPrice * 100) / 100,
                gold22k: Math.round((gold24kPrice * 0.916) * 100) / 100,
                silver: Math.round((150.56 + (Math.random() * 4) - 2) * 100) / 100,
                lastUpdated: new Date().toISOString(),
                note: 'Using fallback prices - All APIs unavailable',
                source: 'fallback-static'
            };
            
            console.log('⚠️ Using static fallback prices');
        }

        res.json(prices);
    } catch (error) {
        console.error('Price fetch error:', error);
        // Fallback prices - rounded to 2 decimal places
        res.json({
            gold24k: 12742.00,
            gold22k: 11685.47, // 12742 * 0.916 rounded
            silver: 150.56,
            lastUpdated: new Date().toISOString(),
            note: 'Using fallback prices - Error occurred',
            source: 'fallback-error'
        });
    }
});

// Create purchase
app.post('/api/purchases', authenticateToken, async (req, res) => {
    try {
        // ============================================
        // DEBUG: Log FULL request body before any processing
        // ============================================
        console.log('[PURCHASE REQUEST] ============================================');
        console.log('[PURCHASE REQUEST] Full request body:', JSON.stringify(req.body, null, 2));
        console.log('[PURCHASE REQUEST] User ID:', req.user?.id);
        console.log('[PURCHASE REQUEST] Request headers:', {
            'content-type': req.headers['content-type'],
            'content-length': req.headers['content-length']
        });
        console.log('[PURCHASE REQUEST] ============================================');

        // ============================================
        // A. PAYLOAD SCHEMA ALIGNMENT
        // Only extract REQUIRED fields - ignore optional ones
        // ============================================
        const { type, purity, quantity, pricePerGram, totalAmount } = req.body;
        
        // Optional fields - only extract if present (DO NOT require these)
        const pan = req.body.pan || null;
        const aadhaar = req.body.aadhaar || null;
        // couponCode is optional - only process if explicitly provided
        const couponCodeFromRequest = req.body.couponCode || null;
        
        // ============================================
        // B. VALIDATION FIX - Validate required fields
        // ============================================
        const missingFields = [];
        const validationErrors = [];
        
        // Check required fields
        if (!type || typeof type !== 'string') {
            missingFields.push('type');
            validationErrors.push('type must be a string (gold or silver)');
        }
        if (!purity || typeof purity !== 'string') {
            missingFields.push('purity');
            validationErrors.push('purity must be a string (24k, 22k, or 999)');
        }
        if (quantity === undefined || quantity === null || quantity === '') {
            missingFields.push('quantity');
            validationErrors.push('quantity is required and must be a number');
        }
        if (pricePerGram === undefined || pricePerGram === null || pricePerGram === '') {
            missingFields.push('pricePerGram');
            validationErrors.push('pricePerGram is required and must be a number');
        }
        if (totalAmount === undefined || totalAmount === null || totalAmount === '') {
            missingFields.push('totalAmount');
            validationErrors.push('totalAmount is required and must be a number');
        }
        
        if (missingFields.length > 0) {
            console.error('[PURCHASE VALIDATION] Missing required fields:', missingFields);
            return res.status(400).json({ 
                error: `Missing required fields: ${missingFields.join(', ')}`,
                validationError: 'MISSING_FIELDS',
                missingFields: missingFields,
                details: validationErrors
            });
        }
        
        // Normalize type and purity to lowercase for comparison
        const normalizedType = typeof type === 'string' ? type.toLowerCase().trim() : type;
        const normalizedPurity = typeof purity === 'string' ? purity.toLowerCase().trim() : purity;
        
        console.log('[PURCHASE VALIDATION] Type and purity normalization:', {
            originalType: type,
            normalizedType: normalizedType,
            originalPurity: purity,
            normalizedPurity: normalizedPurity
        });
        
        // Validate type enum (case-insensitive)
        if (normalizedType !== 'gold' && normalizedType !== 'silver') {
            console.error('[PURCHASE VALIDATION] Invalid type:', type);
            return res.status(400).json({ 
                error: `Invalid type: "${type}". Must be "gold" or "silver"`,
                validationError: 'INVALID_TYPE',
                receivedValue: type,
                allowedValues: ['gold', 'silver']
            });
        }
        
        // Validate purity based on type (case-insensitive)
        if (normalizedType === 'gold' && normalizedPurity !== '24k' && normalizedPurity !== '22k') {
            console.error('[PURCHASE VALIDATION] Invalid purity for gold:', purity);
            return res.status(400).json({ 
                error: `Invalid purity for gold: "${purity}". Must be "24k" or "22k"`,
                validationError: 'INVALID_PURITY',
                receivedValue: purity,
                allowedValues: ['24k', '22k']
            });
        }
        if (normalizedType === 'silver' && normalizedPurity !== '999') {
            console.error('[PURCHASE VALIDATION] Invalid purity for silver:', purity);
            return res.status(400).json({ 
                error: `Invalid purity for silver: "${purity}". Must be "999"`,
                validationError: 'INVALID_PURITY',
                receivedValue: purity,
                allowedValues: ['999']
            });
        }
        
        // Use normalized values for rest of the code
        const finalType = normalizedType;
        const finalPurity = normalizedPurity;

        // ============================================
        // C. PRICE SAFETY - Convert to numbers and validate
        // ============================================
        // Convert to numbers - handle both string and number inputs
        const quantityNum = typeof quantity === 'number' ? quantity : Number(quantity);
        const pricePerGramNum = typeof pricePerGram === 'number' ? pricePerGram : Number(pricePerGram);
        const totalAmountNum = typeof totalAmount === 'number' ? totalAmount : Number(totalAmount);
        
        console.log('[PURCHASE VALIDATION] Type conversions:', {
            quantity: { original: quantity, type: typeof quantity, converted: quantityNum },
            pricePerGram: { original: pricePerGram, type: typeof pricePerGram, converted: pricePerGramNum },
            totalAmount: { original: totalAmount, type: typeof totalAmount, converted: totalAmountNum }
        });
        
        // Validate quantity - support large quantities (e.g., 3000 grams)
        if (isNaN(quantityNum) || !isFinite(quantityNum)) {
            console.error('[PURCHASE VALIDATION] Invalid quantity:', quantity);
            return res.status(400).json({ 
                error: `Invalid quantity: "${quantity}". Must be a valid number.`,
                validationError: 'INVALID_QUANTITY',
                field: 'quantity',
                receivedValue: quantity,
                receivedType: typeof quantity
            });
        }
        
        if (quantityNum <= 0) {
            console.error('[PURCHASE VALIDATION] Quantity must be positive:', quantityNum);
            return res.status(400).json({ 
                error: `Quantity must be greater than 0. Received: ${quantityNum}`,
                validationError: 'INVALID_QUANTITY',
                field: 'quantity',
                receivedValue: quantityNum
            });
        }
        
        // Check for extremely large quantities (sanity check - 1 million grams max)
        if (quantityNum > 1000000) {
            console.error('[PURCHASE VALIDATION] Quantity too large:', quantityNum);
            return res.status(400).json({ 
                error: `Quantity too large: ${quantityNum} grams. Maximum allowed: 1,000,000 grams.`,
                validationError: 'QUANTITY_TOO_LARGE',
                field: 'quantity',
                receivedValue: quantityNum,
                maxAllowed: 1000000
            });
        }
        
        // Validate price per gram
        if (isNaN(pricePerGramNum) || !isFinite(pricePerGramNum)) {
            console.error('[PURCHASE VALIDATION] Invalid pricePerGram:', pricePerGram);
            return res.status(400).json({ 
                error: `Invalid price per gram: "${pricePerGram}". Must be a valid number.`,
                validationError: 'INVALID_PRICE_PER_GRAM',
                field: 'pricePerGram',
                receivedValue: pricePerGram,
                receivedType: typeof pricePerGram
            });
        }
        
        if (pricePerGramNum <= 0) {
            console.error('[PURCHASE VALIDATION] PricePerGram must be positive:', pricePerGramNum);
            return res.status(400).json({ 
                error: `Price per gram must be greater than 0. Received: ${pricePerGramNum}`,
                validationError: 'INVALID_PRICE_PER_GRAM',
                field: 'pricePerGram',
                receivedValue: pricePerGramNum
            });
        }
        
        // Validate total amount
        if (isNaN(totalAmountNum) || !isFinite(totalAmountNum)) {
            console.error('[PURCHASE VALIDATION] Invalid totalAmount:', totalAmount);
            return res.status(400).json({ 
                error: `Invalid total amount: "${totalAmount}". Must be a valid number.`,
                validationError: 'INVALID_TOTAL_AMOUNT',
                field: 'totalAmount',
                receivedValue: totalAmount,
                receivedType: typeof totalAmount
            });
        }
        
        if (totalAmountNum <= 0) {
            console.error('[PURCHASE VALIDATION] TotalAmount must be positive:', totalAmountNum);
            return res.status(400).json({ 
                error: `Total amount must be greater than 0. Received: ${totalAmountNum}`,
                validationError: 'INVALID_TOTAL_AMOUNT',
                field: 'totalAmount',
                receivedValue: totalAmountNum
            });
        }
        
        // ============================================
        // C. PRICE SAFETY - Backend recalculates total (source of truth)
        // ============================================
        // Backend recalculates total: backendTotal = quantity * pricePerGram
        const backendTotal = Math.round((pricePerGramNum * quantityNum) * 100) / 100;
        const frontendTotal = Math.round(totalAmountNum * 100) / 100;
        
        console.log('[PURCHASE VALIDATION] Price calculation:', {
            quantity: quantityNum,
            pricePerGram: pricePerGramNum,
            backendCalculatedTotal: backendTotal,
            frontendProvidedTotal: frontendTotal,
            difference: Math.abs(backendTotal - frontendTotal)
        });
        
        // Allow small floating point differences (0.01) - increased tolerance for large amounts
        const tolerance = Math.max(0.01, backendTotal * 0.0001); // 0.01% tolerance for large amounts
        if (Math.abs(backendTotal - frontendTotal) > tolerance) {
            console.error('[PURCHASE VALIDATION] Total mismatch:', {
                backendTotal,
                frontendTotal,
                difference: Math.abs(backendTotal - frontendTotal),
                tolerance
            });
            return res.status(400).json({ 
                error: `Total amount mismatch. Backend calculated: ₹${backendTotal.toFixed(2)}, Frontend provided: ₹${frontendTotal.toFixed(2)}. Please recalculate.`,
                validationError: 'TOTAL_MISMATCH',
                field: 'totalAmount',
                backendCalculatedTotal: backendTotal,
                frontendProvidedTotal: frontendTotal,
                difference: Math.abs(backendTotal - frontendTotal),
                tolerance: tolerance
            });
        }
        
        // Use backend calculated total as source of truth
        const expectedTotal = backendTotal;

        // ============================================
        // B. VALIDATION FIX - Minimum Quantity Rules
        // ============================================
        // For Gold: minimum 0.15 grams
        // For Silver: minimum 10 grams
        if (finalType === 'gold' && quantityNum < 0.15) {
            console.error('[PURCHASE VALIDATION] Gold quantity below minimum:', quantityNum);
            return res.status(400).json({ 
                error: `Minimum quantity for Gold is 0.15 grams. Your order quantity is ${quantityNum.toFixed(2)} grams. Please increase your quantity.`,
                validationError: 'MIN_QUANTITY_GOLD',
                field: 'quantity',
                currentQuantity: quantityNum,
                minimumQuantity: 0.15
            });
        }

        if (finalType === 'silver' && quantityNum < 10) {
            console.error('[PURCHASE VALIDATION] Silver quantity below minimum:', quantityNum);
            return res.status(400).json({ 
                error: `Minimum quantity for Silver is 10 grams. Your order quantity is ${quantityNum.toFixed(2)} grams. Please increase your quantity.`,
                validationError: 'MIN_QUANTITY_SILVER',
                field: 'quantity',
                currentQuantity: quantityNum,
                minimumQuantity: 10
            });
        }

        // Get user from database
        const user = await User.findOne({ id: req.user.id });
        
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        let userPAN = user.pan;
        let userAadhaar = user.aadhaar;
        let kycVerified = user.kycVerified || false;

        // If user has stored KYC documents (verified or not), use them automatically
        if (user.pan && user.aadhaar) {
            // User has stored KYC, use stored documents
            userPAN = user.pan;
            userAadhaar = user.aadhaar;
            kycVerified = user.kycVerified || false;
            console.log('Using stored KYC for user:', user.email, 'Verified:', kycVerified);
            
            // If PAN/Aadhaar is provided in request, verify it matches stored KYC
            if (pan || aadhaar) {
                if (pan && user.pan.toUpperCase() !== pan.toUpperCase().trim()) {
                    return res.status(400).json({ error: 'PAN card number does not match your registered PAN. Using your stored PAN card number.' });
                }
                if (aadhaar && user.aadhaar !== aadhaar.trim()) {
                    return res.status(400).json({ error: 'Aadhaar card number does not match your registered Aadhaar. Using your stored Aadhaar card number.' });
                }
            }
        } else {
            // User doesn't have stored KYC, require them in request
            if (!pan || !aadhaar) {
                return res.status(400).json({ 
                    error: 'PAN and Aadhaar card numbers are required for purchase. Please provide your KYC documents.' 
                });
            }

            // Validate PAN
            if (!validatePAN(pan)) {
                return res.status(400).json({ error: 'Invalid PAN card number. Format: ABCDE1234F' });
            }

            // Validate Aadhaar
            if (!validateAadhaar(aadhaar)) {
                return res.status(400).json({ error: 'Invalid Aadhaar card number. Must be 12 digits and cannot start with 0 or 1' });
            }

            const normalizedPAN = pan.toUpperCase().trim();
            const normalizedAadhaar = aadhaar.trim();

            // If user already has stored KYC, verify it matches
            if (user.pan && user.pan.toUpperCase() !== normalizedPAN) {
                return res.status(400).json({ error: 'PAN card number does not match your registered PAN. Please use your registered PAN card number.' });
            }

            if (user.aadhaar && user.aadhaar !== normalizedAadhaar) {
                return res.status(400).json({ error: 'Aadhaar card number does not match your registered Aadhaar. Please use your registered Aadhaar card number.' });
            }

            // If user doesn't have stored KYC, check uniqueness before saving
            if (!user.pan || !user.aadhaar) {
                // Check if PAN is already used by another user
                const existingPAN = await User.findOne({ 
                    pan: normalizedPAN,
                    id: { $ne: req.user.id }
                });
                if (existingPAN) {
                    return res.status(400).json({ error: 'PAN card number already registered by another user. Please use a different PAN card number.' });
                }

                // Check if Aadhaar is already used by another user
                const existingAadhaar = await User.findOne({ 
                    aadhaar: normalizedAadhaar,
                    id: { $ne: req.user.id }
                });
                if (existingAadhaar) {
                    return res.status(400).json({ error: 'Aadhaar card number already registered by another user. Please use a different Aadhaar card number.' });
                }
            }

            // Save KYC to user profile if not already saved
            if (!user.pan || !user.aadhaar) {
                user.pan = normalizedPAN;
                user.aadhaar = normalizedAadhaar;
                user.kycVerified = false; // Will be verified by admin
                user.updatedAt = new Date();
                await user.save();
                console.log('Saved KYC to user profile:', user.email);
            }

            userPAN = normalizedPAN;
            userAadhaar = normalizedAadhaar;
            kycVerified = user.kycVerified || false;
        }

        // Check if user has KYC documents
        const hasKYCDocuments = (user.pan && user.aadhaar) || (userPAN && userAadhaar);
        
        // IMPORTANT: Verify KYC before allowing purchase
        // Only block if user has KYC documents but they're not verified
        if (hasKYCDocuments && !kycVerified) {
            // User has KYC documents but not verified - notify admin
            const adminUsers = await User.find({ role: 'admin' });
            
            if (adminUsers.length > 0) {
                for (const admin of adminUsers) {
                    await Notification.create({
                        id: generateId(),
                        userId: admin.id,
                        type: 'kyc',
                        title: 'KYC Verification Request',
                        message: `User ${user.name} (${user.email}) is trying to make a purchase but KYC is not verified. Please verify their KYC documents to allow purchases.`,
                        link: '/admin/kyc-verification'
                    });
                }
            }

            return res.status(403).json({ 
                error: 'KYC verification required. Your KYC documents are pending admin verification. A request has been sent to the admin. Please wait for verification approval before making purchases.',
                kycStatus: 'pending',
                kycVerified: false,
                validationError: 'KYC_NOT_VERIFIED'
            });
        }

        // Check if user doesn't have KYC documents at all
        if (!hasKYCDocuments) {
            return res.status(400).json({ 
                error: 'KYC documents (PAN and Aadhaar) are required to make purchases. Please provide your KYC documents first.',
                kycStatus: 'missing',
                kycVerified: false,
                validationError: 'KYC_MISSING'
            });
        }

        // ============================================
        // A. PAYLOAD SCHEMA ALIGNMENT - Coupon handling
        // Do NOT require couponCode - it's optional
        // ============================================
        // Process couponCode from request (already extracted above)
        let processedCouponCode = null;
        
        // Only process if couponCode was extracted and is valid
        if (couponCodeFromRequest !== null && couponCodeFromRequest !== undefined && typeof couponCodeFromRequest === 'string') {
            const trimmedCode = couponCodeFromRequest.trim();
            if (trimmedCode.length > 0) {
                processedCouponCode = trimmedCode.toUpperCase();
            }
        }
        
        console.log('[PURCHASE VALIDATION] Coupon handling:', {
            couponCodeInRequest: couponCodeFromRequest,
            processedCouponCode: processedCouponCode,
            willProcessCoupon: !!(processedCouponCode && processedCouponCode.length > 0)
        });
        
        let discountAmount = 0;
        let finalAmount = expectedTotal;
        let coupon = null;

        // CRITICAL: Only validate coupon if processedCouponCode is explicitly provided and non-empty
        // This ensures we skip ALL coupon checks when no coupon is applied
        if (processedCouponCode !== null && processedCouponCode !== undefined && typeof processedCouponCode === 'string' && processedCouponCode.length > 0) {
            // Validate coupon - First, get the coupon to check basic validity
            coupon = await Coupon.findOne({ code: processedCouponCode, isActive: true });
            
            if (!coupon) {
                return res.status(400).json({ error: 'Invalid coupon code' });
            }

            // Check if coupon is expired
            if (coupon.expiryDate && new Date(coupon.expiryDate) < new Date()) {
                return res.status(400).json({ error: 'Coupon has expired' });
            }

            // Check if coupon has reached max uses
            if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
                return res.status(400).json({ error: 'Coupon has reached maximum uses' });
            }

            // Check if coupon is assigned to this user (if assignedUsers array is not empty)
            if (coupon.assignedUsers && coupon.assignedUsers.length > 0) {
                if (!coupon.assignedUsers.includes(req.user.id)) {
                    return res.status(403).json({ error: 'This coupon is not available for your account' });
                }
            }

            // Check if coupon applies to this purchase type
            if (coupon.applicableType !== 'both' && coupon.applicableType !== finalType) {
                return res.status(400).json({ error: `This coupon is not valid for ${finalType} purchases` });
            }

            // CRITICAL: Check if user has already used this coupon - Check Purchase records (source of truth)
            // This is the most reliable check - if user has any purchase with this coupon, they can't use it again
            const existingPurchaseWithCoupon = await Purchase.findOne({
                userId: req.user.id,
                couponCode: processedCouponCode
            });

            if (existingPurchaseWithCoupon) {
                return res.status(400).json({ 
                    error: 'You have already used this coupon. Each coupon can only be used once per user.' 
                });
            }

            // Also check the coupon's usedByUsers array as a secondary check
            if (coupon.usedByUsers && Array.isArray(coupon.usedByUsers) && coupon.usedByUsers.includes(req.user.id)) {
                return res.status(400).json({ error: 'You have already used this coupon. Each coupon can only be used once per user.' });
            }

            // Calculate discount
            if (coupon.discountType === 'percentage') {
                discountAmount = Math.round((expectedTotal * coupon.discountValue / 100) * 100) / 100;
            } else if (coupon.discountType === 'fixed') {
                discountAmount = Math.round(coupon.discountValue * 100) / 100;
                // Ensure discount doesn't exceed total amount
                if (discountAmount > expectedTotal) {
                    discountAmount = expectedTotal;
                }
            }

            finalAmount = Math.round((expectedTotal - discountAmount) * 100) / 100;
            if (finalAmount < 0) finalAmount = 0;
        }

        // ORDER VALIDATION RULES - Backend enforced
        // Rule 1: Minimum Order Value - ₹2000 (check AFTER coupon discount)
        // The final amount after discount must be at least ₹2000
        if (finalAmount < 2000) {
            return res.status(400).json({ 
                error: `Minimum order value is ₹2000. Your order amount is ₹${finalAmount.toFixed(2)}. Please increase your order amount.`,
                validationError: 'MIN_ORDER_VALUE',
                field: 'finalAmount',
                currentAmount: finalAmount,
                minimumAmount: 2000
            });
        }

        // ============================================
        // Final coupon code normalization for database
        // ============================================
        // Use processedCouponCode (already normalized) or null
        const normalizedCouponCode = processedCouponCode;

        let purchase;
        try {
            // Prepare purchase data - CRITICAL: Do NOT include couponCode field at all if null
            // MongoDB sparse unique index treats multiple nulls as duplicates, so we must omit the field entirely
            const purchaseData = {
                id: generateId(),
                userId: req.user.id,
                type: finalType,
                purity: finalPurity,
                quantity: quantityNum,
                pricePerGram: pricePerGramNum,
                totalAmount: expectedTotal, // Original amount before discount
                discountAmount: discountAmount,
                finalAmount: finalAmount, // Final amount after discount
                pan: userPAN,
                aadhaar: userAadhaar,
                kycVerified: kycVerified,
                status: 'pending'
            };
            
            // CRITICAL FIX: Only add couponCode field if it's a valid non-empty string
            // Do NOT set couponCode to null or undefined - omit the field entirely
            // This prevents MongoDB sparse unique index from treating multiple nulls as duplicates
            if (normalizedCouponCode !== null && 
                normalizedCouponCode !== undefined && 
                typeof normalizedCouponCode === 'string' && 
                normalizedCouponCode.trim().length > 0) {
                purchaseData.couponCode = normalizedCouponCode.trim().toUpperCase();
            }
            // If no coupon, couponCode field is NOT added to purchaseData at all
            
            // AGGRESSIVE: Explicitly remove couponCode if it's null/undefined/empty
            if ('couponCode' in purchaseData && (!purchaseData.couponCode || purchaseData.couponCode === null || purchaseData.couponCode === undefined || purchaseData.couponCode === '')) {
                delete purchaseData.couponCode;
            }
            
            // FINAL CHECK: Convert to plain object and ensure couponCode is completely removed if invalid
            // This prevents Mongoose from adding default null values
            const plainPurchaseData = JSON.parse(JSON.stringify(purchaseData));
            if (!plainPurchaseData.couponCode || plainPurchaseData.couponCode === null || plainPurchaseData.couponCode === undefined || plainPurchaseData.couponCode === '') {
                delete plainPurchaseData.couponCode;
            }
            
            console.log('[PURCHASE CREATION] Purchase data before save:', {
                ...plainPurchaseData,
                hasCouponCode: 'couponCode' in plainPurchaseData,
                couponCodeValue: plainPurchaseData.couponCode || 'NOT SET',
                allKeys: Object.keys(plainPurchaseData)
            });
            
            // Use new Purchase() and save() with plain object to avoid Mongoose defaults
            // This ensures Mongoose doesn't add default null values for couponCode
            purchase = new Purchase(plainPurchaseData);
            // Explicitly ensure couponCode is undefined (not null) if not set
            if (!purchase.couponCode || purchase.couponCode === null || purchase.couponCode === '') {
                purchase.couponCode = undefined;
            }
            await purchase.save();
        } catch (createError) {
            // Log the error for debugging
            console.error('[PURCHASE ERROR] Purchase creation failed:', {
                error: createError.message,
                errorCode: createError.code,
                errorName: createError.name,
                stack: createError.stack,
                purchaseData: { type: finalType, purity: finalPurity, quantity: quantityNum, userId: req.user.id, hasCoupon: !!normalizedCouponCode }
            });
            
            // Check if error is due to duplicate coupon (unique constraint violation)
            if (createError.code === 11000 || createError.message.includes('duplicate') || createError.message.includes('unique')) {
                console.error('[PURCHASE ERROR] Duplicate key error detected:', {
                    errorMessage: createError.message,
                    normalizedCouponCode: normalizedCouponCode,
                    hasCouponCode: normalizedCouponCode !== null && normalizedCouponCode !== undefined && normalizedCouponCode.length > 0,
                    purchaseDataHasCouponCode: 'couponCode' in purchaseData,
                    purchaseDataKeys: Object.keys(purchaseData)
                });
                
                // Only return coupon error if couponCode was actually provided and used
                if (normalizedCouponCode !== null && 
                    normalizedCouponCode !== undefined && 
                    typeof normalizedCouponCode === 'string' && 
                    normalizedCouponCode.length > 0) {
                    return res.status(400).json({ 
                        error: 'You have already used this coupon. Each coupon can only be used once per user.',
                        validationError: 'COUPON_ALREADY_USED'
                    });
                }
                
                // If no coupon was provided but we got a unique constraint error on couponCode: null
                // This means there's an existing document with couponCode: null OR the index needs to be recreated
                if (createError.message.includes('couponCode: null') || createError.message.includes('couponCode: null')) {
                    console.error('[PURCHASE ERROR] CRITICAL: Duplicate key error with null couponCode.');
                    console.error('[PURCHASE ERROR] This usually means:');
                    console.error('[PURCHASE ERROR] 1. There are existing purchases with couponCode: null in the database');
                    console.error('[PURCHASE ERROR] 2. The MongoDB index needs to be dropped and recreated with partial filter');
                    console.error('[PURCHASE ERROR] Attempting to clean up and retry...');
                    
                    // Try to unset couponCode from existing purchases for this user and retry
                    try {
                        // Remove couponCode field from existing purchases where it's null
                        await Purchase.updateMany(
                            { userId: req.user.id, couponCode: null },
                            { $unset: { couponCode: "" } }
                        );
                        console.log('[PURCHASE ERROR] Cleaned up null couponCode values, retrying purchase creation...');
                        
                        // Retry purchase creation - ensure couponCode is NOT in purchaseData
                        const retryPurchaseData = { ...purchaseData };
                        delete retryPurchaseData.couponCode; // Explicitly remove it
                        purchase = new Purchase(retryPurchaseData);
                        await purchase.save();
                        console.log('[PURCHASE ERROR] Purchase created successfully after cleanup!');
                        // Continue with rest of purchase flow (payment creation, notifications, etc.)
                    } catch (retryError) {
                        console.error('[PURCHASE ERROR] Retry after cleanup also failed:', retryError.message);
                        return res.status(500).json({ 
                            error: 'Purchase creation failed due to database constraint. Please contact support.',
                            validationError: 'DATABASE_CONSTRAINT_ERROR',
                            details: process.env.NODE_ENV === 'development' ? 'Index conflict with null couponCode values. Database index may need manual recreation.' : undefined
                        });
                    }
                } else {
                    // Generic duplicate key error
                    return res.status(400).json({ 
                        error: `Purchase creation failed: ${createError.message}. Please try again or contact support.`,
                        validationError: 'DATABASE_CONSTRAINT',
                        details: process.env.NODE_ENV === 'development' ? createError.message : undefined
                    });
                }
            }
            
            // Check for validation errors from Mongoose
            if (createError.name === 'ValidationError') {
                const errors = createError.errors || {};
                const validationErrors = Object.values(errors).map((err) => err.message).join(', ');
                return res.status(400).json({ 
                    error: `Validation failed: ${validationErrors}`,
                    validationError: 'VALIDATION_ERROR',
                    details: process.env.NODE_ENV === 'development' ? createError.message : undefined
                });
            }
            
            // Return the exact error message
            return res.status(400).json({ 
                error: createError.message || 'Purchase creation failed. Please try again or contact support.',
                validationError: 'UNKNOWN_ERROR',
                details: process.env.NODE_ENV === 'development' ? createError.stack : undefined
            });
        }

        // Create payment record - use finalAmount (after discount) for consistency
        await Payment.create({
            id: generateId(),
            purchaseId: purchase.id,
            userId: req.user.id,
            amount: finalAmount, // Use final amount after discount
            status: 'pending'
        });

        // CRITICAL: Mark coupon as used ONLY after purchase is successfully created
        // Since we're checking Purchase records as source of truth, this is mainly for tracking
        // Only mark as used if coupon was actually applied
        if (coupon !== null && normalizedCouponCode !== null && normalizedCouponCode !== undefined && normalizedCouponCode.length > 0) {
            try {
                // Simple update - add user to usedByUsers if not already there
                // We already checked Purchase records above, so this should always succeed
                // But use $addToSet to prevent duplicates just in case
                await Coupon.updateOne(
                    { code: normalizedCouponCode },
                    {
                        $inc: { usedCount: 1 },
                        $addToSet: { usedByUsers: req.user.id } // Only add if not already present
                    }
                );
                console.log(`✅ Coupon ${normalizedCouponCode} marked as used by user ${req.user.id}`);
            } catch (error) {
                console.error(`❌ Error updating coupon ${normalizedCouponCode}:`, error);
                // Don't fail the purchase - Purchase record is the source of truth
                // The coupon update is just for tracking/statistics
            }
        }

        // Create notification for user - use finalAmount
        const notificationMessage = discountAmount > 0 
            ? `Your purchase of ${quantityNum}g ${type} (${purity}) for ₹${finalAmount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})} has been created successfully. Discount: ₹${discountAmount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`
            : `Your purchase of ${quantityNum}g ${type} (${purity}) for ₹${finalAmount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})} has been created successfully.`;
        
        await Notification.create({
            id: generateId(),
            userId: req.user.id,
            type: 'purchase',
            title: 'Purchase Created',
            message: notificationMessage,
            link: '/dashboard/purchases'
        });

        // Notify all admins about the new purchase
        const adminUsers = await User.find({ role: 'admin' });
        if (adminUsers.length > 0) {
            const adminNotificationMessage = discountAmount > 0
                ? `New purchase: ${user.name} (${user.email}) purchased ${quantityNum}g ${finalType} (${finalPurity}) for ₹${finalAmount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}. Discount applied: ₹${discountAmount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`
                : `New purchase: ${user.name} (${user.email}) purchased ${quantityNum}g ${finalType} (${finalPurity}) for ₹${finalAmount.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
            
            for (const admin of adminUsers) {
                await Notification.create({
                    id: generateId(),
                    userId: admin.id,
                    type: 'purchase',
                    title: 'New Purchase',
                    message: adminNotificationMessage,
                    link: '/admin/purchases'
                });
            }
            console.log(`✅ Sent purchase notification to ${adminUsers.length} admin(s)`);
        }

        console.log('[PURCHASE SUCCESS] Purchase created:', {
            purchaseId: purchase.id,
            userId: req.user.id,
            type: finalType,
            purity: finalPurity,
            quantity: quantityNum,
            finalAmount
        });
        
        res.status(201).json({ 
            success: true,
            message: 'Purchase created successfully', 
            purchase 
        });
    } catch (error) {
        // ============================================
        // COMPREHENSIVE ERROR HANDLING & LOGGING
        // ============================================
        console.error('[PURCHASE ERROR] ============================================');
        console.error('[PURCHASE ERROR] Error caught:', {
            message: error.message,
            name: error.name,
            code: error.code,
            stack: error.stack,
            userId: req.user?.id,
            requestBody: {
                type: req.body?.type,
                purity: req.body?.purity,
                quantity: req.body?.quantity,
                pricePerGram: req.body?.pricePerGram,
                totalAmount: req.body?.totalAmount,
                hasCouponCode: 'couponCode' in req.body,
                couponCodeValue: req.body?.couponCode
            },
            validationError: error.validationError,
            statusCode: error.statusCode || error.status
        });
        console.error('[PURCHASE ERROR] ============================================');
        
        // If error already has a status code (from validation), use it
        if (error.statusCode || error.status) {
            const statusCode = error.statusCode || error.status;
            const errorResponse = {
                error: error.message || 'Purchase validation failed',
                validationError: error.validationError || 'VALIDATION_ERROR',
                ...(error.missingFields && { missingFields: error.missingFields }),
                ...(error.details && { details: error.details })
            };
            console.error('[PURCHASE ERROR] Returning validation error:', JSON.stringify(errorResponse, null, 2));
            return res.status(statusCode).json(errorResponse);
        }
        
        // Return the exact error message to frontend
        const errorMessage = error.message || 'Purchase creation failed. Please try again or contact support.';
        const statusCode = 500;
        const errorResponse = { 
            error: errorMessage,
            validationError: error.validationError || 'UNKNOWN_ERROR',
            details: process.env.NODE_ENV === 'development' ? error.stack : undefined
        };
        console.error('[PURCHASE ERROR] Returning generic error:', JSON.stringify(errorResponse, null, 2));
        res.status(statusCode).json(errorResponse);
    }
});

// Get user purchases (portfolio)
app.get('/api/purchases', authenticateToken, async (req, res) => {
    try {
        console.log('📦 Fetching purchases for user:', req.user.id, req.user.email);
        const purchases = await Purchase.find({ userId: req.user.id }).sort({ createdAt: -1 });
        console.log(`✅ Found ${purchases.length} purchases for user ${req.user.id}`);
        
        if (purchases.length === 0) {
            console.log('⚠️ No purchases found in database for this user');
            // Check if there are any purchases at all
            const totalPurchases = await Purchase.countDocuments();
            console.log(`📊 Total purchases in database: ${totalPurchases}`);
        } else {
            console.log('📋 Purchase details:', purchases.map(p => ({
                id: p.id,
                type: p.type,
                quantity: p.quantity,
                status: p.status,
                createdAt: p.createdAt
            })));
        }
        
        res.json(purchases);
    } catch (error) {
        console.error('❌ Error fetching purchases:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get all purchases (admin)
app.get('/api/admin/purchases', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }
        const purchases = await Purchase.find().sort({ createdAt: -1 });
        res.json(purchases);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update purchase status (admin)
app.put('/api/admin/purchases/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { status } = req.body;
        const purchase = await Purchase.findOne({ id: req.params.id });
        
        if (!purchase) {
            return res.status(404).json({ error: 'Purchase not found' });
        }

        const oldStatus = purchase.status;
        purchase.status = status;
        purchase.updatedAt = new Date();
        await purchase.save();
        
        // Create notification when status changes
        if (oldStatus !== status) {
            let notificationTitle = '';
            let notificationMessage = '';
            
            if (status === 'paid') {
                notificationTitle = 'Payment Confirmed';
                notificationMessage = `Your payment of ₹${purchase.totalAmount.toLocaleString()} for ${purchase.quantity}g ${purchase.type} (${purchase.purity}) has been confirmed.`;
            } else if (status === 'delivered') {
                notificationTitle = 'Order Delivered';
                notificationMessage = `Your order of ${purchase.quantity}g ${purchase.type} (${purchase.purity}) has been delivered successfully.`;
            }
            
            if (notificationTitle) {
                await Notification.create({
                    id: generateId(),
                    userId: purchase.userId,
                    type: status === 'paid' ? 'payment' : 'delivery',
                    title: notificationTitle,
                    message: notificationMessage,
                    link: '/dashboard/purchases'
                });
            }
        }

        res.json({ message: 'Purchase status updated', purchase });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get payments
app.get('/api/payments', authenticateToken, async (req, res) => {
    try {
        console.log('💳 Fetching payments for user:', req.user.id, req.user.email);
        const payments = await Payment.find({ userId: req.user.id }).sort({ createdAt: -1 });
        console.log(`✅ Found ${payments.length} payments for user ${req.user.id}`);
        
        if (payments.length === 0) {
            console.log('⚠️ No payments found in database for this user');
            // Check if there are any payments at all
            const totalPayments = await Payment.countDocuments();
            console.log(`📊 Total payments in database: ${totalPayments}`);
        } else {
            console.log('📋 Payment details:', payments.map(p => ({
                id: p.id,
                amount: p.amount,
                status: p.status,
                purchaseId: p.purchaseId,
                createdAt: p.createdAt
            })));
        }
        
        res.json(payments);
    } catch (error) {
        console.error('❌ Error fetching payments:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get all payments (admin)
app.get('/api/admin/payments', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }
        const payments = await Payment.find().sort({ createdAt: -1 });
        res.json(payments);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Update payment status
app.put('/api/payments/:id', authenticateToken, async (req, res) => {
    try {
        const { status } = req.body;
        const payment = await Payment.findOne({ id: req.params.id });

        if (!payment) {
            return res.status(404).json({ error: 'Payment not found' });
        }

        if (req.user.role !== 'admin' && payment.userId !== req.user.id) {
            return res.status(403).json({ error: 'Unauthorized' });
        }

        payment.status = status;
        payment.updatedAt = new Date();
        await payment.save();

        // Update purchase status if payment is completed
        if (status === 'completed') {
            await Purchase.findOneAndUpdate(
                { id: payment.purchaseId },
                { status: 'paid', updatedAt: new Date() }
            );
        }

        res.json({ message: 'Payment status updated', payment });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==================== REFUND ENDPOINTS ====================

// Helper function to fetch current prices (reusable)
// Internal function to fetch current prices for refund calculations
// Uses the same logic as /api/prices endpoint but returns prices directly
async function fetchCurrentPrices() {
    try {
        const TICKERMARKET_TOKEN = process.env.TICKERMARKET_TOKEN || '';
        const GRAMS_PER_KG = 1000;
        const GOLD_24K_PURITY = 0.999;
        const GOLD_22K_PURITY = 0.916;
        const GOLD_PREMIUM = 1.025;
        const SILVER_PREMIUM = 1.03;

        let prices = null;

        // Method 1: Try TickerMarket MCX API
        if (TICKERMARKET_TOKEN) {
            try {
                const mcxData = await fetchTickerMarketMCX(TICKERMARKET_TOKEN);
                
                if (mcxData && mcxData.McxComList && mcxData.McxComList.item) {
                    const items = Array.isArray(mcxData.McxComList.item) 
                        ? mcxData.McxComList.item 
                        : [mcxData.McxComList.item];
                    
                    let goldItem = null;
                    let silverItem = null;
                    
                    for (const item of items) {
                        const indexName = (item.IndexName || '').toUpperCase();
                        const instrument = (item.Instrument || '').toUpperCase();
                        const tpilCode = item.TPILCode || '';
                        
                        if (!goldItem && (
                            indexName.includes('GOLD') || 
                            instrument.includes('GOLD') ||
                            (tpilCode >= 4944 && tpilCode <= 4950)
                        )) {
                            goldItem = item;
                        }
                        
                        if (!silverItem && (
                            indexName.includes('SILVER') || 
                            instrument.includes('SILVER') ||
                            (tpilCode >= 4951 && tpilCode <= 4960)
                        )) {
                            silverItem = item;
                        }
                    }
                    
                    if (!goldItem && items.length > 0) goldItem = items[0];
                    if (!silverItem && items.length > 1) silverItem = items[1];
                    
                    if (goldItem && goldItem.CurrentIndexValue) {
                        const rawGoldValue = parseFloat(goldItem.CurrentIndexValue);
                        let goldPricePerGram = 0;
                        
                        if (rawGoldValue > 500000) {
                            goldPricePerGram = rawGoldValue / GRAMS_PER_KG;
                        } else if (rawGoldValue >= 50000) {
                            goldPricePerGram = rawGoldValue / 10;
                        } else if (rawGoldValue >= 5000) {
                            goldPricePerGram = rawGoldValue;
                        } else {
                            goldPricePerGram = rawGoldValue / 10;
                        }
                        
                        const goldPricePerGramWithPremium = goldPricePerGram * GOLD_PREMIUM;
                        
                        let silverPricePerGram = 0;
                        if (silverItem && silverItem.CurrentIndexValue) {
                            const rawSilverValue = parseFloat(silverItem.CurrentIndexValue);
                            if (rawSilverValue > 50000) {
                                silverPricePerGram = (rawSilverValue / GRAMS_PER_KG) * SILVER_PREMIUM;
                            } else if (rawSilverValue >= 5000) {
                                silverPricePerGram = (rawSilverValue / 10) * SILVER_PREMIUM;
                            } else {
                                silverPricePerGram = rawSilverValue * SILVER_PREMIUM;
                            }
                        } else {
                            silverPricePerGram = (goldPricePerGram / 80) * SILVER_PREMIUM;
                        }
                        
                        prices = {
                            gold24k: Math.round((goldPricePerGramWithPremium * GOLD_24K_PURITY) * 100) / 100,
                            gold22k: Math.round((goldPricePerGramWithPremium * GOLD_22K_PURITY) * 100) / 100,
                            silver: Math.round(silverPricePerGram * 100) / 100
                        };
                    }
                }
            } catch (e) {
                console.log(`Refund price fetch - TickerMarket API failed: ${e.message}`);
            }
        }

        // Method 2: Fallback to exchange rate API
        if (!prices) {
            try {
                const exchangeData = await fetchURL('https://api.exchangerate-api.com/v4/latest/USD');
                if (exchangeData && exchangeData.rates && exchangeData.rates.INR) {
                    const usdToInr = exchangeData.rates.INR;
                    const goldPricePerOunceUSD = 2000;
                    const GRAMS_PER_OUNCE = 31.1035;
                    const goldPricePerGramINR = (goldPricePerOunceUSD * usdToInr) / GRAMS_PER_OUNCE;
                    const goldPricePerGramINRWithPremium = goldPricePerGramINR * GOLD_PREMIUM;
                    const silverPricePerGramINR = (goldPricePerGramINR / 80) * SILVER_PREMIUM;
                    
                    prices = {
                        gold24k: Math.round((goldPricePerGramINRWithPremium * GOLD_24K_PURITY) * 100) / 100,
                        gold22k: Math.round((goldPricePerGramINRWithPremium * GOLD_22K_PURITY) * 100) / 100,
                        silver: Math.round(silverPricePerGramINR * 100) / 100
                    };
                }
            } catch (e) {
                console.log('Refund price fetch - Fallback API failed:', e.message);
            }
        }

        // Method 3: Final fallback with static prices
        if (!prices) {
            prices = {
                gold24k: 12742.00,
                gold22k: 11685.47,
                silver: 150.56
            };
        }

        return prices;
    } catch (error) {
        console.error('Error fetching prices for refund calculation:', error);
        // Return fallback prices
        return {
            gold24k: 12742.00,
            gold22k: 11685.47,
            silver: 150.56
        };
    }
}

// Helper function to calculate refund amount
async function calculateRefundAmount(purchase, currentPrices) {
    // Edge case: Validate purchase exists and has required fields
    if (!purchase || !purchase.createdAt || !purchase.type || !purchase.quantity || !purchase.finalAmount) {
        throw new Error('Invalid purchase data for refund calculation');
    }

    // Edge case: Validate current prices
    if (!currentPrices || !currentPrices.gold24k || !currentPrices.gold22k || !currentPrices.silver) {
        throw new Error('Invalid current prices for refund calculation');
    }

    const now = new Date();
    const purchaseTime = new Date(purchase.createdAt);
    
    // Edge case: Handle invalid dates
    if (isNaN(purchaseTime.getTime())) {
        throw new Error('Invalid purchase timestamp');
    }
    
    const hoursSincePurchase = (now - purchaseTime) / (1000 * 60 * 60);
    const isWithin24Hours = hoursSincePurchase <= 24;

    // Get current market price based on metal type and purity
    let currentPricePerGram = 0;
    if (purchase.type === 'gold') {
        currentPricePerGram = purchase.purity === '24k' ? currentPrices.gold24k : currentPrices.gold22k;
    } else if (purchase.type === 'silver') {
        currentPricePerGram = currentPrices.silver;
    } else {
        throw new Error(`Invalid metal type: ${purchase.type}`);
    }

    // Edge case: Validate price per gram
    if (!currentPricePerGram || currentPricePerGram <= 0) {
        throw new Error('Invalid current market price');
    }

    const originalPricePerGram = purchase.pricePerGram || 0;
    const originalAmount = purchase.finalAmount || 0;
    const quantity = purchase.quantity || 0;

    // Edge case: Validate quantity and amounts
    if (quantity <= 0) {
        throw new Error('Invalid purchase quantity');
    }
    if (originalAmount <= 0) {
        throw new Error('Invalid purchase amount');
    }
    if (originalPricePerGram <= 0) {
        throw new Error('Invalid original price per gram');
    }

    let calculatedRefundAmount = 0;
    let deductions = {
        marketPriceVariation: 0,
        governmentTaxes: 0,
        handlingCharges: 0,
        total: 0
    };

    if (isWithin24Hours) {
        // Full refund within 24 hours
        calculatedRefundAmount = originalAmount;
    } else {
        // Calculate based on current market price
        const currentMarketValue = quantity * currentPricePerGram;
        
        // Calculate market price variation (difference between original and current)
        const priceDifference = (currentPricePerGram - originalPricePerGram) * quantity;
        
        // If current price is lower, customer bears the loss
        // If current price is higher, customer gets the gain
        const marketPriceVariation = priceDifference < 0 ? Math.abs(priceDifference) : 0;
        
        // Government taxes (GST) - typically 3% on precious metals
        const governmentTaxes = currentMarketValue * 0.03;
        
        // Payment gateway/handling charges - typically 1-2%
        const handlingCharges = currentMarketValue * 0.02;
        
        deductions = {
            marketPriceVariation: Math.round(marketPriceVariation * 100) / 100,
            governmentTaxes: Math.round(governmentTaxes * 100) / 100,
            handlingCharges: Math.round(handlingCharges * 100) / 100,
            total: Math.round((marketPriceVariation + governmentTaxes + handlingCharges) * 100) / 100
        };
        
        // Refund amount = current market value - deductions
        calculatedRefundAmount = Math.max(0, currentMarketValue - deductions.total);
    }

    return {
        isWithin24Hours,
        originalAmount,
        currentMarketPrice: currentPricePerGram,
        calculatedRefundAmount: Math.round(calculatedRefundAmount * 100) / 100,
        deductions,
        hoursSincePurchase: Math.round(hoursSincePurchase * 100) / 100
    };
}

// Calculate refund eligibility and amount (read-only, for display)
app.get('/api/refunds/calculate/:purchaseId', authenticateToken, async (req, res) => {
    try {
        const { purchaseId } = req.params;
        
        const purchase = await Purchase.findOne({ id: purchaseId, userId: req.user.id });
        
        if (!purchase) {
            return res.status(404).json({ error: 'Purchase not found' });
        }

        // Only allow refund calculation for paid purchases
        if (purchase.status !== 'paid') {
            return res.status(400).json({ 
                error: 'Refunds can only be calculated for paid purchases',
                eligible: false 
            });
        }

        // Check if refund already exists
        const existingRefund = await RefundRequest.findOne({ 
            purchaseId: purchaseId,
            status: { $in: ['pending', 'approved', 'processed'] }
        });

        if (existingRefund) {
            return res.status(400).json({ 
                error: 'A refund request already exists for this purchase',
                existingRefund: {
                    id: existingRefund.id,
                    status: existingRefund.status,
                    calculatedRefundAmount: existingRefund.calculatedRefundAmount
                }
            });
        }

        // Fetch current market prices
        const currentPrices = await fetchCurrentPrices();

        // Calculate refund amount
        const refundCalculation = await calculateRefundAmount(purchase, currentPrices);

        // Get payment method
        const payment = await Payment.findOne({ purchaseId: purchaseId, userId: req.user.id });
        const paymentMethod = payment ? payment.paymentMethod : 'upi';

        res.json({
            eligible: true,
            purchase: {
                id: purchase.id,
                type: purchase.type,
                purity: purchase.purity,
                quantity: purchase.quantity,
                originalPricePerGram: purchase.pricePerGram,
                originalAmount: purchase.finalAmount,
                purchaseDate: purchase.createdAt
            },
            refundCalculation,
            originalPaymentMethod: paymentMethod,
            message: refundCalculation.isWithin24Hours 
                ? 'Full refund eligible within 24 hours' 
                : 'Refund will be calculated based on current market price'
        });
    } catch (error) {
        console.error('Error calculating refund:', error);
        res.status(500).json({ error: error.message });
    }
});

// Submit refund request (via support channels only - no direct UI trigger)
app.post('/api/refunds/request', authenticateToken, async (req, res) => {
    try {
        const { purchaseId, supportChannel, supportReference } = req.body;

        if (!purchaseId || !supportChannel) {
            return res.status(400).json({ 
                error: 'Purchase ID and support channel are required' 
            });
        }

        const purchase = await Purchase.findOne({ id: purchaseId, userId: req.user.id });
        
        if (!purchase) {
            return res.status(404).json({ error: 'Purchase not found' });
        }

        // Edge case: Only allow refunds for paid purchases
        if (purchase.status !== 'paid') {
            return res.status(400).json({ 
                error: `Refunds can only be requested for paid purchases. Current status: ${purchase.status}` 
            });
        }

        // Edge case: Prevent refund if purchase is already refunded
        if (purchase.status === 'refunded') {
            return res.status(400).json({ 
                error: 'This purchase has already been refunded' 
            });
        }

        // Edge case: Prevent refund if purchase is delivered
        if (purchase.status === 'delivered') {
            return res.status(400).json({ 
                error: 'Refunds cannot be requested for delivered purchases' 
            });
        }

        // Check if refund request already exists
        const existingRefund = await RefundRequest.findOne({ 
            purchaseId: purchaseId,
            status: { $in: ['pending', 'approved'] }
        });

        if (existingRefund) {
            return res.status(400).json({ 
                error: 'A refund request already exists for this purchase',
                refundRequestId: existingRefund.id,
                status: existingRefund.status
            });
        }

        // Fetch current market prices
        const currentPrices = await fetchCurrentPrices();

        // Calculate refund amount
        const refundCalculation = await calculateRefundAmount(purchase, currentPrices);

        // Get payment method
        const payment = await Payment.findOne({ purchaseId: purchaseId, userId: req.user.id });
        const paymentMethod = payment ? payment.paymentMethod : 'upi';

        // Create refund request
        const refundRequest = await RefundRequest.create({
            id: generateId(),
            purchaseId: purchase.id,
            userId: req.user.id,
            status: 'pending',
            isWithin24Hours: refundCalculation.isWithin24Hours,
            originalAmount: refundCalculation.originalAmount,
            currentMarketPrice: refundCalculation.currentMarketPrice,
            calculatedRefundAmount: refundCalculation.calculatedRefundAmount,
            deductions: refundCalculation.deductions,
            metalType: purchase.type,
            purity: purchase.purity,
            quantity: purchase.quantity,
            purchaseTimestamp: purchase.createdAt,
            requestTimestamp: new Date(),
            supportChannel: supportChannel,
            supportReference: supportReference || '',
            originalPaymentMethod: paymentMethod
        });

        // Create notification
        await Notification.create({
            id: generateId(),
            userId: req.user.id,
            type: 'refund',
            title: 'Refund Request Submitted',
            message: `Your refund request for purchase ${purchase.id} has been submitted and is under review.`,
            link: '/dashboard/purchases'
        });

        res.json({
            message: 'Refund request submitted successfully',
            refundRequest: {
                id: refundRequest.id,
                status: refundRequest.status,
                calculatedRefundAmount: refundRequest.calculatedRefundAmount,
                isWithin24Hours: refundRequest.isWithin24Hours
            }
        });
    } catch (error) {
        console.error('Error submitting refund request:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get user's refund requests
app.get('/api/refunds', authenticateToken, async (req, res) => {
    try {
        const refundRequests = await RefundRequest.find({ userId: req.user.id })
            .sort({ createdAt: -1 })
            .lean();

        res.json(refundRequests);
    } catch (error) {
        console.error('Error fetching refund requests:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get refund request details
app.get('/api/refunds/:id', authenticateToken, async (req, res) => {
    try {
        const refundRequest = await RefundRequest.findOne({ 
            id: req.params.id,
            userId: req.user.id 
        });

        if (!refundRequest) {
            return res.status(404).json({ error: 'Refund request not found' });
        }

        res.json(refundRequest);
    } catch (error) {
        console.error('Error fetching refund request:', error);
        res.status(500).json({ error: error.message });
    }
});

// Admin: Get all refund requests
app.get('/api/admin/refunds', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const refundRequests = await RefundRequest.find()
            .sort({ createdAt: -1 })
            .lean();

        res.json(refundRequests);
    } catch (error) {
        console.error('Error fetching refund requests:', error);
        res.status(500).json({ error: error.message });
    }
});

// Admin: Process refund (approve and process payment)
app.post('/api/admin/refunds/:id/process', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { refundTransactionId, adminNotes } = req.body;
        const refundRequest = await RefundRequest.findOne({ id: req.params.id });

        if (!refundRequest) {
            return res.status(404).json({ error: 'Refund request not found' });
        }

        if (refundRequest.status !== 'pending' && refundRequest.status !== 'approved') {
            return res.status(400).json({ 
                error: `Cannot process refund request with status: ${refundRequest.status}` 
            });
        }

        // Update refund request status
        refundRequest.status = 'processed';
        refundRequest.processedAt = new Date();
        if (refundTransactionId) {
            refundRequest.refundTransactionId = refundTransactionId;
        }
        if (adminNotes) {
            refundRequest.adminNotes = adminNotes;
        }
        await refundRequest.save();

        // Update payment status
        const payment = await Payment.findOne({ purchaseId: refundRequest.purchaseId });
        if (payment) {
            payment.status = 'refunded';
            payment.updatedAt = new Date();
            await payment.save();
        }

        // Update purchase status to refunded
        await Purchase.findOneAndUpdate(
            { id: refundRequest.purchaseId },
            { status: 'refunded', updatedAt: new Date() }
        );

        // Create notification for user
        await Notification.create({
            id: generateId(),
            userId: refundRequest.userId,
            type: 'refund',
            title: 'Refund Processed',
            message: `Your refund of ₹${refundRequest.calculatedRefundAmount.toLocaleString()} has been processed and will be credited to your original payment method.`,
            link: '/dashboard/purchases'
        });

        res.json({
            message: 'Refund processed successfully',
            refundRequest: refundRequest
        });
    } catch (error) {
        console.error('Error processing refund:', error);
        res.status(500).json({ error: error.message });
    }
});

// Admin: Approve refund request
app.post('/api/admin/refunds/:id/approve', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { adminNotes } = req.body;
        const refundRequest = await RefundRequest.findOne({ id: req.params.id });

        if (!refundRequest) {
            return res.status(404).json({ error: 'Refund request not found' });
        }

        if (refundRequest.status !== 'pending') {
            return res.status(400).json({ 
                error: `Cannot approve refund request with status: ${refundRequest.status}` 
            });
        }

        refundRequest.status = 'approved';
        if (adminNotes) {
            refundRequest.adminNotes = adminNotes;
        }
        await refundRequest.save();

        // Create notification for user
        await Notification.create({
            id: generateId(),
            userId: refundRequest.userId,
            type: 'refund',
            title: 'Refund Request Approved',
            message: `Your refund request has been approved. Refund amount: ₹${refundRequest.calculatedRefundAmount.toLocaleString()}`,
            link: '/dashboard/purchases'
        });

        res.json({
            message: 'Refund request approved',
            refundRequest: refundRequest
        });
    } catch (error) {
        console.error('Error approving refund:', error);
        res.status(500).json({ error: error.message });
    }
});

// Admin: Reject refund request
app.post('/api/admin/refunds/:id/reject', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { adminNotes } = req.body;
        const refundRequest = await RefundRequest.findOne({ id: req.params.id });

        if (!refundRequest) {
            return res.status(404).json({ error: 'Refund request not found' });
        }

        if (refundRequest.status !== 'pending') {
            return res.status(400).json({ 
                error: `Cannot reject refund request with status: ${refundRequest.status}` 
            });
        }

        refundRequest.status = 'rejected';
        if (adminNotes) {
            refundRequest.adminNotes = adminNotes;
        }
        await refundRequest.save();

        // Create notification for user
        await Notification.create({
            id: generateId(),
            userId: refundRequest.userId,
            type: 'refund',
            title: 'Refund Request Rejected',
            message: `Your refund request has been rejected. ${adminNotes ? 'Reason: ' + adminNotes : ''}`,
            link: '/dashboard/purchases'
        });

        res.json({
            message: 'Refund request rejected',
            refundRequest: refundRequest
        });
    } catch (error) {
        console.error('Error rejecting refund:', error);
        res.status(500).json({ error: error.message });
    }
});

// Generate OTP for delivery
app.post('/api/delivery/otp', authenticateToken, async (req, res) => {
    try {
        const { purchaseId } = req.body;
        
        const purchase = await Purchase.findOne({ id: purchaseId, userId: req.user.id });

        if (!purchase) {
            return res.status(404).json({ error: 'Purchase not found' });
        }

        if (purchase.status !== 'paid') {
            return res.status(400).json({ error: 'Purchase must be paid before delivery' });
        }

        const otp = generateOTP();
        await OTPStore.findOneAndUpdate(
            { key: purchaseId },
            {
                key: purchaseId,
                otp,
                purpose: 'delivery',
                expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes
                verified: false
            },
            { upsert: true, new: true }
        );

        // In production, send via SMS or email
        console.log(`OTP for purchase ${purchaseId}: ${otp}`);

        res.json({ message: 'OTP generated successfully', otp: otp }); // Remove otp in production
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Verify OTP and complete delivery
app.post('/api/delivery/verify', authenticateToken, async (req, res) => {
    try {
        const { purchaseId, otp } = req.body;

        const storedOTP = await OTPStore.findOne({ key: purchaseId });

        if (!storedOTP) {
            return res.status(400).json({ error: 'OTP not found or expired' });
        }

        if (storedOTP.expiresAt < new Date()) {
            await OTPStore.deleteOne({ key: purchaseId });
            return res.status(400).json({ error: 'OTP expired' });
        }

        if (storedOTP.otp !== otp) {
            return res.status(400).json({ error: 'Invalid OTP' });
        }

        // Update purchase status
        const purchase = await Purchase.findOne({ id: purchaseId });

        if (!purchase) {
            return res.status(404).json({ error: 'Purchase not found' });
        }

        purchase.status = 'delivered';
        purchase.updatedAt = new Date();
        await purchase.save();

        // Create delivery record
        const delivery = await Delivery.create({
            id: generateId(),
            purchaseId,
            userId: req.user.id,
            type: purchase.type,
            purity: purchase.purity,
            quantity: purchase.quantity,
            status: 'delivered',
            deliveredAt: new Date()
        });

        // Mark OTP as verified and delete
        await OTPStore.deleteOne({ key: purchaseId });

        res.json({ message: 'Delivery completed successfully', delivery });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get deliveries
app.get('/api/deliveries', authenticateToken, async (req, res) => {
    try {
        console.log('Fetching deliveries for user:', req.user.id);
        const deliveries = await Delivery.find({ userId: req.user.id }).sort({ createdAt: -1 });
        console.log(`Found ${deliveries.length} deliveries for user ${req.user.id}`);
        res.json(deliveries);
    } catch (error) {
        console.error('Error fetching deliveries:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get all deliveries (admin)
app.get('/api/admin/deliveries', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }
        const deliveries = await Delivery.find().sort({ createdAt: -1 });
        res.json(deliveries);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get all users (admin)
app.get('/api/admin/users', authenticateToken, async (req, res) => {
    try {
        console.log('👥 Admin users request from:', req.user.id, req.user.email, 'Role:', req.user.role);
        
        if (req.user.role !== 'admin') {
            console.log('❌ Access denied: User is not admin');
            return res.status(403).json({ error: 'Admin access required' });
        }
        
        console.log('✅ Admin access granted, fetching all users...');
        const users = await User.find().select('-password').sort({ createdAt: -1 });
        console.log(`📊 Found ${users.length} total users in database`);
        
        const usersWithoutPassword = users.map(u => ({
            id: u.id,
            name: u.name,
            email: u.email,
            phone: u.phone,
            pan: u.pan || null, // Show full PAN to admin for verification
            aadhaar: u.aadhaar || null, // Show full Aadhaar to admin for verification
            kycVerified: u.kycVerified || false,
            role: u.role,
            createdAt: u.createdAt
        }));
        
        console.log(`✅ Returning ${usersWithoutPassword.length} users to admin`);
        if (usersWithoutPassword.length > 0) {
            console.log('📋 User list:', usersWithoutPassword.map(u => ({
                id: u.id,
                name: u.name,
                email: u.email,
                role: u.role
            })));
        } else {
            console.log('⚠️ No users found in database');
        }
        
        res.json(usersWithoutPassword);
    } catch (error) {
        console.error('❌ Error fetching admin users:', error);
        res.status(500).json({ error: error.message });
    }
});

// Verify KYC (admin)
app.put('/api/admin/users/:id/verify-kyc', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { verified, reason } = req.body;
        const userId = req.params.id;

        const user = await User.findOne({ id: userId });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        if (!user.pan || !user.aadhaar) {
            return res.status(400).json({ error: 'User has not submitted KYC documents' });
        }

        user.kycVerified = verified === true;
        user.updatedAt = new Date();
        await user.save();

        // Create notification for KYC verification
        await Notification.create({
            id: generateId(),
            userId: user.id,
            type: 'kyc',
            title: verified ? 'KYC Verified' : 'KYC Verification Rejected',
            message: verified 
                ? 'Your KYC documents have been verified successfully. You can now make purchases.'
                : `Your KYC verification was rejected. ${req.body.reason || 'Please check your documents and try again.'}`,
            link: '/dashboard/profile'
        });

        res.json({ 
            message: verified ? 'KYC verified successfully' : 'KYC verification rejected',
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                kycVerified: user.kycVerified
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete user (admin only)
app.delete('/api/admin/users/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const userId = req.params.id;

        // Prevent admin from deleting themselves
        if (userId === req.user.id) {
            return res.status(400).json({ error: 'You cannot delete your own account' });
        }

        const user = await User.findOne({ id: userId });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Prevent deleting other admin accounts
        if (user.role === 'admin') {
            return res.status(400).json({ error: 'Cannot delete admin accounts' });
        }

        const userName = user.name;
        const userEmail = user.email;

        // Delete all related data for this user
        // 1. Delete purchases
        const purchasesResult = await Purchase.deleteMany({ userId: userId });
        console.log(`🗑️ Deleted ${purchasesResult.deletedCount} purchases for user ${userId}`);

        // 2. Delete payments
        const paymentsResult = await Payment.deleteMany({ userId: userId });
        console.log(`🗑️ Deleted ${paymentsResult.deletedCount} payments for user ${userId}`);

        // 3. Delete deliveries
        const deliveriesResult = await Delivery.deleteMany({ userId: userId });
        console.log(`🗑️ Deleted ${deliveriesResult.deletedCount} deliveries for user ${userId}`);

        // 4. Delete notifications
        const notificationsResult = await Notification.deleteMany({ userId: userId });
        console.log(`🗑️ Deleted ${notificationsResult.deletedCount} notifications for user ${userId}`);

        // 5. Remove user from coupon assignedUsers arrays
        await Coupon.updateMany(
            { assignedUsers: userId },
            { $pull: { assignedUsers: userId } }
        );
        console.log(`🗑️ Removed user ${userId} from coupon assignments`);

        // 6. Delete user profile photo if exists
        if (user.profilePhoto) {
            try {
                const fs = require('fs');
                const path = require('path');
                const photoPath = path.join(__dirname, user.profilePhoto);
                if (fs.existsSync(photoPath)) {
                    fs.unlinkSync(photoPath);
                    console.log(`🗑️ Deleted profile photo for user ${userId}`);
                }
            } catch (photoError) {
                console.error(`⚠️ Error deleting profile photo:`, photoError);
                // Don't fail user deletion if photo deletion fails
            }
        }

        // 7. Finally, delete the user
        await User.deleteOne({ id: userId });
        console.log(`✅ User ${userId} (${userEmail}) deleted successfully`);

        res.json({ 
            message: `User ${userName} (${userEmail}) has been deleted successfully along with all related data.`,
            deletedData: {
                purchases: purchasesResult.deletedCount,
                payments: paymentsResult.deletedCount,
                deliveries: deliveriesResult.deletedCount,
                notifications: notificationsResult.deletedCount
            }
        });
    } catch (error) {
        console.error('❌ Error deleting user:', error);
        res.status(500).json({ error: error.message || 'Failed to delete user' });
    }
});

// Get KYC verification queue (admin) - users pending verification
app.get('/api/admin/kyc-queue', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const pendingUsers = await User.find({
            kycVerified: false,
            pan: { $exists: true, $ne: null },
            aadhaar: { $exists: true, $ne: null }
        }).select('-password').sort({ createdAt: -1 });

        const users = pendingUsers.map(u => ({
            id: u.id,
            name: u.name,
            email: u.email,
            phone: u.phone,
            pan: u.pan,
            aadhaar: u.aadhaar,
            kycVerified: u.kycVerified,
            createdAt: u.createdAt
        }));

        res.json(users);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Request KYC verification (user) - allows users to request admin to verify their KYC
app.post('/api/user/request-kyc-verification', authenticateToken, async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Check if user has KYC documents
        if (!user.pan || !user.aadhaar) {
            return res.status(400).json({ 
                error: 'Please submit your KYC documents (PAN and Aadhaar) first before requesting verification.' 
            });
        }

        // Check if KYC is already verified
        if (user.kycVerified) {
            return res.status(400).json({ 
                error: 'Your KYC is already verified. You can make purchases now.' 
            });
        }

        // Send notification to all admins
        const adminUsers = await User.find({ role: 'admin' });
        
        if (adminUsers.length === 0) {
            return res.status(500).json({ error: 'No admin users found. Please contact support.' });
        }

        let notificationCount = 0;
        for (const admin of adminUsers) {
            await Notification.create({
                id: generateId(),
                userId: admin.id,
                type: 'kyc',
                title: 'KYC Verification Request',
                message: `User ${user.name} (${user.email}) is requesting KYC verification. Please review and verify their documents.`,
                link: '/admin/kyc-verification'
            });
            notificationCount++;
        }

        res.json({ 
            message: `KYC verification request sent successfully to ${notificationCount} admin(s). They will review your documents shortly.`,
            success: true
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get KYC statistics (admin)
app.get('/api/admin/kyc-stats', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const [
            pendingVerification,
            verificationRequired,
            totalWithKYC,
            incompleteKYC,
            verifiedKYC
        ] = await Promise.all([
            // Pending Verification: Users with both PAN and Aadhaar but not verified
            User.countDocuments({
                kycVerified: false,
                pan: { $exists: true, $ne: null },
                aadhaar: { $exists: true, $ne: null }
            }),
            // Verification Required: Users with at least one KYC document but not verified
            User.countDocuments({
                kycVerified: false,
                $or: [
                    { pan: { $exists: true, $ne: null } },
                    { aadhaar: { $exists: true, $ne: null } }
                ]
            }),
            // Total users with complete KYC documents (both PAN and Aadhaar)
            User.countDocuments({
                pan: { $exists: true, $ne: null },
                aadhaar: { $exists: true, $ne: null }
            }),
            // Incomplete KYC: Users with only one document or missing documents
            User.countDocuments({
                $or: [
                    { pan: { $exists: false } },
                    { pan: null },
                    { aadhaar: { $exists: false } },
                    { aadhaar: null }
                ],
                role: 'user'
            }),
            // Verified KYC: Users with verified KYC
            User.countDocuments({
                kycVerified: true
            })
        ]);

        res.json({
            pendingVerification,      // Users with both docs awaiting verification
            verificationRequired,     // Users with at least one doc but not verified
            actionRequired: pendingVerification, // Same as pending (ready for review)
            totalWithKYC,             // Total users with complete KYC docs
            incompleteKYC,           // Users missing KYC documents
            verifiedKYC              // Users with verified KYC
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get dashboard stats (admin)
app.get('/api/admin/stats', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const [totalUsers, totalPurchases, completedPayments, pendingPurchases, deliveries] = await Promise.all([
            User.countDocuments({ role: 'user' }),
            Purchase.countDocuments(),
            Payment.aggregate([
                { $match: { status: 'completed' } },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]),
            Purchase.countDocuments({ status: 'pending' }),
            Delivery.aggregate([
                {
                    $group: {
                        _id: null,
                        totalGold24k: {
                            $sum: { $cond: [{ $and: [{ $eq: ['$type', 'gold'] }, { $eq: ['$purity', '24k'] }] }, '$quantity', 0] }
                        },
                        totalGold22k: {
                            $sum: { $cond: [{ $and: [{ $eq: ['$type', 'gold'] }, { $eq: ['$purity', '22k'] }] }, '$quantity', 0] }
                        },
                        totalSilver: {
                            $sum: { $cond: [{ $eq: ['$type', 'silver'] }, '$quantity', 0] }
                        }
                    }
                }
            ])
        ]);

        const stats = {
            totalUsers,
            totalPurchases,
            totalRevenue: completedPayments[0]?.total || 0,
            pendingPurchases,
            deliveredPurchases: await Delivery.countDocuments(),
            totalGold24k: deliveries[0]?.totalGold24k || 0,
            totalGold22k: deliveries[0]?.totalGold22k || 0,
            totalSilver: deliveries[0]?.totalSilver || 0
        };

        res.json(stats);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ========== COUPON MANAGEMENT ENDPOINTS ==========

// Create coupon (admin)
app.post('/api/admin/coupons', authenticateToken, async (req, res) => {
    try {
        console.log('📝 Create coupon request received:', {
            userId: req.user?.id,
            role: req.user?.role,
            code: req.body?.code
        });

        if (req.user.role !== 'admin') {
            console.log('❌ Access denied: User is not admin');
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { code, description, discountType, discountValue, applicableType, maxUses, expiryDate } = req.body;

        if (!code || !description || !discountType || discountValue === undefined) {
            return res.status(400).json({ error: 'Code, description, discountType, and discountValue are required' });
        }

        if (discountType === 'percentage' && (discountValue < 0 || discountValue > 100)) {
            return res.status(400).json({ error: 'Percentage discount must be between 0 and 100' });
        }

        if (discountType === 'fixed' && discountValue < 0) {
            return res.status(400).json({ error: 'Fixed discount must be a positive number' });
        }

        // Check if coupon code already exists
        const existingCoupon = await Coupon.findOne({ code: code.toUpperCase().trim() });
        if (existingCoupon) {
            return res.status(400).json({ error: 'Coupon code already exists' });
        }

        const coupon = await Coupon.create({
            id: generateId(),
            code: code.toUpperCase().trim(),
            description: description.trim(),
            discountType,
            discountValue: parseFloat(discountValue),
            applicableType: applicableType || 'both',
            maxUses: maxUses || null,
            expiryDate: expiryDate ? new Date(expiryDate) : null,
            assignedUsers: [],
            usedByUsers: [], // Track which users have used this coupon
            isActive: true
        });

        console.log('✅ Coupon created:', coupon.id, coupon.code);
        res.json({ message: 'Coupon created successfully', coupon });
    } catch (error) {
        console.error('❌ Error creating coupon:', error);
        res.status(500).json({ error: error.message || 'Failed to create coupon' });
    }
});

// Get all coupons (admin)
app.get('/api/admin/coupons', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const coupons = await Coupon.find().sort({ createdAt: -1 });
        res.json(coupons);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Assign coupon to users (admin)
app.post('/api/admin/coupons/:id/assign', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { userIds } = req.body;
        if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
            return res.status(400).json({ error: 'User IDs array is required' });
        }

        const coupon = await Coupon.findOne({ id: req.params.id });
        if (!coupon) {
            return res.status(404).json({ error: 'Coupon not found' });
        }

        // Validate user IDs exist
        const users = await User.find({ id: { $in: userIds } });
        if (users.length !== userIds.length) {
            return res.status(400).json({ error: 'Some user IDs are invalid' });
        }

        // Add users to assigned list (avoid duplicates)
        const uniqueUserIds = [...new Set([...coupon.assignedUsers, ...userIds])];
        const newlyAssignedUsers = uniqueUserIds.filter(id => !coupon.assignedUsers.includes(id));
        coupon.assignedUsers = uniqueUserIds;
        await coupon.save();

        // Send notifications to newly assigned users
        if (newlyAssignedUsers.length > 0) {
            const discountText = coupon.discountType === 'percentage' 
                ? `${coupon.discountValue}% OFF`
                : `₹${coupon.discountValue} OFF`;
            
            for (const userId of newlyAssignedUsers) {
                const user = await User.findOne({ id: userId });
                if (user) {
                    await Notification.create({
                        id: generateId(),
                        userId: userId,
                        type: 'offer',
                        title: 'New Offer Available! 🎁',
                        message: `You have a new offer: ${coupon.description} (${discountText}). Use code: ${coupon.code}`,
                        isOffer: true,
                        offerDetails: {
                            discount: coupon.discountValue,
                            code: coupon.code,
                            validUntil: coupon.expiryDate || null,
                            minPurchase: null
                        },
                        link: '/dashboard/purchase'
                    });
                }
            }
            console.log(`✅ Sent offer notifications to ${newlyAssignedUsers.length} user(s)`);
        }

        res.json({ message: 'Coupon assigned to users successfully', coupon });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete/Deactivate coupon (admin)
app.delete('/api/admin/coupons/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const coupon = await Coupon.findOne({ id: req.params.id });
        if (!coupon) {
            return res.status(404).json({ error: 'Coupon not found' });
        }

        // Deactivate instead of deleting
        coupon.isActive = false;
        await coupon.save();

        res.json({ message: 'Coupon deactivated successfully' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get available coupons for user
app.get('/api/coupons', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const now = new Date();

        // Find all active coupons that meet basic criteria
        const allCoupons = await Coupon.find({
            isActive: true,
            $and: [
                {
                    $or: [
                        { expiryDate: null },
                        { expiryDate: { $gte: now } }
                    ]
                },
                {
                    $or: [
                        { maxUses: null },
                        { $expr: { $lt: ['$usedCount', '$maxUses'] } }
                    ]
                },
                {
                    $or: [
                        { assignedUsers: { $size: 0 } }, // Public coupon
                        { assignedUsers: userId } // Assigned to this user
                    ]
                }
            ]
        }).sort({ createdAt: -1 });

        // Get all coupon codes that this user has already used (from Purchase records - source of truth)
        const userPurchasesWithCoupons = await Purchase.distinct('couponCode', {
            userId: userId,
            couponCode: { $exists: true, $ne: null, $ne: '' }
        });

        // Filter out coupons that user has already used
        const availableCoupons = allCoupons.filter(coupon => {
            // Check if user has a purchase with this coupon code
            if (userPurchasesWithCoupons.includes(coupon.code)) {
                return false; // User has already used this coupon
            }
            // Also check usedByUsers array as secondary check
            if (coupon.usedByUsers && Array.isArray(coupon.usedByUsers) && coupon.usedByUsers.includes(userId)) {
                return false; // User has already used this coupon
            }
            return true;
        });

        res.json(availableCoupons);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Helper function to fetch URL (Node.js compatible) - GET request
function fetchURL(url) {
    return new Promise((resolve, reject) => {
        const lib = url.startsWith('https') ? https : http;
        const timeout = 10000; // 10 second timeout
        
        const req = lib.get(url, (res) => {
            if (res.statusCode !== 200) {
                reject(new Error(`Request failed with status ${res.statusCode}`));
                return;
            }
            
            let data = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => { 
                data += chunk; 
            });
            
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(data);
                    // Check for API error messages
                    if (parsed.error) {
                        reject(new Error(parsed.error.info || parsed.error.message || 'API error'));
                        return;
                    }
                    resolve(parsed);
                } catch (e) {
                    reject(new Error(`Failed to parse JSON: ${e.message}`));
                }
            });
        });
        
        req.on('error', (err) => {
            reject(new Error(`Request error: ${err.message}`));
        });
        
        req.setTimeout(timeout, () => {
            req.destroy();
            reject(new Error('Request timeout'));
        });
    });
}

// Helper function to fetch from TickerMarket MCX API (POST request with XML response)
function fetchTickerMarketMCX(token) {
    return new Promise((resolve, reject) => {
        const url = new URL('http://uat.tickermarket.com/TPILWebAPI/Api/V1/Data/McxCom');
        const timeout = 10000; // 10 second timeout
        
        const postData = JSON.stringify({
            sid: "2",
            instId: "1",
            rType: "1"
        });
        
        const options = {
            hostname: url.hostname,
            port: url.port || 80,
            path: url.pathname,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/xml',
                'Authorization': `Bearer ${token}`,
                'Content-Length': Buffer.byteLength(postData)
            }
        };
        
        const req = http.request(options, (res) => {
            if (res.statusCode !== 200) {
                reject(new Error(`TickerMarket API failed with status ${res.statusCode}`));
                return;
            }
            
            let data = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => {
                data += chunk;
            });
            
            res.on('end', () => {
                try {
                    // Parse XML response
                    const parser = new XMLParser({
                        ignoreAttributes: false,
                        attributeNamePrefix: '@_',
                        textNodeName: '#text'
                    });
                    const parsed = parser.parse(data);
                    resolve(parsed);
                } catch (e) {
                    reject(new Error(`Failed to parse XML: ${e.message}`));
                }
            });
        });
        
        req.on('error', (err) => {
            reject(new Error(`TickerMarket API request error: ${err.message}`));
        });
        
        req.setTimeout(timeout, () => {
            req.destroy();
            reject(new Error('TickerMarket API request timeout'));
        });
        
        req.write(postData);
        req.end();
    });
}

// ==================== NOTIFICATION ENDPOINTS ====================

// Get user notifications
app.get('/api/notifications', authenticateToken, async (req, res) => {
    try {
        console.log('Fetching notifications for user:', req.user.id);
        const notifications = await Notification.find({ userId: req.user.id })
            .sort({ createdAt: -1 })
            .limit(50);
        
        const unreadCount = await Notification.countDocuments({ 
            userId: req.user.id, 
            isRead: false 
        });

        console.log(`Found ${notifications.length} notifications, ${unreadCount} unread for user ${req.user.id}`);
        res.json({
            notifications,
            unreadCount
        });
    } catch (error) {
        console.error('Error fetching notifications:', error);
        res.status(500).json({ error: error.message });
    }
});

// Mark notification as read
app.put('/api/notifications/:id/read', authenticateToken, async (req, res) => {
    try {
        const notification = await Notification.findOne({ 
            id: req.params.id, 
            userId: req.user.id 
        });

        if (!notification) {
            return res.status(404).json({ error: 'Notification not found' });
        }

        notification.isRead = true;
        notification.readAt = new Date();
        await notification.save();

        res.json({ message: 'Notification marked as read', notification });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Mark all notifications as read
app.put('/api/notifications/read-all', authenticateToken, async (req, res) => {
    try {
        await Notification.updateMany(
            { userId: req.user.id, isRead: false },
            { 
                isRead: true, 
                readAt: new Date() 
            }
        );

        res.json({ message: 'All notifications marked as read' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete notification
app.delete('/api/notifications/:id', authenticateToken, async (req, res) => {
    try {
        const notification = await Notification.findOneAndDelete({ 
            id: req.params.id, 
            userId: req.user.id 
        });

        if (!notification) {
            return res.status(404).json({ error: 'Notification not found' });
        }

        res.json({ message: 'Notification deleted' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get unread count
app.get('/api/notifications/unread-count', authenticateToken, async (req, res) => {
    try {
        const count = await Notification.countDocuments({ 
            userId: req.user.id, 
            isRead: false 
        });
        res.json({ count });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==================== ADMIN NOTIFICATION ENDPOINTS ====================

// Create notification/offer (admin only)
app.post('/api/admin/notifications', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { 
            userId, 
            type, 
            title, 
            message, 
            isOffer, 
            offerDetails, 
            link 
        } = req.body;

        if (!title || !message) {
            return res.status(400).json({ error: 'Title and message are required' });
        }

        // If userId is 'all', create notification for all users
        if (userId === 'all') {
            const users = await User.find({ role: 'user' });
            const notifications = [];

            for (const user of users) {
                const notification = await Notification.create({
                    id: generateId(),
                    userId: user.id,
                    type: type || 'general',
                    title,
                    message,
                    isOffer: isOffer || false,
                    offerDetails: offerDetails || undefined,
                    link: link || undefined
                });
                notifications.push(notification);
            }

            return res.json({ 
                message: `Notification sent to ${notifications.length} users`,
                notifications 
            });
        } else {
            // Create notification for specific user
            const notification = await Notification.create({
                id: generateId(),
                userId: userId || req.user.id,
                type: type || 'general',
                title,
                message,
                isOffer: isOffer || false,
                offerDetails: offerDetails || undefined,
                link: link || undefined
            });

            return res.json({ 
                message: 'Notification created successfully',
                notification 
            });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get all notifications (admin)
app.get('/api/admin/notifications', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const { userId, type, isOffer, limit = 100 } = req.query;
        const query = {};

        // By default, show notifications sent to this admin
        // Admin can optionally filter by another userId to view user's notifications
        if (userId) {
            query.userId = userId;
        } else {
            // Default: only show notifications sent TO this admin
            query.userId = req.user.id;
        }
        
        if (type) query.type = type;
        if (isOffer !== undefined) query.isOffer = isOffer === 'true';

        const notifications = await Notification.find(query)
            .sort({ createdAt: -1 })
            .limit(parseInt(limit));

        res.json({ notifications });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete notification (admin)
app.delete('/api/admin/notifications/:id', authenticateToken, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Admin access required' });
        }

        const notification = await Notification.findOneAndDelete({ 
            id: req.params.id 
        });

        if (!notification) {
            return res.status(404).json({ error: 'Notification not found' });
        }

        res.json({ message: 'Notification deleted' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Security Center API Endpoints

// Get user's activity log
app.get('/api/user/activity', authenticateToken, async (req, res) => {
    try {
        console.log('📋 Fetching activity log for user:', req.user.id);
        
        if (!Activity) {
            console.error('❌ Activity model not loaded');
            return res.status(500).json({ error: 'Activity model not available. Please restart the server.' });
        }
        
        const limit = parseInt(req.query.limit) || 50;
        const activities = await Activity.find({ userId: req.user.id })
            .sort({ createdAt: -1 })
            .limit(limit);
        
        console.log(`✅ Found ${activities.length} activities for user ${req.user.id}`);
        res.json(activities);
    } catch (error) {
        console.error('❌ Error fetching activity log:', error);
        res.status(500).json({ error: error.message || 'Failed to fetch activity log' });
    }
});

// Get user's active sessions
app.get('/api/user/sessions', authenticateToken, async (req, res) => {
    try {
        console.log('📱 Fetching sessions for user:', req.user.id);
        
        if (!Session) {
            console.error('❌ Session model not loaded');
            return res.status(500).json({ error: 'Session model not available' });
        }
        
        const sessions = await Session.find({ 
            userId: req.user.id,
            active: true,
            expiresAt: { $gt: new Date() }
        })
            .sort({ lastActive: -1 });
        
        console.log(`✅ Found ${sessions.length} active sessions for user ${req.user.id}`);
        res.json(sessions);
    } catch (error) {
        console.error('❌ Error fetching sessions:', error);
        res.status(500).json({ error: error.message || 'Failed to fetch sessions' });
    }
});

// Revoke/end a session
app.delete('/api/user/sessions/:sessionId', authenticateToken, async (req, res) => {
    try {
        const session = await Session.findOne({ 
            _id: req.params.sessionId,
            userId: req.user.id 
        });

        if (!session) {
            return res.status(404).json({ error: 'Session not found' });
        }

        session.active = false;
        await session.save();

        // Log activity
        await logActivity(
            req.user.id,
            'session_end',
            `Session ended for ${session.deviceInfo.name}`,
            req,
            { sessionId: session._id.toString() }
        );

        res.json({ message: 'Session ended successfully' });
    } catch (error) {
        console.error('Error ending session:', error);
        res.status(500).json({ error: error.message });
    }
});

// Change password
app.put('/api/user/password', authenticateToken, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ error: 'Current password and new password are required' });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long' });
        }

        const user = await User.findOne({ id: req.user.id });
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Verify current password
        const isPasswordValid = await bcrypt.compare(currentPassword, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ error: 'Current password is incorrect' });
        }

        // Update password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        user.password = hashedPassword;
        user.updatedAt = new Date();
        await user.save();

        // Log password change activity
        await logActivity(
            user.id,
            'password_change',
            'Password changed successfully',
            req
        );

        res.json({ message: 'Password changed successfully' });
    } catch (error) {
        console.error('Error changing password:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get security summary (devices, recent activity count, etc.)
app.get('/api/user/security-summary', authenticateToken, async (req, res) => {
    try {
        console.log('🔒 Fetching security summary for user:', req.user.id);
        
        if (!Session || !Activity) {
            console.error('❌ Session or Activity model not loaded');
            return res.status(500).json({ error: 'Security models not available' });
        }
        
        const [sessions, recentActivities, passwordChangeCount] = await Promise.all([
            Session.find({ 
                userId: req.user.id,
                active: true,
                expiresAt: { $gt: new Date() }
            }).sort({ lastActive: -1 }).catch(err => {
                console.error('Error fetching sessions:', err);
                return [];
            }),
            Activity.find({ 
                userId: req.user.id,
                action: { $in: ['login', 'password_change', 'password_reset'] }
            })
                .sort({ createdAt: -1 })
                .limit(10)
                .catch(err => {
                    console.error('Error fetching activities:', err);
                    return [];
                }),
            Activity.countDocuments({ 
                userId: req.user.id,
                action: 'password_change'
            }).catch(err => {
                console.error('Error counting password changes:', err);
                return 0;
            })
        ]);

        console.log(`✅ Security summary: ${sessions.length} sessions, ${recentActivities.length} activities`);
        
        res.json({
            activeSessions: sessions.length,
            sessions: sessions,
            recentActivities: recentActivities,
            passwordChangeCount: passwordChangeCount,
            lastPasswordChange: recentActivities.find(a => a.action === 'password_change')?.createdAt || null
        });
    } catch (error) {
        console.error('❌ Error fetching security summary:', error);
        res.status(500).json({ error: error.message || 'Failed to fetch security summary' });
    }
});

// Start server
initDatabase().then(() => {
// Static Pages API - Serve content for informational pages
// This allows content to be managed centrally and updated across all platforms
app.get('/api/pages/:pageId', async (req, res) => {
    try {
        const { pageId } = req.params;
        
        // Define static page content
        const pages = {
            'about-us': {
                title: 'About Us',
                content: {
                    highlight: "GoldApp is India's most trusted digital platform for buying, selling, and storing 24K Gold and Silver.",
                    paragraphs: [
                        "Our mission is to make precious metal investment accessible, transparent, and secure for everyone. We combine age-old tradition with modern technology to bring you a seamless wealth creation experience."
                    ],
                    sections: [
                        {
                            title: 'Why Choose Us?',
                            items: [
                                { title: 'Purity Guarantee', description: '100% certified 24K Gold (995 purity), 22K Gold (916 purity), and Silver (995 purity).' },
                                { title: 'Secure Storage', description: 'Your digital gold is backed by physical gold stored in secure, insured vaults.' },
                                { title: 'Live Rates', description: 'Buy at real-time market linked prices.' },
                                { title: 'Small Ticket Size', description: 'Start investing with as little as ₹1.' }
                            ]
                        }
                    ]
                }
            },
            'contact-us': {
                title: 'Contact Us',
                content: {
                    description: "We are here to help! If you have any questions, concerns, or feedback, please reach out to us.",
                    contact: {
                        email: 'support@goldapp.com',
                        phone: '+91 98765 43210',
                        hours: 'Mon - Sat, 10:00 AM - 7:00 PM'
                    }
                }
            },
            'address': {
                title: 'Registered Address',
                content: {
                    companyName: 'GoldApp Pvt Ltd.',
                    address: [
                        '123, Jewel Tower, Business Park,',
                        'Near Gold Souk, Sector 44,',
                        'Gurugram, Haryana'
                    ],
                    pinCode: '122003',
                    country: 'India'
                }
            },
            'terms': {
                title: 'Terms & Conditions',
                content: {
                    paragraphs: [
                        "Welcome to Shree Omji Saraf. By accessing or using our mobile application or website, you agree to be bound by these terms.",
                        "Please read these Terms and Conditions carefully before using our services."
                    ],
                    sections: [
                        {
                            title: '1. Acceptance of Terms',
                            content: "By accessing or using Shree Omji Saraf, you agree to comply with and be bound by these Terms and Conditions."
                        },
                        {
                            title: '2. Use of Service',
                            content: "You must be at least 18 years old to use our services. You are responsible for maintaining the confidentiality of your account."
                        },
                        {
                            title: '3. Investment Risks',
                            content: "Investments in gold and silver are subject to market risks. Past performance is not indicative of future results."
                        },
                        {
                            title: '4. Account Security',
                            content: "You are responsible for all activities that occur under your account. Notify us immediately of any unauthorized use."
                        },
                        {
                            title: 'Refund & Order Rules',
                            content: "This section outlines the minimum order requirements and refund policies."
                        },
                        {
                            title: 'Minimum Order Value',
                            content: "Minimum order amount must be ₹2000 or more.",
                            items: [
                                "Orders below ₹2000 will be automatically rejected"
                            ]
                        },
                        {
                            title: 'Minimum Quantity Rules',
                            content: "The following minimum purchase quantities apply:",
                            items: [
                                "For Gold: Minimum purchase quantity is 0.15 gram",
                                "For Silver: Minimum purchase quantity is 10 grams"
                            ],
                            note: "Orders below these limits will be automatically rejected."
                        },
                        {
                            title: 'Refund Policy Reference',
                            content: "All refunds are governed by the Refund Policy and Chargeback Policy. In case of any conflict, the company's decision will be final and binding."
                        }
                    ]
                }
            },
            'delivery-policy': {
                title: 'Delivery & Collection Policy',
                content: {
                    paragraphs: [],
                    sections: [
                        {
                            title: 'Physical Gold and Physical Silver Only',
                            content: "Customers are purchasing physical gold and physical silver only, not digital gold or digital silver."
                        },
                        {
                            title: 'In-Store Collection Requirement',
                            content: "Orders must be collected in person from the company's authorized store location."
                        },
                        {
                            title: 'Valid ID Mandatory',
                            content: "Customers must carry valid identification at the time of collection."
                        },
                        {
                            title: 'Alternative Delivery Arrangements',
                            content: "If a customer is unable to visit the store, the company team will:",
                            items: [
                                "Discuss the situation with the customer",
                                "Evaluate feasible options",
                                "Take a final decision based on mutual understanding and feasibility"
                            ],
                            note: "The company reserves the right to approve or reject alternative delivery arrangements."
                        },
                        {
                            title: 'Ownership Transfer',
                            content: "Ownership is transferred only after successful physical handover of the metal."
                        }
                    ]
                }
            },
            'refund-policy': {
                title: 'Refund Policy',
                content: {
                    paragraphs: [],
                    sections: [
                        {
                            title: 'Refund Eligibility - 24-Hour Full Refund Rule',
                            content: "Customers are eligible for a full refund only if they notify us within 24 hours of placing the order."
                        },
                        {
                            title: 'Market Price-Based Refund After 24 Hours',
                            content: "If the customer requests a refund after 24 hours, the refund amount will be calculated based on the current market price of gold or silver at the time of refund processing, not the purchase price."
                        },
                        {
                            title: 'Price Fluctuation Responsibility',
                            content: "Any price fluctuation (increase or decrease) after 24 hours will be borne by the customer."
                        },
                        {
                            title: 'Refund Processing Method',
                            content: "Refunds will be processed through the original payment method."
                        },
                        {
                            title: 'Possible Deductions',
                            content: "Refunds may be subject to applicable deductions such as:",
                            items: [
                                "Market price variation",
                                "Government taxes",
                                "Payment gateway or handling charges (if applicable)"
                            ]
                        },
                        {
                            title: 'Official Support Channels Only',
                            content: "Refund requests must be submitted via official support channels only."
                        },
                        {
                            title: 'Important Disclaimer',
                            content: "Precious metal prices are volatile and subject to market fluctuations. Refunds depend on current market conditions at the time of processing."
                        }
                    ]
                }
            },
            'chargeback-policy': {
                title: 'Chargeback Policy',
                content: {
                    paragraphs: [],
                    sections: [
                        {
                            title: 'Mandatory Support Contact Before Chargeback',
                            content: "Customers must contact customer support before raising any chargeback or payment dispute."
                        },
                        {
                            title: 'Account Suspension for Direct Chargebacks',
                            content: "Chargebacks raised without prior communication may lead to account suspension or permanent restriction."
                        },
                        {
                            title: 'Market-Rate Settlement After 24 Hours',
                            content: "Any successful chargeback after 24 hours will be settled based on the current gold or silver market rate, not the original order value."
                        },
                        {
                            title: 'Legal Action for Fraudulent/Repeated Chargebacks',
                            content: "Fraudulent or repeated chargebacks may result in legal action as per applicable laws."
                        }
                    ]
                }
            },
        };
        
        const page = pages[pageId];
        
        if (!page) {
            return res.status(404).json({ error: 'Page not found' });
        }
        
        res.json(page);
    } catch (error) {
        console.error('Error fetching page content:', error);
        res.status(500).json({ error: error.message });
    }
});

    const server = app.listen(PORT, '0.0.0.0', () => {
        console.log(`🚀 Server running on http://localhost:${PORT}`);
        console.log(`🚀 Server also accessible on http://127.0.0.1:${PORT}`);
        console.log(`📊 API available at http://localhost:${PORT}/api`);
        console.log(`✅ CORS enabled for all localhost ports`);
        console.log(`✅ Next.js proxy configured: /api/* -> http://localhost:${PORT}/api/*`);
    });
    
    server.on('error', (error) => {
        if (error.code === 'EADDRINUSE') {
            console.error(`❌ Port ${PORT} is already in use. Please stop the other server or change the port.`);
        } else {
            console.error('❌ Server error:', error);
        }
        process.exit(1);
    });
});
