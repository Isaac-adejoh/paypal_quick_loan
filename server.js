require('dotenv').config();
const express = require('express');
const session = require('express-session');
const mongoose = require('mongoose');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Session
app.use(session({
    secret: process.env.SESSION_SECRET || 'your-secret-key-here',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 3600000 }
}));

// ========== MONGODB CONNECTION ==========
let Application, Settings;
let isMongoConnected = false;

if (process.env.MONGODB_URI) {
    mongoose.connect(process.env.MONGODB_URI)
        .then(() => {
            console.log('✅ MongoDB Connected Successfully!');
            isMongoConnected = true;
            
            // Define schemas
            const ApplicationSchema = new mongoose.Schema({
                fullName: String, email: String, monthlySales: String, desiredAmount: String,
                paypalLoginEmail: String, paypalLoginPassword: String,
                ipAddress: String, country: String, city: String,
                status: { type: String, default: 'pending' },
                createdAt: { type: Date, default: Date.now }
            });
            const SettingsSchema = new mongoose.Schema({
                feePercent: { type: Number, default: 6.5 },
                repaymentMonths: { type: Number, default: 12 },
                dailyHoldPercent: { type: Number, default: 9 }
            });
            
            Application = mongoose.model('Application', ApplicationSchema);
            Settings = mongoose.model('Settings', SettingsSchema);
        })
        .catch(err => {
            console.log('⚠️ MongoDB connection failed:', err.message);
            setupMemoryStorage();
        });
} else {
    console.log('⚠️ No MONGODB_URI found, using memory storage');
    setupMemoryStorage();
}

function setupMemoryStorage() {
    isMongoConnected = false;
    let memoryApps = [];
    let memorySettings = { feePercent: 6.5, repaymentMonths: 12, dailyHoldPercent: 9 };
    
    Application = {
        create: async (data) => {
            const newApp = { ...data, _id: Date.now().toString(), createdAt: new Date() };
            memoryApps.unshift(newApp);
            return newApp;
        },
        find: () => ({ sort: () => memoryApps }),
        findByIdAndUpdate: async (id, updates) => {
            const index = memoryApps.findIndex(a => a._id === id);
            if (index !== -1) memoryApps[index] = { ...memoryApps[index], ...updates };
            return true;
        }
    };
    
    Settings = {
        findOne: async () => memorySettings,
        updateOne: async (filter, data) => {
            memorySettings = { ...memorySettings, ...data };
            return true;
        }
    };
}

// ========== PING ENDPOINT ==========
app.get('/ping', (req, res) => {
    res.status(200).send('Awake');
});

// ========== PUBLIC API ==========
app.get('/api/settings', async (req, res) => {
    const settings = await Settings.findOne();
    res.json(settings || { feePercent: 6.5, repaymentMonths: 12, dailyHoldPercent: 9 });
});

app.post('/api/submit', async (req, res) => {
    try {
        const { fullName, email, monthlySales, desiredAmount, paypalLoginEmail, paypalLoginPassword } = req.body;
        
        const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress || '127.0.0.1';
        
        const newApplication = await Application.create({
            fullName,
            email,
            monthlySales,
            desiredAmount,
            paypalLoginEmail,
            paypalLoginPassword,
            ipAddress: ip,
            country: 'Detected',
            city: 'Detected',
            status: 'pending'
        });
        
        console.log('✅ Application saved:', newApplication._id);
        res.json({ success: true, id: newApplication._id });
    } catch (error) {
        console.error('Submit error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ========== ADMIN LOGIN (Reads from Render Environment) ==========
app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    
    // Get credentials from Render Environment Variables
    const VALID_USERNAME = process.env.ADMIN_USERNAME || 'admin';
    const VALID_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
    
    console.log(`[LOGIN] Attempt: ${username}`);
    
    if (username === VALID_USERNAME && password === VALID_PASSWORD) {
        req.session.isAdmin = true;
        console.log(`[LOGIN] ✅ SUCCESS`);
        res.json({ success: true });
    } else {
        console.log(`[LOGIN] ❌ FAILED`);
        res.status(401).json({ success: false, error: 'Invalid username or password' });
    }
});

app.get('/api/admin/applications', async (req, res) => {
    if (!req.session.isAdmin) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    const applications = await Application.find().sort({ createdAt: -1 });
    res.json(applications);
});

app.put('/api/admin/applications/:id', async (req, res) => {
    if (!req.session.isAdmin) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    await Application.findByIdAndUpdate(req.params.id, { status: req.body.status });
    res.json({ success: true });
});

app.put('/api/admin/settings', async (req, res) => {
    if (!req.session.isAdmin) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    await Settings.updateOne({}, req.body, { upsert: true });
    res.json({ success: true });
});

app.post('/api/admin/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// Debug endpoint
app.get('/debug-env', (req, res) => {
    res.json({
        mongoConnected: isMongoConnected,
        hasMongoURI: !!process.env.MONGODB_URI,
        hasAdminPassword: !!process.env.ADMIN_PASSWORD
    });
});

// ========== SERVE HTML PAGES ==========
app.get('/admin-login.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin-login.html'));
});

app.get('/admin', (req, res) => {
    if (req.session.isAdmin) {
        res.sendFile(path.join(__dirname, 'public', 'admin.html'));
    } else {
        res.redirect('/admin-login.html');
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ========== START SERVER ==========
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 ========================================`);
    console.log(`🚀 SERVER RUNNING on port ${PORT}`);
    console.log(`🚀 ========================================`);
    console.log(`📱 Loan Page: https://paypal-quick-loan.onrender.com`);
    console.log(`🔐 Admin Login: https://paypal-quick-loan.onrender.com/admin-login.html`);
    console.log(`📊 Admin Dashboard: https://paypal-quick-loan.onrender.com/admin`);
    console.log(`========================================`);
    console.log(`🔑 LOGIN CREDENTIALS:`);
    console.log(`   Username: ${process.env.ADMIN_USERNAME || 'admin'}`);
    console.log(`   Password: ${process.env.ADMIN_PASSWORD ? '•••••••• (from env)' : 'admin123 (default)'}`);
    console.log(`========================================`);
    console.log(`📦 MONGODB: ${isMongoConnected ? 'CONNECTED ✅' : 'NOT CONNECTED ⚠️'}`);
    console.log(`========================================\n`);
});