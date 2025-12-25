const mongoose = require('mongoose');

const deliverySchema = new mongoose.Schema({
    id: {
        type: String,
        unique: true,
        required: true
    },
    purchaseId: {
        type: String,
        required: true
    },
    userId: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: ['gold', 'silver'],
        required: true
    },
    purity: {
        type: String,
        trim: true
    },
    quantity: {
        type: Number,
        required: true,
        min: 0
    },
    status: {
        type: String,
        enum: ['pending', 'ready', 'out_for_delivery', 'delivered', 'cancelled'],
        default: 'pending'
    },
    deliveryMethod: {
        type: String,
        enum: ['home_delivery', 'store_pickup'],
        default: 'home_delivery'
    },
    address: {
        street: String,
        city: String,
        state: String,
        pincode: String,
        country: String
    },
    otp: {
        type: String,
        trim: true
    },
    otpVerified: {
        type: Boolean,
        default: false
    },
    otpVerifiedAt: {
        type: Date
    },
    trackingNumber: {
        type: String,
        trim: true
    },
    courierName: {
        type: String,
        trim: true
    },
    deliveredAt: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Indexes
deliverySchema.index({ userId: 1, createdAt: -1 });
deliverySchema.index({ purchaseId: 1 });
deliverySchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Delivery', deliverySchema);

