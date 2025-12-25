const mongoose = require('mongoose');

const purchaseSchema = new mongoose.Schema({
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
        enum: ['gold', 'silver'],
        required: true
    },
    purity: {
        type: String,
        required: true
    },
    quantity: {
        type: Number,
        required: true,
        min: 0
    },
    pricePerGram: {
        type: Number,
        required: true,
        min: 0
    },
    totalAmount: {
        type: Number,
        required: true,
        min: 0
    },
    pan: {
        type: String,
        uppercase: true,
        trim: true
    },
    aadhaar: {
        type: String,
        trim: true
    },
    kycVerified: {
        type: Boolean,
        default: false
    },
    status: {
        type: String,
        enum: ['pending', 'paid', 'delivered', 'refunded'],
        default: 'pending'
    },
    couponCode: {
        type: String,
        trim: true,
        uppercase: true,
        default: undefined, // Use undefined instead of null to prevent indexing
        sparse: true // Allows multiple nulls, but enforces uniqueness for non-null values
    },
    discountAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    finalAmount: {
        type: Number,
        required: true,
        min: 0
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
purchaseSchema.index({ userId: 1, createdAt: -1 });
purchaseSchema.index({ status: 1, createdAt: -1 });
// CRITICAL: Unique compound index to prevent same user using same coupon multiple times
// Use partial filter to exclude null/undefined values - this is more reliable than sparse
// This ensures only documents with actual couponCode values are indexed
purchaseSchema.index(
    { userId: 1, couponCode: 1 }, 
    { 
        unique: true, 
        partialFilterExpression: { couponCode: { $exists: true, $ne: null, $ne: '' } }
    }
);

module.exports = mongoose.model('Purchase', purchaseSchema);

