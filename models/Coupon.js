const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema({
    id: {
        type: String,
        unique: true,
        required: true
    },
    code: {
        type: String,
        required: true,
        unique: true,
        uppercase: true,
        trim: true
    },
    description: {
        type: String,
        required: true,
        trim: true
    },
    discountType: {
        type: String,
        enum: ['percentage', 'fixed'],
        required: true
    },
    discountValue: {
        type: Number,
        required: true,
        min: 0
    },
    applicableType: {
        type: String,
        enum: ['gold', 'silver', 'both'],
        default: 'both'
    },
    maxUses: {
        type: Number,
        default: null, // null means unlimited uses
        min: 1
    },
    usedCount: {
        type: Number,
        default: 0,
        min: 0
    },
    expiryDate: {
        type: Date,
        default: null // null means no expiry
    },
    assignedUsers: [{
        type: String, // Array of user IDs
        ref: 'User'
    }],
    usedByUsers: [{
        type: String, // Array of user IDs who have used this coupon
        ref: 'User'
    }],
    isActive: {
        type: Boolean,
        default: true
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
// couponSchema.index({ code: 1 }); // Removed to avoid duplicate index warning as unique:true already creates this
couponSchema.index({ isActive: 1 });
couponSchema.index({ expiryDate: 1 });

module.exports = mongoose.model('Coupon', couponSchema);

