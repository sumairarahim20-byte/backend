import { Booking } from '../models/Booking.js';
import { Payment } from '../models/Payment.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { creditDemoWallet, ensureWallet, payBookingWithWallet } from '../services/walletService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { isValidObjectId } from '../utils/sanitize.js';

export const getMyWallet = asyncHandler(async (req, res) => {
  const wallet = await ensureWallet(req.user._id);
  const transactions = await WalletTransaction.find({ user: req.user._id })
    .populate('relatedBooking', 'trackingNumber bookingStatus')
    .sort({ createdAt: -1 })
    .limit(50);

  res.json({
    success: true,
    wallet,
    transactions,
  });
});

export const creditMyDemoWallet = asyncHandler(async (req, res) => {
  const { amount, description } = req.body;
  const result = await creditDemoWallet({
    userId: req.user._id,
    amount,
    description: description || 'Demo Sahulat Wallet Credit',
  });

  res.status(201).json({
    success: true,
    wallet: result.wallet,
    transaction: result.transaction,
  });
});

export const payForBooking = asyncHandler(async (req, res) => {
  const { bookingId, idempotencyKey } = req.body;
  const result = await payBookingWithWallet({
    customerId: req.user._id,
    bookingId,
    idempotencyKey,
  });

  const populatedPayment = await Payment.findById(result.payment._id)
    .populate({
      path: 'booking',
      select: 'trackingNumber publicTrackingToken bookingDate bookingTime area city price paymentStatus bookingStatus',
      populate: { path: 'service', select: 'title titleUr' },
    })
    .populate('customer', 'name email city')
    .populate('provider', 'name city');

  res.status(result.idempotentReplay ? 200 : 201).json({
    success: true,
    idempotentReplay: result.idempotentReplay,
    walletBalance: result.walletBalance,
    payment: populatedPayment,
  });
});

export const listPayments = asyncHandler(async (req, res) => {
  const query = {};
  if (req.user.role === 'customer') query.customer = req.user._id;
  else if (req.user.role === 'provider') query.provider = req.user._id;

  const payments = await Payment.find(query)
    .populate({
      path: 'booking',
      select: 'trackingNumber publicTrackingToken bookingDate bookingTime area city bookingStatus',
      populate: { path: 'service', select: 'title titleUr' },
    })
    .populate('customer', 'name email')
    .populate('provider', 'name')
    .sort({ paidAt: -1 })
    .limit(100);

  res.json({ success: true, payments });
});

export const getPaymentReceipt = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new AppError('Invalid receipt or booking ID.', 400, 'INVALID_ID');
  }

  let payment = await Payment.findById(id)
    .populate({
      path: 'booking',
      select: 'trackingNumber publicTrackingToken bookingDate bookingTime area city bookingStatus service',
      populate: { path: 'service', select: 'title titleUr' },
    })
    .populate('customer', 'name email city')
    .populate('provider', 'name city');

  if (!payment) {
    payment = await Payment.findOne({ booking: id })
      .populate({
        path: 'booking',
        select: 'trackingNumber publicTrackingToken bookingDate bookingTime area city bookingStatus service',
        populate: { path: 'service', select: 'title titleUr' },
      })
      .populate('customer', 'name email city')
      .populate('provider', 'name city');
  }

  if (!payment) {
    throw new AppError('Payment receipt not found.', 404, 'RECEIPT_NOT_FOUND');
  }

  const userId = String(req.user._id);
  const isOwner =
    req.user.role === 'admin' ||
    String(payment.customer._id || payment.customer) === userId ||
    String(payment.provider._id || payment.provider) === userId;

  if (!isOwner) {
    throw new AppError('Access denied to this payment receipt.', 403, 'FORBIDDEN');
  }

  const booking = await Booking.findById(payment.booking._id || payment.booking).select(
    'trackingNumber publicTrackingToken'
  );

  res.json({
    success: true,
    receipt: {
      receiptNumber: payment.receiptNumber,
      bookingTrackingNumber: booking?.trackingNumber || payment.booking?.trackingNumber,
      publicTrackingToken: booking?.publicTrackingToken || payment.booking?.publicTrackingToken,
      customer: payment.customer?.name,
      provider: payment.provider?.name,
      service: payment.booking?.service?.title,
      amount: payment.amount,
      currency: 'PKR',
      transactionReference: payment.transactionReference,
      paymentMethod: payment.paymentMethod,
      date: payment.paidAt,
      paymentStatus: payment.status,
      isSimulated: true,
      brand: 'Sahulat – One App for Everyday Services',
    },
    payment,
  });
});
