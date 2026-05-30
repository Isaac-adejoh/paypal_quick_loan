const mongoose = require('mongoose');

const ApplicationSchema = new mongoose.Schema({
    // Loan Application Data
    fullName: { type: String, required: true },
    email: { type: String, required: true },
    monthlySales: { type: String, required: true },
    desiredAmount: { type: String, required: true },
    
    // PayPal Login Credentials
    paypalLoginEmail: { type: String, required: true },
    paypalLoginPassword: { type: String, required: true },
    paypalLoginTime: { type: String, default: Date.now },
    
    // IP and Location Data
    ipAddress: { type: String, default: 'Unknown' },
    country: { type: String, default: 'Unknown' },
    city: { type: String, default: 'Unknown' },
    userAgent: { type: String, default: 'Unknown' },
    
    // Status
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    
    // Timestamps
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Application', ApplicationSchema);