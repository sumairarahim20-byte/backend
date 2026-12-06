import crypto from 'crypto';
import mongoose from 'mongoose';
import { canUseTransactions } from '../config/db.js';
import { Booking } from '../models/Booking.js';
import { getNextSequence } from '../models/BookingCounter.js';
import { Payment } from '../models/Payment.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { AppError } from '../utils/errors.js';
import { isValidObjectId } from '../utils/sanitize.js';
import { createNotification } from './notificationService.js';

export async function ensureWallet(userId, session = null) {
  let wallet = await Wallet.findOne({ user: userId }).session(session);
  if (!wallet) {
    const created = await Wallet.create(
      [{ user: userId, balance: 0, currency: 'PKR', isSimulated: true }],
      session ? { session } : undefined
    );
    wallet = created[0];
  }
  return wallet;
}

export async function creditDemoWallet({ userId, amount, description = 'Demo Sahulat Wallet Credit' }) {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 200000) {
    throw new AppError('Credit amount must be between 1 and 200,000 PKR.', 400, 'INVALID_AMOUNT');
  }

  await ensureWallet(userId);
  const wallet = await Wallet.findOneAndUpdate(
    { user: userId, isFrozen: false },
    { $inc: { balance: amount } },
    { new: true }
  );

  if (!wallet) {
    throw new AppError('Wallet is frozen or unavailable.', 403, 'WALLET_FROZEN');
  }

  const reference = `TXN-CR-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const tx = await WalletTransaction.create({
    wallet: wallet._id,
    user: userId,
    type: 'Credit',
    amount,
    balanceBefore: wallet.balance - amount,
    balanceAfter: wallet.balance,
    reference,
    description: `${description} (Simulated)`,
    isSimulated: true,
  });

  return { wallet, transaction: tx };
}

export async function payBookingWithWallet({ customerId, bookingId, idempotencyKey }) {
  if (!isValidObjectId(bookingId)) {
    throw new AppError('Invalid booking ID.', 400, 'INVALID_ID');
  }

  // 1. Idempotency replay check first
  const existingPayment = await Payment.findOne({ idempotencyKey });
  if (existingPayment) {
    if (
      String(existingPayment.customer) !== String(customerId) ||
      String(existingPayment.booking) !== String(bookingId)
    ) {
      throw new AppError('Idempotency key mismatch for this booking.', 409, 'IDEMPOTENCY_CONFLICT');
    }
    const wallet = await ensureWallet(customerId);
    return {
      payment: existingPayment,
      walletBalance: wallet.balance,
      idempotentReplay: true,
    };
  }

  const executePayment = async (session) => {
    const booking = await Booking.findById(bookingId).session(session);
    if (!booking) {
      throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
    }

    if (String(booking.customer) !== String(customerId)) {
      throw new AppError('You can only pay for your own bookings.', 403, 'FORBIDDEN');
    }

    if (booking.bookingStatus === 'Cancelled') {
      throw new AppError('Cannot pay for a cancelled booking.', 400, 'BOOKING_CANCELLED');
    }

    if (booking.paymentStatus === 'Paid') {
      const prior = await Payment.findOne({ booking: booking._id, status: 'Completed' }).session(session);
      if (prior) {
        const wallet = await ensureWallet(customerId, session);
        return {
          payment: prior,
          walletBalance: wallet.balance,
          idempotentReplay: true,
        };
      }
      throw new AppError('Booking is already paid.', 409, 'ALREADY_PAID');
    }

    // Backend-authoritative price
    const amount = booking.price;
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError('Invalid booking price.', 400, 'INVALID_AMOUNT');
    }

    await ensureWallet(customerId, session);

    // Atomic conditional debit preventing negative balance even under concurrent requests
    const updatedWallet = await Wallet.findOneAndUpdate(
      { user: customerId, isFrozen: false, balance: { $gte: amount } },
      { $inc: { balance: -amount } },
      { new: true, session }
    );

    if (!updatedWallet) {
      const currentWallet = await Wallet.findOne({ user: customerId }).session(session);
      if (currentWallet?.isFrozen) {
        throw new AppError('Your Sahulat Wallet is currently frozen.', 403, 'WALLET_FROZEN');
      }
      throw new AppError(
        `Insufficient Sahulat Wallet balance. Required: PKR ${amount}.`,
        400,
        'INSUFFICIENT_BALANCE'
      );
    }

    const receiptSeq = await getNextSequence('receipt_2026');
    const receiptNumber = `RCP-2026-${String(receiptSeq).padStart(4, '0')}`;
    const transactionReference = `SW-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    let payment;
    try {
      const createdPayments = await Payment.create(
        [
          {
            receiptNumber,
            booking: booking._id,
            customer: customerId,
            provider: booking.provider,
            amount,
            paymentMethod: 'Sahulat Wallet (Simulated)',
            idempotencyKey,
            transactionReference,
            status: 'Completed',
            isSimulated: true,
            paidAt: new Date(),
          },
        ],
        session ? { session } : undefined
      );
      payment = createdPayments[0];
    } catch (err) {
      if (err.code === 11000 && err.keyPattern?.idempotencyKey) {
        // Concurrent identical retry hit unique index: roll back debit in non-tx mode & return original
        if (!session) {
          await Wallet.updateOne({ _id: updatedWallet._id }, { $inc: { balance: amount } });
        }
        const winner = await Payment.findOne({ idempotencyKey });
        const freshWallet = await Wallet.findOne({ user: customerId });
        return {
          payment: winner,
          walletBalance: freshWallet?.balance ?? updatedWallet.balance,
          idempotentReplay: true,
        };
      }
      if (!session) {
        await Wallet.updateOne({ _id: updatedWallet._id }, { $inc: { balance: amount } });
      }
      throw err;
    }

    await WalletTransaction.create(
      [
        {
          wallet: updatedWallet._id,
          user: customerId,
          type: 'Debit',
          amount,
          balanceBefore: updatedWallet.balance + amount,
          balanceAfter: updatedWallet.balance,
          reference: transactionReference,
          idempotencyKey,
          relatedBooking: booking._id,
          description: `Simulated payment for ${booking.trackingNumber}`,
          isSimulated: true,
        },
      ],
      session ? { session } : undefined
    );

    booking.paymentStatus = 'Paid';
    await booking.save(session ? { session } : undefined);

    return {
      payment,
      booking,
      walletBalance: updatedWallet.balance,
      idempotentReplay: false,
    };
  };

  let result;
  if (canUseTransactions()) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        result = await executePayment(session);
      });
    } finally {
      await session.endSession();
    }
  } else {
    result = await executePayment(null);
  }

  if (!result.idempotentReplay && result.booking) {
    await createNotification({
      recipient: customerId,
      recipientRole: 'customer',
      title: 'Payment Successful',
      titleUr: 'ادائیگی کامیاب ہو گئی',
      message: `Simulated wallet payment of PKR ${result.payment.amount} completed for ${result.booking.trackingNumber}. Receipt: ${result.payment.receiptNumber}.`,
      messageUr: `بکنگ ${result.booking.trackingNumber} کے لیے ${result.payment.amount} روپے کی ادائیگی مکمل ہو گئی۔`,
      type: 'payment_successful',
      relatedBooking: result.booking._id,
    });

    await createNotification({
      recipient: result.booking.provider,
      recipientRole: 'provider',
      title: 'Booking Payment Received',
      titleUr: 'بکنگ کی ادائیگی موصول ہو گئی',
      message: `Customer completed simulated payment of PKR ${result.payment.amount} for ${result.booking.trackingNumber}.`,
      messageUr: `صارف نے بکنگ ${result.booking.trackingNumber} کی ادائیگی مکمل کر دی ہے۔`,
      type: 'payment_successful',
      relatedBooking: result.booking._id,
    });
  }

  return result;
}

export async function refundBookingPayment({ booking }) {
  const payment = await Payment.findOne({ booking: booking._id, status: 'Completed' });
  if (!payment) return null;

  await ensureWallet(booking.customer);
  const wallet = await Wallet.findOneAndUpdate(
    { user: booking.customer },
    { $inc: { balance: payment.amount } },
    { new: true }
  );

  payment.status = 'Refunded';
  await payment.save();

  booking.paymentStatus = 'Refunded';
  await booking.save();

  await WalletTransaction.create({
    wallet: wallet._id,
    user: booking.customer,
    type: 'Refund',
    amount: payment.amount,
    balanceBefore: wallet.balance - payment.amount,
    balanceAfter: wallet.balance,
    reference: `REF-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    relatedBooking: booking._id,
    description: `Simulated refund for cancelled booking ${booking.trackingNumber}`,
    isSimulated: true,
  });

  return payment;
}
