import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : ephemeralJwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminInviteCode: (process.env.ADMIN_INVITE_CODE || '').trim(),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  appUrl: (process.env.APP_URL || '').trim(),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
};

export function isCloudinaryConfigured() {
  return Boolean(
    env.cloudinary.cloudName &&
    env.cloudinary.apiKey &&
    env.cloudinary.apiSecret
  );
}
