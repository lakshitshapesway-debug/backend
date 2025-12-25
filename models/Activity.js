const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
    userId: {
        type: String,
        required: true
    },
    action: {
        type: String,
        required: true,
        enum: [
            'login',
            'logout',
            'password_change',
            'password_reset',
            'profile_update',
            'kyc_submit',
            'kyc_verify',
            'purchase_create',
            'purchase_update',
            'payment_create',
            'payment_update',
            'delivery_request',
            'delivery_complete',
            'device_added',
            'device_removed',
            'session_start',
            'session_end'
        ]
    },
    description: {
        type: String,
        required: true
    },
    ipAddress: {
        type: String,
        default: null
    },
    userAgent: {
        type: String,
        default: null
    },
    deviceInfo: {
        type: {
            type: String, // 'mobile', 'desktop', 'tablet'
            enum: ['mobile', 'desktop', 'tablet', 'unknown']
        },
        name: String,
        os: String,
        browser: String
    },
    location: {
        country: String,
        city: String,
        region: String
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Indexes for faster queries
activitySchema.index({ userId: 1, createdAt: -1 });
activitySchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model('Activity', activitySchema);

