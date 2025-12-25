/**
 * Test script to verify purchase and payment data access
 * Run this to check if data exists in the database
 * 
 * Usage: node test-data-access.js [userId]
 */

require('dotenv').config();
const connectDB = require('./config/database');
const Purchase = require('./models/Purchase');
const Payment = require('./models/Payment');
const User = require('./models/User');

async function testDataAccess() {
    try {
        console.log('🔌 Connecting to MongoDB...');
        await connectDB();
        console.log('✅ Connected to MongoDB\n');

        // Get all users
        const users = await User.find().select('id email name').limit(10);
        console.log(`📊 Found ${users.length} users in database:`);
        users.forEach((user, index) => {
            console.log(`  ${index + 1}. ${user.name} (${user.email}) - ID: ${user.id}`);
        });
        console.log('');

        // Get userId from command line or use first user
        const userId = process.argv[2] || (users.length > 0 ? users[0].id : null);

        if (!userId) {
            console.log('❌ No users found in database. Please create a user first.');
            process.exit(1);
        }

        console.log(`\n🔍 Testing data access for user ID: ${userId}\n`);

        // Test Purchases
        const purchases = await Purchase.find({ userId }).sort({ createdAt: -1 });
        console.log(`📦 Purchases for user ${userId}:`);
        console.log(`   Total: ${purchases.length}`);
        
        if (purchases.length > 0) {
            console.log('   Details:');
            purchases.forEach((p, index) => {
                console.log(`   ${index + 1}. ${p.type} ${p.purity} - ${p.quantity}g - ₹${p.totalAmount} - Status: ${p.status}`);
                console.log(`      ID: ${p.id}, Created: ${p.createdAt}`);
            });
        } else {
            console.log('   ⚠️ No purchases found for this user');
        }
        console.log('');

        // Test Payments
        const payments = await Payment.find({ userId }).sort({ createdAt: -1 });
        console.log(`💳 Payments for user ${userId}:`);
        console.log(`   Total: ${payments.length}`);
        
        if (payments.length > 0) {
            console.log('   Details:');
            payments.forEach((p, index) => {
                console.log(`   ${index + 1}. ₹${p.amount} - Status: ${p.status} - Purchase: ${p.purchaseId}`);
                console.log(`      ID: ${p.id}, Created: ${p.createdAt}`);
            });
        } else {
            console.log('   ⚠️ No payments found for this user');
        }
        console.log('');

        // Overall statistics
        const totalPurchases = await Purchase.countDocuments();
        const totalPayments = await Payment.countDocuments();
        console.log('📊 Overall Database Statistics:');
        console.log(`   Total Purchases: ${totalPurchases}`);
        console.log(`   Total Payments: ${totalPayments}`);
        console.log('');

        if (purchases.length === 0 && payments.length === 0) {
            console.log('⚠️ WARNING: No data found for this user!');
            console.log('   Possible reasons:');
            console.log('   1. User has not made any purchases yet');
            console.log('   2. Data was deleted or database was reset');
            console.log('   3. Wrong user ID');
            console.log('\n   Solution: Make a test purchase through the app');
        } else {
            console.log('✅ Data exists and is accessible!');
            console.log('   If data is not showing in the app, check:');
            console.log('   1. Authentication token is valid');
            console.log('   2. User ID matches (check backend logs)');
            console.log('   3. Browser console for API errors');
        }

        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
}

testDataAccess();

