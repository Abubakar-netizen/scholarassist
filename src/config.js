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

module.exports = {
  env,
  port: Number(process.env.PORT || 3000),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  databasePath: process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'scholarassist.db'),
  jwtSecret: getRequiredEnv('JWT_SECRET') || (env === 'production' ? 'production-secret-must-be-configured' : 'dev-jwt-secret-change-me'),
  allowSeedData: process.env.ALLOW_SEED_DATA === 'true' || env !== 'production',
  allowPublicOfficerRegistration: process.env.ALLOW_PUBLIC_OFFICER_REGISTRATION === 'true',
  systemAdmin: {
    name: process.env.ADMIN_NAME || 'System Administrator',
    email: process.env.ADMIN_EMAIL || (env === 'production' ? undefined : 'admin@scholarassist.local'),
    password: process.env.ADMIN_PASSWORD || (env === 'production' ? undefined : 'Admin#2026')
  }
};
