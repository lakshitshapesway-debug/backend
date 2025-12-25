const mongoose = require('mongoose');
const fs = require('fs').promises;
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Purchase = require('../models/Purchase');
const Payment = require('../models/Payment');
const Delivery = require('../models/Delivery');
const OTPStore = require('../models/OTPStore');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/gold-silver-app';

const DB_PATH = path.join(__dirname, '..', 'database');
const USERS_FILE = path.join(DB_PATH, 'users.json');
const PURCHASES_FILE = path.join(DB_PATH, 'purchases.json');
const PAYMENTS_FILE = path.join(DB_PATH, 'payments.json');
const DELIVERIES_FILE = path.join(DB_PATH, 'deliveries.json');
const OTP_STORE_FILE = path.join(DB_PATH, 'otp_store.json');

async function readJSON(filePath) {
    try {
        const data = await fs.readFile(filePath, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.log(`File not found or empty: ${filePath}`);
        return [];
    }
}

async function migrate() {
    try {
        console.log('🔄 Connecting to MongoDB...');
        await mongoose.connect(MONGODB_URI, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        console.log('✅ Connected to MongoDB');

        // Clear existing collections (optional - comment out if you want to keep existing data)
        console.log('🗑️  Clearing existing collections...');
        await User.deleteMany({});
        await Purchase.deleteMany({});
        await Payment.deleteMany({});
        await Delivery.deleteMany({});
        await OTPStore.deleteMany({});
        console.log('✅ Collections cleared');

        // Migrate Users
        console.log('📦 Migrating users...');
        const users = await readJSON(USERS_FILE);
        if (users.length > 0) {
            // Convert users to MongoDB format
            const userDocs = users.map(user => ({
                id: user.id,
                name: user.name,
                email: user.email,
                password: user.password,
                phone: user.phone,
                pan: user.pan || undefined,
                aadhaar: user.aadhaar || undefined,
                kycVerified: user.kycVerified || false,
                role: user.role || 'user',
                createdAt: user.createdAt ? new Date(user.createdAt) : new Date(),
                updatedAt: user.updatedAt ? new Date(user.updatedAt) : new Date()
            }));
            await User.insertMany(userDocs);
            console.log(`✅ Migrated ${users.length} users`);
        } else {
            console.log('⚠️  No users to migrate');
        }

        // Migrate Purchases
        console.log('📦 Migrating purchases...');
        const purchases = await readJSON(PURCHASES_FILE);
        if (purchases.length > 0) {
            const purchaseDocs = purchases.map(purchase => ({
                id: purchase.id,
                userId: purchase.userId,
                type: purchase.type,
                purity: purchase.purity,
                quantity: purchase.quantity,
                pricePerGram: purchase.pricePerGram,
                totalAmount: purchase.totalAmount,
                pan: purchase.pan || undefined,
                aadhaar: purchase.aadhaar || undefined,
                kycVerified: purchase.kycVerified || false,
                status: purchase.status || 'pending',
                createdAt: purchase.createdAt ? new Date(purchase.createdAt) : new Date(),
                updatedAt: purchase.updatedAt ? new Date(purchase.updatedAt) : new Date()
            }));
            await Purchase.insertMany(purchaseDocs);
            console.log(`✅ Migrated ${purchases.length} purchases`);
        } else {
            console.log('⚠️  No purchases to migrate');
        }

        // Migrate Payments
        console.log('📦 Migrating payments...');
        const payments = await readJSON(PAYMENTS_FILE);
        if (payments.length > 0) {
            const paymentDocs = payments.map(payment => ({
                id: payment.id,
                purchaseId: payment.purchaseId,
                userId: payment.userId,
                amount: payment.amount,
                status: payment.status || 'pending',
                paymentMethod: payment.paymentMethod || 'upi',
                transactionId: payment.transactionId || undefined,
                createdAt: payment.createdAt ? new Date(payment.createdAt) : new Date(),
                updatedAt: payment.updatedAt ? new Date(payment.updatedAt) : new Date()
            }));
            await Payment.insertMany(paymentDocs);
            console.log(`✅ Migrated ${payments.length} payments`);
        } else {
            console.log('⚠️  No payments to migrate');
        }

        // Migrate Deliveries
        console.log('📦 Migrating deliveries...');
        const deliveries = await readJSON(DELIVERIES_FILE);
        if (deliveries.length > 0) {
            const deliveryDocs = deliveries.map(delivery => ({
                id: delivery.id,
                purchaseId: delivery.purchaseId,
                userId: delivery.userId,
                type: delivery.type,
                quantity: delivery.quantity,
                status: delivery.status || 'pending',
                deliveryMethod: delivery.deliveryMethod || 'home_delivery',
                address: delivery.address || undefined,
                otp: delivery.otp || undefined,
                otpVerified: delivery.otpVerified || false,
                otpVerifiedAt: delivery.otpVerifiedAt ? new Date(delivery.otpVerifiedAt) : undefined,
                trackingNumber: delivery.trackingNumber || undefined,
                courierName: delivery.courierName || undefined,
                deliveredAt: delivery.deliveredAt ? new Date(delivery.deliveredAt) : undefined,
                createdAt: delivery.createdAt ? new Date(delivery.createdAt) : new Date(),
                updatedAt: delivery.updatedAt ? new Date(delivery.updatedAt) : new Date()
            }));
            await Delivery.insertMany(deliveryDocs);
            console.log(`✅ Migrated ${deliveries.length} deliveries`);
        } else {
            console.log('⚠️  No deliveries to migrate');
        }

        // Migrate OTP Store
        console.log('📦 Migrating OTP store...');
        const otpStore = await readJSON(OTP_STORE_FILE);
        if (otpStore && Object.keys(otpStore).length > 0) {
            const otpDocs = Object.entries(otpStore).map(([key, value]) => {
                const otpData = typeof value === 'string' ? { otp: value } : value;
                return {
                    key: key,
                    otp: otpData.otp,
                    purpose: otpData.purpose || 'delivery',
                    expiresAt: otpData.expiresAt ? new Date(otpData.expiresAt) : new Date(Date.now() + 10 * 60 * 1000), // 10 minutes default
                    verified: otpData.verified || false,
                    createdAt: otpData.createdAt ? new Date(otpData.createdAt) : new Date()
                };
            });
            await OTPStore.insertMany(otpDocs);
            console.log(`✅ Migrated ${otpDocs.length} OTP entries`);
        } else {
            console.log('⚠️  No OTP entries to migrate');
        }

        console.log('\n✅ Migration completed successfully!');
        console.log('\n📊 Summary:');
        console.log(`   Users: ${await User.countDocuments()}`);
        console.log(`   Purchases: ${await Purchase.countDocuments()}`);
        console.log(`   Payments: ${await Payment.countDocuments()}`);
        console.log(`   Deliveries: ${await Delivery.countDocuments()}`);
        console.log(`   OTP Entries: ${await OTPStore.countDocuments()}`);

    } catch (error) {
        console.error('❌ Migration error:', error);
        process.exit(1);
    } finally {
        await mongoose.connection.close();
        console.log('\n🔌 MongoDB connection closed');
    }
}

// Run migration
migrate();

