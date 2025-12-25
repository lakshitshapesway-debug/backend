const mongoose = require('mongoose');

const otpStoreSchema = new mongoose.Schema({
    key: {
        type: String,
        required: true,
        unique: true
    },
    otp: {
        type: String,
        required: true
    },
    purpose: {
        type: String,
        enum: ['delivery', 'login', 'verification', 'password-reset'],
        default: 'delivery'
    },
    expiresAt: {
        type: Date,
        required: true
    },
    verified: {
        type: Boolean,
        default: false
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

// TTL index for auto-deletion of expired OTPs
otpStoreSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('OTPStore', otpStoreSchema);

