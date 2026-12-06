import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Booking } from '../models/Booking.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { isValidObjectId } from '../utils/sanitize.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export const authenticateUser = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token missing.', 401, 'UNAUTHORIZED');
  }

  const decoded = jwt.verify(token, env.jwtSecret);
  if (!decoded?.sub || !isValidObjectId(decoded.sub)) {
    throw new AppError('Invalid token subject.', 401, 'UNAUTHORIZED');
  }

  const user = await User.findById(decoded.sub).select('-passwordHash');
  if (!user || !user.isActive) {
    throw new AppError('User account not found or deactivated.', 401, 'UNAUTHORIZED');
  }

  // Always trust database role, never token/frontend role alone
  req.user = user;
  next();
});

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN')
      );
    }
    next();
  };
}

export const verifyAdmin = [authenticateUser, authorizeRoles('admin')];

export const checkBookingOwnership = asyncHandler(async (req, _res, next) => {
  const bookingId = req.params.id || req.params.bookingId;
  if (!isValidObjectId(bookingId)) {
    throw new AppError('Invalid booking ID.', 400, 'INVALID_ID');
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
  }

  const userId = String(req.user._id);
  const role = req.user.role;

  if (role === 'admin') {
    req.booking = booking;
    return next();
  }

  if (role === 'customer' && String(booking.customer) === userId) {
    req.booking = booking;
    return next();
  }

  if (role === 'provider' && String(booking.provider) === userId) {
    req.booking = booking;
    return next();
  }

  throw new AppError('Access denied to this booking resource.', 403, 'FORBIDDEN');
});

export const checkProviderOwnership = asyncHandler(async (req, _res, next) => {
  const targetProviderUserId = req.params.providerId || req.params.id;
  if (!isValidObjectId(targetProviderUserId)) {
    throw new AppError('Invalid provider ID.', 400, 'INVALID_ID');
  }

  if (req.user.role === 'admin') {
    req.providerProfile = await ProviderProfile.findOne({ user: targetProviderUserId });
    return next();
  }

  if (req.user.role === 'provider' && String(req.user._id) === String(targetProviderUserId)) {
    req.providerProfile = await ProviderProfile.findOne({ user: req.user._id });
    return next();
  }

  throw new AppError('Access denied to this provider resource.', 403, 'FORBIDDEN');
});
