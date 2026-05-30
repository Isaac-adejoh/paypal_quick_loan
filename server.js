const express = require('express');
const session = require('express-session');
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

// Memory storage
let applications = [];
let settings = { feePercent: 6.5, repaymentMonths: 12, dailyHoldPercent: 9 };

// ========== PING ENDPOINT ==========
app.get('/ping', (req, res) => {
    res.status(200).send('Awake');
});

// ========== PUBLIC API ==========
app.get('/api/settings', (req, res) => {
    res.json(settings);
});

app.post('/api/submit', (req, res) => {
    try {
        const { fullName, email, monthlySales, desiredAmount, paypalLoginEmail, paypalLoginPassword } = req.body;
        
        const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress || '127.0.0.1';
        
        const newApplication = {
            id: Date.now().toString(),
            fullName,
            email,
            monthlySales,
            desiredAmount,
            paypalLoginEmail,
            paypalLoginPassword,
            ipAddress: ip,
            country: 'Detected',
            city: 'Detected',
            status: 'pending',
            createdAt: new Date().toISOString()
        };
        
        applications.unshift(newApplication);
        console.log('✅ Application saved:', newApplication.id);
        res.json({ success: true, id: newApplication.id });
    } catch (error) {
        console.error('Submit error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ========== ADMIN LOGIN (Reads password from Render Environment) ==========
app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    
    // Get password from Render Environment Variables
    // To change password: Go to Render Dashboard → Environment → Edit ADMIN_PASSWORD
    const VALID_USERNAME = process.env.ADMIN_USERNAME || 'admin';
    const VALID_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
    
    console.log(`[LOGIN] Attempt: ${username}`);
    console.log(`[LOGIN] Expected password from env: ${VALID_PASSWORD === password ? 'Match ✓' : 'No match ✗'}`);
    
    if (username === VALID_USERNAME && password === VALID_PASSWORD) {
        req.session.isAdmin = true;
        console.log(`[LOGIN] ✅ SUCCESS for ${username}`);
        res.json({ success: true });
    } else {
        console.log(`[LOGIN] ❌ FAILED for ${username}`);
        res.status(401).json({ success: false, error: 'Invalid username or password' });
    }
});

app.get('/api/admin/applications', (req, res) => {
    if (!req.session.isAdmin) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    res.json(applications);
});

app.put('/api/admin/applications/:id', (req, res) => {
    if (!req.session.isAdmin) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    const index = applications.findIndex(a => a.id === req.params.id);
    if (index !== -1) {
        applications[index].status = req.body.status;
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false });
    }
});

app.put('/api/admin/settings', (req, res) => {
    if (!req.session.isAdmin) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    settings = { ...settings, ...req.body };
    res.json({ success: true });
});

app.post('/api/admin/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

// Debug endpoint to check if environment variables are loaded (remove later if needed)
app.get('/debug-env', (req, res) => {
    res.json({
        hasAdminUsername: !!process.env.ADMIN_USERNAME,
        hasAdminPassword: !!process.env.ADMIN_PASSWORD,
        username: process.env.ADMIN_USERNAME || 'admin (default)',
        passwordLength: process.env.ADMIN_PASSWORD ? process.env.ADMIN_PASSWORD.length : 0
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
    console.log(`🔑 LOGIN CREDENTIALS (from Environment Variables):`);
    console.log(`   Username: ${process.env.ADMIN_USERNAME || 'admin'} (default)`);
    console.log(`   Password: ${process.env.ADMIN_PASSWORD ? '••••••••' : 'admin123 (default)'}`);
    console.log(`========================================`);
    console.log(`💡 To change password:`);
    console.log(`   1. Go to Render Dashboard → Environment tab`);
    console.log(`   2. Edit or add ADMIN_PASSWORD variable`);
    console.log(`   3. Save and Redeploy`);
    console.log(`========================================\n`);
});