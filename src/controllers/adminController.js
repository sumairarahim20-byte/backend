import { Booking } from '../models/Booking.js';
import { Category } from '../models/Category.js';
import { Payment } from '../models/Payment.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Review } from '../models/Review.js';
import { User } from '../models/User.js';
import { Wallet } from '../models/Wallet.js';
import { createNotification } from '../services/notificationService.js';
import { creditDemoWallet } from '../services/walletService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { escapeRegex, isValidObjectId } from '../utils/sanitize.js';

export const getAdminOverview = asyncHandler(async (_req, res) => {
  const [
    totalCustomers,
    totalProviders,
    verifiedProviders,
    pendingApplications,
    totalBookings,
    completedBookings,
    cancelledBookings,
    bookingsByStatusAgg,
    bookingsByCategoryAgg,
    bookingsByAreaAgg,
    revenueOverTimeAgg,
    paidSummaryAgg,
    recentBookings,
    recentReviews,
  ] = await Promise.all([
    User.countDocuments({ role: 'customer' }),
    User.countDocuments({ role: 'provider' }),
    ProviderProfile.countDocuments({ verificationStatus: 'Approved' }),
    ProviderProfile.countDocuments({ verificationStatus: 'Pending' }),
    Booking.countDocuments(),
    Booking.countDocuments({ bookingStatus: 'Completed' }),
    Booking.countDocuments({ bookingStatus: 'Cancelled' }),
    Booking.aggregate([
      { $group: { _id: '$bookingStatus', count: { $sum: 1 } } },
    ]),
    Booking.aggregate([
      {
        $lookup: {
          from: 'categories',
          localField: 'category',
          foreignField: '_id',
          as: 'cat',
        },
      },
      { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
      { $group: { _id: { $ifNull: ['$cat.name', 'Other'] }, count: { $sum: 1 }, revenue: { $sum: '$price' } } },
      { $sort: { count: -1 } },
    ]),
    Booking.aggregate([
      { $group: { _id: '$city', count: { $sum: 1 }, revenue: { $sum: '$price' } } },
      { $sort: { count: -1 } },
    ]),
    Payment.aggregate([
      { $match: { status: 'Completed' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } },
          revenue: { $sum: '$amount' },
          transactions: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 30 },
    ]),
    Payment.aggregate([
      { $match: { status: 'Completed' } },
      { $group: { _id: null, totalRevenue: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Booking.find()
      .populate('customer', 'name city')
      .populate('provider', 'name')
      .populate('service', 'title basePrice')
      .sort({ updatedAt: -1 })
      .limit(10),
    Review.find()
      .populate('customer', 'name')
      .populate('provider', 'name')
      .populate('service', 'title')
      .sort({ createdAt: -1 })
      .limit(8),
  ]);

  const simulatedRevenue = paidSummaryAgg[0]?.totalRevenue || 0;

  res.json({
    success: true,
    stats: {
      totalCustomers,
      totalProviders,
      verifiedProviders,
      pendingApplications,
      totalBookings,
      completedBookings,
      cancelledBookings,
      simulatedRevenue,
      paidTransactions: paidSummaryAgg[0]?.count || 0,
    },
    charts: {
      bookingsByStatus: bookingsByStatusAgg.map((x) => ({ status: x._id, count: x.count })),
      bookingsByCategory: bookingsByCategoryAgg.map((x) => ({ category: x._id, count: x.count, revenue: x.revenue })),
      bookingsByArea: bookingsByAreaAgg.map((x) => ({ area: x._id, count: x.count, revenue: x.revenue })),
      revenueOverTime: revenueOverTimeAgg.map((x) => ({ date: x._id, revenue: x.revenue, transactions: x.transactions })),
    },
    recentBookings,
    recentReviews,
    serverTimestamp: new Date().toISOString(),
  });
});

export const listAdminUsers = asyncHandler(async (req, res) => {
  const { role, q, page = 1, limit = 30 } = req.query;
  const query = {};
  if (role && role !== 'all') query.role = String(role);
  if (q) {
    const rx = new RegExp(escapeRegex(String(q).trim()), 'i');
    query.$or = [{ name: rx }, { email: rx }, { city: rx }, { area: rx }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 30));
  const [users, total] = await Promise.all([
    User.find(query)
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    User.countDocuments(query),
  ]);

  res.json({
    success: true,
    users,
    pagination: { total, page: pageNum, pages: Math.max(1, Math.ceil(total / limitNum)) },
  });
});

export const toggleUserActive = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw new AppError('Invalid user ID.', 400, 'INVALID_ID');
  const user = await User.findById(req.params.id).select('-passwordHash');
  if (!user) throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  if (String(user._id) === String(req.user._id)) {
    throw new AppError('You cannot deactivate your own admin account.', 400, 'SELF_DEACTIVATE');
  }
  user.isActive = !user.isActive;
  await user.save();
  res.json({ success: true, user });
});

export const listProviderApplications = asyncHandler(async (req, res) => {
  const { status, q } = req.query;
  const query = {};
  if (status && status !== 'All') query.verificationStatus = String(status);
  if (q) {
    const rx = new RegExp(escapeRegex(String(q).trim()), 'i');
    query.$or = [{ businessName: rx }, { city: rx }];
  }

  const providers = await ProviderProfile.find(query)
    .select('+documents')
    .populate('user', 'name email phone city area isActive createdAt')
    .populate('categories', 'name slug')
    .populate('services', 'title basePrice')
    .sort({ createdAt: -1 });

  res.json({ success: true, providers });
});

export const reviewProviderVerification = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { decision, rejectionReason = '' } = req.body;
  if (!isValidObjectId(id)) throw new AppError('Invalid provider profile ID.', 400, 'INVALID_ID');
  if (!['Approved', 'Rejected'].includes(decision)) {
    throw new AppError('Decision must be Approved or Rejected.', 400, 'INVALID_DECISION');
  }

  const profile = await ProviderProfile.findOne({
    $or: [{ _id: id }, { user: id }],
  });
  if (!profile) throw new AppError('Provider profile not found.', 404, 'PROVIDER_NOT_FOUND');

  profile.verificationStatus = decision;
  profile.verifiedAt = decision === 'Approved' ? new Date() : null;
  profile.verifiedBy = req.user._id;
  profile.rejectionReason = decision === 'Rejected' ? rejectionReason || 'Documents could not be verified.' : '';
  await profile.save();

  await createNotification({
    recipient: profile.user,
    recipientRole: 'provider',
    title: decision === 'Approved' ? 'Verification Approved' : 'Verification Rejected',
    titleUr: decision === 'Approved' ? 'تصدیق منظور ہو گئی' : 'تصدیق مسترد ہو گئی',
    message:
      decision === 'Approved'
        ? `Congratulations! ${profile.businessName} is now a Verified Sahulat Provider and can accept bookings.`
        : `Your verification application was rejected: ${profile.rejectionReason}`,
    messageUr:
      decision === 'Approved'
        ? 'مبارک ہو! آپ کا پروفائل تصدیق شدہ ہو گیا ہے۔'
        : `آپ کی درخواست مسترد کر دی گئی: ${profile.rejectionReason}`,
    type: decision === 'Approved' ? 'provider_approved' : 'provider_rejected',
  });

  res.json({ success: true, profile });
});

export const listAdminWallets = asyncHandler(async (_req, res) => {
  const wallets = await Wallet.find()
    .populate('user', 'name email role city')
    .sort({ balance: -1 });
  res.json({ success: true, wallets });
});

export const adminCreditUserWallet = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { amount, description } = req.body;
  if (!isValidObjectId(userId)) throw new AppError('Invalid user ID.', 400, 'INVALID_ID');
  const result = await creditDemoWallet({
    userId,
    amount: Number(amount),
    description: description || 'Admin Demo Wallet Adjustment',
  });
  res.json({ success: true, wallet: result.wallet, transaction: result.transaction });
});

export const adminToggleWalletFreeze = asyncHandler(async (req, res) => {
  const { walletId } = req.params;
  if (!isValidObjectId(walletId)) throw new AppError('Invalid wallet ID.', 400, 'INVALID_ID');
  const wallet = await Wallet.findById(walletId);
  if (!wallet) throw new AppError('Wallet not found.', 404, 'NOT_FOUND');
  wallet.isFrozen = !wallet.isFrozen;
  await wallet.save();
  res.json({ success: true, wallet });
});

export const listAdminCategoriesSummary = asyncHandler(async (_req, res) => {
  const categories = await Category.find().sort({ sortOrder: 1 });
  res.json({ success: true, categories });
});
