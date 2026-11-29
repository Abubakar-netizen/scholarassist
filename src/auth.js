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

function createAuthenticateMiddleware(db) {
  return async function authenticate(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.substring(7) : null;

    if (!token) {
      return res.status(401).json({ message: 'Authentication required. Please sign in to continue.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (error) {
      return res.status(401).json({ message: 'Invalid or expired token. Please sign in again.' });
    }

    if (!decoded || typeof decoded !== 'object' || typeof decoded.jti !== 'string' || !Number.isInteger(decoded.exp)) {
      return res.status(401).json({ message: 'Invalid or expired token. Please sign in again.' });
    }

    try {
      const revoked = await db.get(
        'SELECT jti FROM revoked_tokens WHERE jti = ? AND expires_at > ?',
        [decoded.jti, Math.floor(Date.now() / 1000)]
      );
      if (revoked) {
        return res.status(401).json({ message: 'This session has been logged out. Please sign in again.' });
      }
    } catch (error) {
      console.error('Token revocation lookup error:', error);
      return res.status(500).json({ message: 'Unable to verify the authentication session.' });
    }

    req.user = decoded;
    return next();
  };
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

module.exports = { createAuthenticateMiddleware, requireRole, signToken };
