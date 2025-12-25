const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
    id: {
        type: String,
        unique: true,
        required: true
    },
    userId: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: ['offer', 'purchase', 'payment', 'delivery', 'kyc', 'system', 'general'],
        default: 'general',
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    message: {
        type: String,
        required: true,
        trim: true
    },
    isRead: {
        type: Boolean,
        default: false
    },
    isOffer: {
        type: Boolean,
        default: false
    },
    offerDetails: {
        discount: Number,
        validUntil: Date,
        minPurchase: Number,
        code: String
    },
    link: {
        type: String,
        trim: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    readAt: {
        type: Date
    }
}, {
    timestamps: true
});

// Indexes for faster queries
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ isOffer: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);

