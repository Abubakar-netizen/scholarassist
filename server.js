const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { initializeDatabase } = require('./src/db');
const { authenticate, signToken } = require('./src/auth');
const createScholarshipsRouter = require('./src/routes/scholarships');
const createApplicationsRouter = require('./src/routes/applications');
const { port, corsOrigin, env } = require('./src/config');
const bcrypt = require('bcryptjs');

const app = express();

app.disable('x-powered-by');
app.use(helmet({
  crossOriginResourcePolicy: false
}));
app.use(cors({
  origin: corsOrigin === '*' ? true : corsOrigin,
  credentials: true
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication requests. Please try again later.' }
});

app.use('/api/auth', authLimiter);

async function startServer() {
  const db = await initializeDatabase();

  app.use('/api/scholarships', createScholarshipsRouter(db));
  app.use('/api/applications', createApplicationsRouter(db));

  app.post('/api/auth/register', async (req, res) => {
    try {
      const name = String(req.body.name || '').trim();
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');
      const confirmPassword = String(req.body.confirmPassword || '');
      const role = String(req.body.role || 'STUDENT').trim().toUpperCase();

      if (!name || name.length < 2 || name.length > 80) {
        return res.status(400).json({ message: 'Full name is required and must be between 2 and 80 characters.' });
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ message: 'Please provide a valid email address.' });
      }

      if (password.length < 8 || password.length > 128) {
        return res.status(400).json({ message: 'Password must be between 8 and 128 characters long.' });
      }

      if (password !== confirmPassword) {
        return res.status(400).json({ message: 'Passwords do not match.' });
      }

      const validRoles = ['STUDENT', 'OFFICER'];
      if (!validRoles.includes(role) || (role === 'OFFICER' && !process.env.ALLOW_PUBLIC_OFFICER_REGISTRATION)) {
        return res.status(400).json({ message: 'Registration is only available for student accounts.' });
      }

      const existingUser = await db.get('SELECT id FROM users WHERE LOWER(email) = ?', [email]);
      if (existingUser) {
        return res.status(409).json({ message: 'An account with this email already exists.' });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      await db.run(
        `INSERT INTO users (email, password_hash, name, role, cnic, cgpa, income, discipline, degree, province)
         VALUES (?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, NULL)`,
        [email, passwordHash, name, role]
      );

      return res.status(201).json({
        message: 'Account created successfully. You can sign in now.'
      });
    } catch (error) {
      console.error('Registration error:', error);
      return res.status(500).json({ message: 'Unable to create a new account.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const email = String(req.body.email || '').trim().toLowerCase();
      const password = String(req.body.password || '');

      if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required.' });
      }

      const userRow = await db.get('SELECT * FROM users WHERE email = ?', [email]);
      if (!userRow) {
        return res.status(401).json({ message: 'Access denied: email or password is incorrect.' });
      }

      const passwordMatches = await bcrypt.compare(password, userRow.password_hash);
      if (!passwordMatches) {
        return res.status(401).json({ message: 'Access denied: email or password is incorrect.' });
      }

      const user = {
        id: userRow.id,
        email: userRow.email,
        name: userRow.name,
        role: userRow.role,
        cnic: userRow.cnic,
        cgpa: userRow.cgpa,
        income: userRow.income,
        discipline: userRow.discipline,
        degree: userRow.degree,
        province: userRow.province
      };

      const token = signToken(user);
      return res.json({ token, user });
    } catch (error) {
      console.error('Login error:', error);
      return res.status(500).json({ message: 'Unable to authenticate user.' });
    }
  });

  app.get('/api/auth/profile', authenticate, async (req, res) => {
    try {
      const userRow = await db.get('SELECT * FROM users WHERE email = ?', [req.user.email]);
      if (!userRow) {
        return res.status(404).json({ message: 'User not found.' });
      }

      res.json({
        user: {
          id: userRow.id,
          email: userRow.email,
          name: userRow.name,
          role: userRow.role,
          cnic: userRow.cnic,
          cgpa: userRow.cgpa,
          income: userRow.income,
          discipline: userRow.discipline,
          degree: userRow.degree,
          province: userRow.province
        }
      });
    } catch (error) {
      console.error('Profile lookup error:', error);
      res.status(500).json({ message: 'Unable to load profile.' });
    }
  });

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      environment: env,
      timestamp: new Date().toISOString()
    });
  });

  app.use(express.static(path.join(__dirname)));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }
    return res.sendFile(path.join(__dirname, 'index.html'));
  });

  app.use((error, req, res, next) => {
    console.error('Unhandled server error:', error);
    res.status(500).json({ message: 'Internal server error.' });
  });

  app.listen(port, () => {
    console.log(`ScholarAssist backend running on http://localhost:${port}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
