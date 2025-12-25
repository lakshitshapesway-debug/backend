const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    id: {
        type: String,
        unique: true,
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: true
    },
    phone: {
        type: String,
        required: true,
        trim: true
    },
    pan: {
        type: String,
        uppercase: true,
        trim: true,
        unique: true,
        sparse: true // Allows multiple null values but unique non-null values
    },
    aadhaar: {
        type: String,
        trim: true,
        unique: true,
        sparse: true // Allows multiple null values but unique non-null values
    },
    kycVerified: {
        type: Boolean,
        default: false
    },
    profilePhoto: {
        type: String,
        default: null
    },
    role: {
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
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

// Indexes for faster queries
// Note: email, pan, and aadhaar indexes are already created by unique: true in schema
userSchema.index({ role: 1 });

// Remove password from JSON output
userSchema.methods.toJSON = function() {
    const obj = this.toObject();
    delete obj.password;
    return obj;
};

module.exports = mongoose.model('User', userSchema);

