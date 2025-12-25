const mongoose = require('mongoose');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Purchase = require('../models/Purchase');
const Delivery = require('../models/Delivery');
const Payment = require('../models/Payment');
const Notification = require('../models/Notification');

// Database connection
const connectDB = require('../config/database');

async function keepOnlySpecificUsers() {
    try {
        console.log('🔄 Connecting to database...');
        await connectDB();
        console.log('✅ Connected to database');

        // Find all users
        const allUsers = await User.find().select('id name email role');
        console.log('\n📊 Current Users:');
        allUsers.forEach(user => {
            console.log(`   - ${user.name} (${user.email}) [${user.role}] - ID: ${user.id}`);
        });

        // Find users to keep (case-insensitive search)
        const adminUser = await User.findOne({ 
            $or: [
                { email: 'admin@goldapp.com' },
                { role: 'admin' }
            ]
        });

        const aveshUser = await User.findOne({ 
            $or: [
                { name: /avesh/i },
                { email: /avesh/i }
            ]
        });

        const usersToKeep = [];
        if (adminUser) {
            usersToKeep.push(adminUser.id);
            console.log(`\n✅ Keeping Admin: ${adminUser.name} (${adminUser.email})`);
        } else {
            console.log('\n⚠️  Admin user not found!');
        }

        if (aveshUser) {
            usersToKeep.push(aveshUser.id);
            console.log(`✅ Keeping Avesh: ${aveshUser.name} (${aveshUser.email})`);
        } else {
            console.log('⚠️  Avesh Hussain user not found!');
        }

        if (usersToKeep.length === 0) {
            console.log('\n❌ No users to keep found. Aborting deletion to prevent data loss.');
            process.exit(1);
        }

        // Find users to delete
        const usersToDelete = await User.find({ 
            id: { $nin: usersToKeep } 
        });

        console.log(`\n🗑️  Users to delete: ${usersToDelete.length}`);
        usersToDelete.forEach(user => {
            console.log(`   - ${user.name} (${user.email})`);
        });

        if (usersToDelete.length === 0) {
            console.log('\n✅ No users to delete. Database already has only the specified users.');
            process.exit(0);
        }

        // Confirm deletion
        console.log('\n⚠️  WARNING: This will delete all data for these users:');
        console.log('   - All purchases');
        console.log('   - All deliveries');
        console.log('   - All payments');
        console.log('   - All notifications');
        console.log(`\n📝 Proceeding to delete ${usersToDelete.length} user(s)...\n`);

        // Delete related data for users to be deleted
        const userIdsToDelete = usersToDelete.map(u => u.id);

        // Delete purchases
        const purchaseResult = await Purchase.deleteMany({ userId: { $in: userIdsToDelete } });
        console.log(`   ✅ Deleted ${purchaseResult.deletedCount} purchases`);

        // Delete deliveries
        const deliveryResult = await Delivery.deleteMany({ userId: { $in: userIdsToDelete } });
        console.log(`   ✅ Deleted ${deliveryResult.deletedCount} deliveries`);

        // Delete payments
        const paymentResult = await Payment.deleteMany({ userId: { $in: userIdsToDelete } });
        console.log(`   ✅ Deleted ${paymentResult.deletedCount} payments`);

        // Delete notifications
        const notificationResult = await Notification.deleteMany({ userId: { $in: userIdsToDelete } });
        console.log(`   ✅ Deleted ${notificationResult.deletedCount} notifications`);

        // Delete users
        const userResult = await User.deleteMany({ id: { $in: userIdsToDelete } });
        console.log(`   ✅ Deleted ${userResult.deletedCount} users`);

        // Verify
        const remainingUsers = await User.find().select('id name email role');
        console.log('\n📊 Remaining Users:');
        remainingUsers.forEach(user => {
            console.log(`   - ${user.name} (${user.email}) [${user.role}]`);
        });

        console.log(`\n✅ Successfully kept only ${remainingUsers.length} user(s)!`);
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
}

// Run the script
keepOnlySpecificUsers();

