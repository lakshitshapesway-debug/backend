const mongoose = require('mongoose');

const refundRequestSchema = new mongoose.Schema({
    id: {
        type: String,
        unique: true,
        required: true
    },
    purchaseId: {
        type: String,
        required: true,
        ref: 'Purchase'
    },
    userId: {
        type: String,
        required: true,
        ref: 'User'
    },
    status: {
        type: String,
        enum: ['pending', 'approved', 'rejected', 'processed', 'cancelled'],
        default: 'pending'
    },
    // Refund calculation details
    isWithin24Hours: {
        type: Boolean,
        required: true
    },
    originalAmount: {
        type: Number,
        required: true,
        min: 0
    },
    currentMarketPrice: {
        type: Number,
        required: true,
        min: 0
    },
    calculatedRefundAmount: {
        type: Number,
        required: true,
        min: 0
    },
    deductions: {
        marketPriceVariation: {
            type: Number,
            default: 0,
            min: 0
        },
        governmentTaxes: {
            type: Number,
            default: 0,
            min: 0
        },
        handlingCharges: {
            type: Number,
            default: 0,
            min: 0
        },
        total: {
            type: Number,
            default: 0,
            min: 0
        }
    },
    // Metal details for price calculation
    metalType: {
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
    // Timestamps
    purchaseTimestamp: {
        type: Date,
        required: true
    },
    requestTimestamp: {
        type: Date,
        default: Date.now
    },
    processedAt: {
        type: Date
    },
    // Support channel info
    supportChannel: {
        type: String,
        enum: ['email', 'phone', 'chat', 'ticket'],
        required: true
    },
    supportReference: {
        type: String,
        trim: true
    },
    // Admin notes
    adminNotes: {
        type: String,
        trim: true
    },
    // Payment method for refund
    originalPaymentMethod: {
        type: String,
        enum: ['upi', 'card', 'netbanking', 'wallet'],
        required: true
    },
    refundTransactionId: {
        type: String,
        trim: true,
        sparse: true,
        unique: true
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
refundRequestSchema.index({ userId: 1, createdAt: -1 });
refundRequestSchema.index({ purchaseId: 1 });
refundRequestSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('RefundRequest', refundRequestSchema);

