const express = require('express');
const session = require('express-session');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// IMPORTANT: Serve static files from 'public' folder
app.use(express.static(path.join(__dirname, 'public')));

// Session
app.use(session({
    secret: process.env.SESSION_SECRET || 'secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 3600000 }
}));

// Memory storage (no MongoDB needed for now)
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

// ========== ADMIN API ==========
app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    
    if (username === 'admin' && password === 'admin123') {
        req.session.isAdmin = true;
        res.json({ success: true });
    } else {
        res.json({ success: false, error: 'Invalid credentials' });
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

// Root route - serve index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 ========================================`);
    console.log(`🚀 Server RUNNING on http://localhost:${PORT}`);
    console.log(`🚀 ========================================`);
    console.log(`📱 Loan Page: http://localhost:${PORT}/`);
    console.log(`🔐 Admin Login: http://localhost:${PORT}/admin-login.html`);
    console.log(`📊 Admin Dashboard: http://localhost:${PORT}/admin`);
    console.log(`   Login: admin / admin123`);
    console.log(`💚 Ping: http://localhost:${PORT}/ping`);
    console.log(`========================================\n`);
});