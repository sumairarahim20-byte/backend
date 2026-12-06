import { z } from 'zod';
import { AppError } from '../utils/errors.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(128),
  phone: z.string().trim().min(7).max(25).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  area: z.string().trim().min(2).max(100).optional(),
  address: z.string().trim().max(300).optional(),
  role: z.enum(['customer', 'provider', 'admin']).default('customer'),
  preferredLanguage: z.enum(['en', 'ur']).default('en'),
  adminInviteCode: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().min(7).max(25).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  area: z.string().trim().min(2).max(100).optional(),
  address: z.string().trim().max(300).optional(),
  preferredLanguage: z.enum(['en', 'ur']).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export const createBookingSchema = z.object({
  serviceId: z.string().min(1),
  providerId: z.string().min(1),
  description: z.string().trim().min(5).max(1000),
  address: z.string().trim().min(5).max(300),
  area: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(60).default('Karachi'),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'bookingDate must be YYYY-MM-DD'),
  bookingTime: z.string().regex(/^\d{2}:\d{2}$/, 'bookingTime must be HH:mm'),
});

export const updateBookingStatusSchema = z.object({
  status: z.enum(['Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled']),
  note: z.string().trim().max(500).optional(),
});

export const walletTopupSchema = z.object({
  amount: z.number().finite().positive().max(200000),
  description: z.string().trim().max(200).optional(),
});

export const payBookingSchema = z.object({
  bookingId: z.string().min(1),
  idempotencyKey: z.string().trim().min(8).max(120),
});

export const createReviewSchema = z.object({
  bookingId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(3).max(1000),
});

export const providerApplySchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  bio: z.string().trim().min(10).max(1000),
  experienceYears: z.coerce.number().int().min(0).max(60).default(2),
  cnicNumber: z.string().trim().regex(/^\d{5}-\d{7}-\d{1}$|^\d{13}$/, 'Valid 13-digit CNIC required'),
  city: z.string().trim().min(2).max(60),
  operatingAreas: z.array(z.string().trim().min(2)).min(1),
  categoryIds: z.array(z.string().min(1)).min(1),
  serviceIds: z.array(z.string().min(1)).min(1),
});

export const availabilitySchema = z.object({
  schedule: z.array(
    z.object({
      dayOfWeek: z.number().int().min(0).max(6),
      isAvailableDay: z.boolean(),
      slots: z.array(
        z.object({
          startTime: z.string().regex(/^\d{2}:\d{2}$/),
          endTime: z.string().regex(/^\d{2}:\d{2}$/),
          isAvailable: z.boolean().default(true),
        })
      ),
    })
  ).min(1).max(7),
});

export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new AppError(
          parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
          400,
          'VALIDATION_ERROR',
          parsed.error.issues
        )
      );
    }
    req.body = parsed.data;
    next();
  };
}
