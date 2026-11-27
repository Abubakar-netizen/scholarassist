const jwt = require('jsonwebtoken');
const { jwtSecret } = require('./config');

const JWT_SECRET = jwtSecret;

function signToken(user) {
  const crypto = require('crypto');
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      jti: crypto.randomUUID()
    },
    JWT_SECRET,
    { expiresIn: '8h' }
  );
}

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.substring(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Authentication required. Please sign in to continue.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token. Please sign in again.' });
  }
}

function requireRole(role) {
  return function (req, res, next) {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({
        message: `Access denied. This operation requires ${role === 'OFFICER' ? 'Scholarship Review Officer' : 'student'} privileges.`
      });
    }

    next();
  };
}

module.exports = { authenticate, requireRole, signToken };
