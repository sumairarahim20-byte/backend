import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { ProviderAvailability } from '../models/ProviderAvailability.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { User } from '../models/User.js';
import { signToken } from '../middleware/auth.js';
import { ensureWallet } from '../services/walletService.js';
import { AppError, asyncHandler } from '../utils/errors.js';

function verifyAdminInviteCode(providedCode) {
  if (!env.adminInviteCode) {
    throw new AppError(
      'Admin registration is disabled because ADMIN_INVITE_CODE is not configured on the server.',
      403,
      'ADMIN_SIGNUP_DISABLED'
    );
  }
  const a = Buffer.from(String(providedCode || ''), 'utf8');
  const b = Buffer.from(env.adminInviteCode, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError('Invalid admin invite code.', 403, 'INVALID_ADMIN_INVITE_CODE');
  }
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, city, area, address, role, preferredLanguage, adminInviteCode } = req.body;

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
  }

  if (role === 'admin') {
    verifyAdminInviteCode(adminInviteCode);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    phone: phone || '+92-300-0000000',
    city: city || 'Karachi',
    area: area || 'Gulshan-e-Iqbal',
    address: address || '',
    role,
    preferredLanguage: preferredLanguage || 'en',
  });

  await ensureWallet(user._id);

  if (role === 'provider') {
    await ProviderProfile.create({
      user: user._id,
      businessName: `${name} Services`,
      bio: 'New service specialist completing verification.',
      city: user.city,
      operatingAreas: [user.area],
      verificationStatus: 'Pending',
    });

    const defaultDays = [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      provider: user._id,
      dayOfWeek,
      isAvailableDay: true,
      slots: [
        { startTime: '09:00', endTime: '10:00', isAvailable: true },
        { startTime: '11:00', endTime: '12:00', isAvailable: true },
        { startTime: '14:00', endTime: '15:00', isAvailable: true },
        { startTime: '16:00', endTime: '17:00', isAvailable: true },
      ],
    }));
    await ProviderAvailability.insertMany(defaultDays);
  }

  const token = signToken(user);

  res.status(201).json({
    success: true,
    token,
    user: user.toSafeObject(),
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  if (!user || !user.isActive) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  await ensureWallet(user._id);
  const token = signToken(user);

  res.json({
    success: true,
    token,
    user: user.toSafeObject(),
  });
});

export const logout = asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully.',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const wallet = await ensureWallet(req.user._id);
  let providerProfile = null;
  if (req.user.role === 'provider') {
    providerProfile = await ProviderProfile.findOne({ user: req.user._id })
      .populate('categories', 'name nameUr slug')
      .populate('services', 'title titleUr basePrice');
  }

  res.json({
    success: true,
    user: req.user.toSafeObject(),
    walletBalance: wallet.balance,
    providerProfile,
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const updates = {};
  for (const field of ['name', 'phone', 'city', 'area', 'address', 'preferredLanguage']) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const updated = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  });

  res.json({
    success: true,
    user: updated.toSafeObject(),
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');

  const match = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!match) {
    throw new AppError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();

  res.json({
    success: true,
    message: 'Password updated successfully.',
  });
});
