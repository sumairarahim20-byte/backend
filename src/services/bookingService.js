import crypto from 'crypto';
import { Booking } from '../models/Booking.js';
import { getNextSequence } from '../models/BookingCounter.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { ProviderAvailability } from '../models/ProviderAvailability.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Service } from '../models/Service.js';
import { AppError } from '../utils/errors.js';
import { isValidObjectId } from '../utils/sanitize.js';
import { createNotification } from './notificationService.js';
import { refundBookingPayment } from './walletService.js';

export const ALLOWED_TRANSITIONS = {
  Requested: ['Accepted', 'Cancelled'],
  Accepted: ['On the way', 'Cancelled'],
  'On the way': ['In Progress', 'Cancelled'],
  'In Progress': ['Completed'],
  Completed: [],
  Cancelled: [],
};

const NOTIFICATION_BY_STATUS = {
  Accepted: {
    type: 'booking_accepted',
    title: 'Booking Accepted',
    titleUr: 'بکنگ منظور ہو گئی',
    message: (tn) => `Your booking ${tn} has been accepted by the verified provider.`,
    messageUr: (tn) => `آپ کی بکنگ ${tn} منظور کر لی گئی ہے۔`,
  },
  'On the way': {
    type: 'provider_on_the_way',
    title: 'Provider On The Way',
    titleUr: 'فراہم کنندہ راستے میں ہے',
    message: (tn) => `Your provider is on the way for booking ${tn}.`,
    messageUr: (tn) => `بکنگ ${tn} کے لیے فراہم کنندہ راستے میں ہے۔`,
  },
  'In Progress': {
    type: 'work_started',
    title: 'Work Started',
    titleUr: 'کام شروع ہو گیا',
    message: (tn) => `Work is now in progress for booking ${tn}.`,
    messageUr: (tn) => `بکنگ ${tn} پر کام شروع ہو چکا ہے۔`,
  },
  Completed: {
    type: 'work_completed',
    title: 'Service Completed',
    titleUr: 'سروس مکمل ہو گئی',
    message: (tn) => `Booking ${tn} is completed. You can now pay and leave a review.`,
    messageUr: (tn) => `بکنگ ${tn} مکمل ہو گئی ہے۔ اب آپ ادائیگی اور ریویو دے سکتے ہیں۔`,
  },
  Cancelled: {
    type: 'booking_cancelled',
    title: 'Booking Cancelled',
    titleUr: 'بکنگ منسوخ کر دی گئی',
    message: (tn) => `Booking ${tn} has been cancelled.`,
    messageUr: (tn) => `بکنگ ${tn} منسوخ کر دی گئی ہے۔`,
  },
};

export async function createBookingRecord({ customer, payload }) {
  const { serviceId, providerId, description, address, area, city, bookingDate, bookingTime } = payload;

  if (!isValidObjectId(serviceId) || !isValidObjectId(providerId)) {
    throw new AppError('Invalid service or provider ID.', 400, 'INVALID_ID');
  }

  const service = await Service.findById(serviceId).populate('category');
  if (!service || !service.isActive) {
    throw new AppError('Selected service is not available.', 404, 'SERVICE_NOT_FOUND');
  }

  const providerProfile = await ProviderProfile.findOne({ user: providerId }).populate('user');
  if (!providerProfile || !providerProfile.user || !providerProfile.user.isActive) {
    throw new AppError('Provider not found.', 404, 'PROVIDER_NOT_FOUND');
  }

  if (providerProfile.verificationStatus !== 'Approved') {
    throw new AppError('Only verified providers can receive bookings.', 400, 'PROVIDER_NOT_VERIFIED');
  }

  if (!providerProfile.isAcceptingJobs) {
    throw new AppError('Provider is currently not accepting new jobs.', 400, 'PROVIDER_UNAVAILABLE');
  }

  if (String(customer._id) === String(providerId)) {
    throw new AppError('You cannot book yourself as a provider.', 400, 'SELF_BOOKING_FORBIDDEN');
  }

  // Validate availability schedule if provider has configured days
  const dateObj = new Date(`${bookingDate}T00:00:00Z`);
  if (Number.isNaN(dateObj.getTime())) {
    throw new AppError('Invalid booking date.', 400, 'INVALID_DATE');
  }
  const dayOfWeek = dateObj.getUTCDay();
  const availability = await ProviderAvailability.findOne({ provider: providerId, dayOfWeek });
  if (availability) {
    if (!availability.isAvailableDay) {
      throw new AppError('Provider is unavailable on the selected day.', 409, 'SLOT_UNAVAILABLE');
    }
    if (availability.slots.length > 0) {
      const matchingSlot = availability.slots.find(
        (s) => s.startTime === bookingTime && s.isAvailable
      );
      if (!matchingSlot) {
        throw new AppError(
          'Selected time slot is not available in the provider schedule.',
          409,
          'SLOT_UNAVAILABLE'
        );
      }
    }
  }

  // Check active slot conflict before allocating tracking sequence
  const existingConflict = await Booking.findOne({
    provider: providerId,
    bookingDate,
    bookingTime,
    bookingStatus: { $in: ['Requested', 'Accepted', 'On the way', 'In Progress'] },
  });
  if (existingConflict) {
    throw new AppError(
      'This provider already has an active booking at the selected date and time.',
      409,
      'SLOT_CONFLICT'
    );
  }

  const seq = await getNextSequence('booking_2026');
  const trackingNumber = `SH-2026-${String(seq).padStart(4, '0')}`;
  const publicTrackingToken = crypto.randomBytes(24).toString('hex');

  let booking;
  try {
    booking = await Booking.create({
      trackingNumber,
      publicTrackingToken,
      customer: customer._id,
      provider: providerId,
      service: service._id,
      category: service.category._id || service.category,
      description,
      address,
      area,
      city,
      bookingDate,
      bookingTime,
      price: service.basePrice, // Backend-authoritative pricing
      paymentStatus: 'Unpaid',
      bookingStatus: 'Requested',
    });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.provider) {
      throw new AppError(
        'Concurrent booking conflict: this slot was just booked.',
        409,
        'SLOT_CONFLICT'
      );
    }
    throw err;
  }

  // Append permanent initial status history
  await BookingStatusHistory.create({
    booking: booking._id,
    previousStatus: null,
    newStatus: 'Requested',
    updatedBy: customer._id,
    updatedByRole: customer.role,
    note: 'Booking requested by customer',
  });

  // Notify verified provider in MongoDB
  await createNotification({
    recipient: providerId,
    recipientRole: 'provider',
    title: 'New Booking Request',
    titleUr: 'نئی بکنگ کی درخواست',
    message: `New ${service.title} booking (${trackingNumber}) in ${area} on ${bookingDate} at ${bookingTime}.`,
    messageUr: `${area} میں ${service.title} کی نئی بکنگ (${trackingNumber}) موصول ہوئی ہے۔`,
    type: 'new_booking',
    relatedBooking: booking._id,
  });

  return booking;
}

export async function transitionBookingStatus({ booking, actor, nextStatus, note = '' }) {
  const currentStatus = booking.bookingStatus;

  if (actor.role === 'customer') {
    if (nextStatus !== 'Cancelled') {
      throw new AppError(
        'Customers cannot transition booking to this status.',
        403,
        'FORBIDDEN_STATUS_TRANSITION'
      );
    }
    if (!['Requested', 'Accepted'].includes(currentStatus)) {
      throw new AppError(
        `Bookings in "${currentStatus}" status can no longer be cancelled by customer.`,
        400,
        'INVALID_TRANSITION'
      );
    }
  } else if (actor.role === 'provider') {
    if (String(booking.provider) !== String(actor._id)) {
      throw new AppError('Only the assigned provider can update this booking.', 403, 'FORBIDDEN');
    }
    const profile = await ProviderProfile.findOne({ user: actor._id });
    if (!profile || profile.verificationStatus !== 'Approved') {
      throw new AppError('Only verified providers can update job statuses.', 403, 'PROVIDER_NOT_VERIFIED');
    }
  }

  const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      `Invalid status transition from "${currentStatus}" to "${nextStatus}".`,
      400,
      'INVALID_TRANSITION'
    );
  }

  booking.bookingStatus = nextStatus;
  if (nextStatus === 'Cancelled' && note) {
    booking.cancellationReason = note;
  }
  await booking.save();

  // Append immutable history entry
  await BookingStatusHistory.create({
    booking: booking._id,
    previousStatus: currentStatus,
    newStatus: nextStatus,
    updatedBy: actor._id,
    updatedByRole: actor.role,
    note: note || `Status updated to ${nextStatus}`,
  });

  if (nextStatus === 'Completed') {
    await ProviderProfile.updateOne(
      { user: booking.provider },
      { $inc: { completedJobsCount: 1 } }
    );
  }

  if (nextStatus === 'Cancelled' && booking.paymentStatus === 'Paid') {
    await refundBookingPayment({ booking });
  }

  // Persist MongoDB notifications
  const meta = NOTIFICATION_BY_STATUS[nextStatus];
  if (meta) {
    await createNotification({
      recipient: booking.customer,
      recipientRole: 'customer',
      title: meta.title,
      titleUr: meta.titleUr,
      message: meta.message(booking.trackingNumber),
      messageUr: meta.messageUr(booking.trackingNumber),
      type: meta.type,
      relatedBooking: booking._id,
    });

    if (nextStatus === 'Cancelled' && String(actor._id) !== String(booking.provider)) {
      await createNotification({
        recipient: booking.provider,
        recipientRole: 'provider',
        title: meta.title,
        titleUr: meta.titleUr,
        message: meta.message(booking.trackingNumber),
        messageUr: meta.messageUr(booking.trackingNumber),
        type: meta.type,
        relatedBooking: booking._id,
      });
    }
  }

  return booking;
}
