import mongoose from 'mongoose';
import { AppError } from './security.ts';

export function requireNonEmptyString(value: unknown, fieldLabel: string, maxLen = 200): string {
  if (typeof value !== 'string') {
    throw new AppError(`${fieldLabel} is required.`, 400, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new AppError(`${fieldLabel} cannot be empty.`, 400, 'VALIDATION_ERROR');
  }
  if (trimmed.length > maxLen) {
    throw new AppError(`${fieldLabel} must be ${maxLen} characters or less.`, 400, 'VALIDATION_ERROR');
  }
  return trimmed;
}

export function optionalString(value: unknown, maxLen = 500): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new AppError('Invalid text field value.', 400, 'VALIDATION_ERROR');
  }
  return value.trim().slice(0, maxLen);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function optionalValidEmail(value: unknown, fieldLabel = 'Email'): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new AppError(`${fieldLabel} must be a valid email address.`, 400, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > 160 || !EMAIL_PATTERN.test(trimmed)) {
    throw new AppError(`Please enter a valid ${fieldLabel.toLowerCase()} address.`, 400, 'VALIDATION_ERROR');
  }
  return trimmed;
}

export function requireValidEmail(value: unknown, fieldLabel = 'Email'): string {
  const email = optionalValidEmail(value, fieldLabel);
  if (!email) {
    throw new AppError(`${fieldLabel} is required.`, 400, 'VALIDATION_ERROR');
  }
  return email;
}

export function requireDateString(value: unknown, fieldLabel = 'Date'): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    throw new AppError(`${fieldLabel} must be a valid YYYY-MM-DD date.`, 400, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new AppError(`${fieldLabel} is not a valid calendar date.`, 400, 'VALIDATION_ERROR');
  }
  return trimmed;
}

export function requireObjectId(value: unknown, fieldLabel = 'ID'): mongoose.Types.ObjectId {
  if (typeof value !== 'string' || !mongoose.Types.ObjectId.isValid(value.trim())) {
    throw new AppError(`Invalid ${fieldLabel}.`, 400, 'VALIDATION_ERROR');
  }
  return new mongoose.Types.ObjectId(value.trim());
}

export function requirePositiveInt(value: unknown, fieldLabel: string): number {
  const num = typeof value === 'string' ? Number(value) : value;
  if (typeof num !== 'number' || !Number.isInteger(num) || num < 1) {
    throw new AppError(`${fieldLabel} must be a whole number of at least 1.`, 400, 'VALIDATION_ERROR');
  }
  return num;
}

export function requireNonNegativeNumber(value: unknown, fieldLabel: string): number {
  const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof num !== 'number' || !Number.isFinite(num) || num < 0) {
    throw new AppError(`${fieldLabel} must be a valid non-negative amount.`, 400, 'VALIDATION_ERROR');
  }
  return Math.round(num * 100) / 100;
}

export function requirePositiveNumber(value: unknown, fieldLabel: string): number {
  const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof num !== 'number' || !Number.isFinite(num) || num <= 0) {
    throw new AppError(`${fieldLabel} must be greater than zero.`, 400, 'VALIDATION_ERROR');
  }
  return Math.round(num * 100) / 100;
}

export function requireEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fieldLabel: string
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new AppError(
      `${fieldLabel} must be one of: ${allowed.join(', ')}.`,
      400,
      'VALIDATION_ERROR'
    );
  }
  return value as T;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const MAX_PHOTO_BYTES = 750 * 1024; // 750 KB binary limit after client resize

export function optionalPhotoDataUrl(value: unknown, fieldLabel = 'Photo'): string {
  if (value === undefined || value === null || value === '') {
    return '';
  }
  if (typeof value !== 'string') {
    throw new AppError(`${fieldLabel} must be a valid image.`, 400, 'VALIDATION_ERROR');
  }

  const trimmed = value.trim();
  if (!trimmed) return '';

  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(trimmed);
  if (!match) {
    throw new AppError(
      `${fieldLabel} must be a JPEG, PNG, or WebP image.`,
      400,
      'INVALID_IMAGE_FORMAT'
    );
  }

  const format = match[1] === 'jpg' ? 'jpeg' : match[1];
  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_PHOTO_BYTES) {
    throw new AppError(
      `${fieldLabel} exceeds the 750 KB size limit. Please choose a smaller photo.`,
      400,
      'IMAGE_TOO_LARGE'
    );
  }

  const isJpeg =
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  const magicValid =
    (format === 'jpeg' && isJpeg) ||
    (format === 'png' && isPng) ||
    (format === 'webp' && isWebp);

  if (!magicValid) {
    throw new AppError(
      `${fieldLabel} file contents do not match a valid JPEG, PNG, or WebP image.`,
      400,
      'INVALID_IMAGE_CONTENT'
    );
  }

  return `data:image/${format};base64,${base64Data}`;
}

