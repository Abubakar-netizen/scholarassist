const path = require('path');
require('dotenv').config();

const env = process.env.NODE_ENV || 'development';

function getRequiredEnv(name) {
  const value = process.env[name];
  if (env === 'production' && !value) {
    throw new Error(`Environment variable ${name} is required in production.`);
  }
  return value;
}

const jwtSecret = env === 'production'
  ? getRequiredEnv('JWT_SECRET')
  : process.env.JWT_SECRET || 'dev-jwt-secret-change-me';
const adminEmail = env === 'production'
  ? getRequiredEnv('ADMIN_EMAIL')
  : process.env.ADMIN_EMAIL || 'admin@scholarassist.local';
const adminPassword = env === 'production'
  ? getRequiredEnv('ADMIN_PASSWORD')
  : process.env.ADMIN_PASSWORD || 'Admin#2026';

if (env === 'production' && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters long in production.');
}

if (env === 'production' && adminPassword.length < 12) {
  throw new Error('ADMIN_PASSWORD must be at least 12 characters long in production.');
}

module.exports = {
  env,
  port: Number(process.env.PORT || 3000),
  corsOrigin: process.env.CORS_ORIGIN || (env === 'production' ? false : '*'),
  databasePath: process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'scholarassist.db'),
  jwtSecret,
  allowSeedData: process.env.ALLOW_SEED_DATA === 'true' || env !== 'production',
  allowPublicOfficerRegistration: process.env.ALLOW_PUBLIC_OFFICER_REGISTRATION === 'true',
  systemAdmin: {
    name: process.env.ADMIN_NAME || 'System Administrator',
    email: adminEmail,
    password: adminPassword
  }
};
