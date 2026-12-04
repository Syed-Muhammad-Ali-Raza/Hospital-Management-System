import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isVercel = Boolean(process.env.VERCEL);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || (isVercel ? 'https://syed-medical-core.vercel.app' : 'http://localhost:5173'),
  databaseUrl: process.env.DATABASE_URL || '',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    name: process.env.DB_NAME || 'hms',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
  },
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  uploadDir: process.env.UPLOAD_DIR || (isVercel ? '/tmp/uploads' : 'uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 5),
  seedAdminEmail: process.env.SEED_ADMIN_EMAIL || 'admin@smc.local',
  seedPassword: process.env.SEED_PASSWORD || 'Password@123',
  isProduction: process.env.NODE_ENV === 'production',
  isVercel,
};
