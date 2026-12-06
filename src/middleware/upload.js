import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { AppError } from '../utils/errors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_BASE_DIR = process.env.VERCEL
  ? '/tmp/sahulat-uploads/verification'
  : path.resolve(__dirname, '../../uploads/verification');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/pdf',
]);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.pdf']);

export const verificationUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new AppError(
          'Invalid file type. Only JPG, PNG, and PDF files up to 5MB are allowed.',
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    cb(null, true);
  },
});

export function saveLocalVerificationFile(buffer, originalName) {
  fs.mkdirSync(UPLOADS_BASE_DIR, { recursive: true });
  const ext = path.extname(originalName || '').toLowerCase();
  const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(10).toString('hex')}${safeExt}`;
  const resolved = path.resolve(UPLOADS_BASE_DIR, uniqueName);

  if (!resolved.startsWith(UPLOADS_BASE_DIR + path.sep)) {
    throw new AppError('Invalid file destination path.', 400, 'INVALID_PATH');
  }

  fs.writeFileSync(resolved, buffer);
  return {
    filename: uniqueName,
    relativePath: uniqueName,
  };
}

export function resolveSafeUploadPath(filename) {
  const cleanName = path.basename(String(filename || ''));
  const resolved = path.resolve(UPLOADS_BASE_DIR, cleanName);
  if (!resolved.startsWith(UPLOADS_BASE_DIR + path.sep)) {
    throw new AppError('Invalid document path.', 400, 'INVALID_PATH');
  }
  return resolved;
}
