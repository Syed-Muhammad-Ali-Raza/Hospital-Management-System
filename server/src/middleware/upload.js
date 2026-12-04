import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const uploadsRoot = path.resolve(__dirname, '../../', env.uploadDir);
if (!env.isVercel) {
  fs.mkdirSync(uploadsRoot, { recursive: true });
}

const allowedMimeTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadsRoot),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
    const safeBase = path.basename(file.originalname, extension).replace(/[^a-z0-9-_]/gi, '-').slice(0, 50);
    callback(null, `${Date.now()}-${crypto.randomUUID()}-${safeBase || 'document'}${extension}`);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return callback(ApiError.badRequest('Only PDF, JPG, PNG, WEBP, DOC and DOCX files are allowed'));
    }
    return callback(null, true);
  },
});
