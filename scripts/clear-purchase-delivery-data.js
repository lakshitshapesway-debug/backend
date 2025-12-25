const mongoose = require('mongoose');
require('dotenv').config();

// Import models
const Purchase = require('../models/Purchase');
const Delivery = require('../models/Delivery');
const Payment = require('../models/Payment');
const Notification = require('../models/Notification');

// Database connection
const connectDB = require('../config/database');

async function clearAllPurchaseAndDeliveryData() {
    try {
        console.log('🔄 Connecting to database...');
        await connectDB();
        console.log('✅ Connected to database');

        // Count existing data
        const purchaseCount = await Purchase.countDocuments();
        const deliveryCount = await Delivery.countDocuments();
        const paymentCount = await Payment.countDocuments();
        const notificationCount = await Notification.countDocuments();

        console.log('\n📊 Current Data Count:');
        console.log(`   Purchases: ${purchaseCount}`);
        console.log(`   Deliveries: ${deliveryCount}`);
        console.log(`   Payments: ${paymentCount}`);
        console.log(`   Notifications: ${notificationCount}`);

        if (purchaseCount === 0 && deliveryCount === 0 && paymentCount === 0 && notificationCount === 0) {
            console.log('\n✅ No data to delete. Database is already clean.');
            process.exit(0);
        }

        // Delete all purchases
        console.log('\n🗑️  Deleting all purchases...');
        const purchaseResult = await Purchase.deleteMany({});
        console.log(`   ✅ Deleted ${purchaseResult.deletedCount} purchases`);

        // Delete all deliveries
        console.log('\n🗑️  Deleting all deliveries...');
        const deliveryResult = await Delivery.deleteMany({});
        console.log(`   ✅ Deleted ${deliveryResult.deletedCount} deliveries`);

        // Delete all payments
        console.log('\n🗑️  Deleting all payments...');
        const paymentResult = await Payment.deleteMany({});
        console.log(`   ✅ Deleted ${paymentResult.deletedCount} payments`);

        // Delete all notifications
        console.log('\n🗑️  Deleting all notifications...');
        const notificationResult = await Notification.deleteMany({});
        console.log(`   ✅ Deleted ${notificationResult.deletedCount} notifications`);

        // Verify deletion
        const remainingPurchases = await Purchase.countDocuments();
        const remainingDeliveries = await Delivery.countDocuments();
        const remainingPayments = await Payment.countDocuments();
        const remainingNotifications = await Notification.countDocuments();

        console.log('\n📊 Remaining Data Count:');
        console.log(`   Purchases: ${remainingPurchases}`);
        console.log(`   Deliveries: ${remainingDeliveries}`);
        console.log(`   Payments: ${remainingPayments}`);
        console.log(`   Notifications: ${remainingNotifications}`);

        if (remainingPurchases === 0 && remainingDeliveries === 0 && remainingPayments === 0 && remainingNotifications === 0) {
            console.log('\n✅ Successfully cleared all purchase and delivery data!');
            console.log('   All user accounts and admin panel are now clean.');
        } else {
            console.log('\n⚠️  Warning: Some data may still remain. Please check manually.');
        }

        process.exit(0);
    } catch (error) {
        console.error('❌ Error clearing data:', error);
        process.exit(1);
    }
}

// Run the script
clearAllPurchaseAndDeliveryData();

