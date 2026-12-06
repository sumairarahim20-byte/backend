import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { Payment } from '../models/Payment.js';
import { ProviderAvailability } from '../models/ProviderAvailability.js';
import { Review } from '../models/Review.js';
import { createBookingRecord, transitionBookingStatus } from '../services/bookingService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { isValidObjectId } from '../utils/sanitize.js';

export const createBooking = asyncHandler(async (req, res) => {
  const booking = await createBookingRecord({
    customer: req.user,
    payload: req.body,
  });

  const populated = await Booking.findById(booking._id)
    .populate('service', 'title titleUr basePrice durationMinutes')
    .populate('category', 'name nameUr slug')
    .populate('provider', 'name city area');

  res.status(201).json({
    success: true,
    booking: populated,
  });
});

export const listBookings = asyncHandler(async (req, res) => {
  const { status, updatedAfter, lastUpdated, page = 1, limit = 30 } = req.query;
  const query = {};

  if (req.user.role === 'customer') {
    query.customer = req.user._id;
  } else if (req.user.role === 'provider') {
    query.provider = req.user._id;
  } else if (req.user.role !== 'admin') {
    throw new AppError('Unauthorized role.', 403, 'FORBIDDEN');
  }

  if (status && status !== 'All') {
    query.bookingStatus = status;
  }

  const since = updatedAfter || lastUpdated;
  if (since) {
    const parsedDate = new Date(String(since));
    if (!Number.isNaN(parsedDate.getTime())) {
      query.updatedAt = { $gt: parsedDate };
    }
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 30));
  const skip = (pageNum - 1) * limitNum;

  const [bookings, total] = await Promise.all([
    Booking.find(query)
      .populate('service', 'title titleUr basePrice durationMinutes')
      .populate('category', 'name nameUr slug')
      .populate('customer', 'name city area phone')
      .populate('provider', 'name city area phone')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Booking.countDocuments(query),
  ]);

  res.json({
    success: true,
    bookings,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.max(1, Math.ceil(total / limitNum)),
    },
    serverTimestamp: new Date().toISOString(),
  });
});

export const getBookingDetails = asyncHandler(async (req, res) => {
  // req.booking verified by checkBookingOwnership middleware
  const booking = await Booking.findById(req.booking._id)
    .populate('service', 'title titleUr basePrice durationMinutes description')
    .populate('category', 'name nameUr slug')
    .populate('customer', 'name email phone city area')
    .populate('provider', 'name email phone city area');

  const [history, payment, review] = await Promise.all([
    BookingStatusHistory.find({ booking: booking._id })
      .populate('updatedBy', 'name role')
      .sort({ timestamp: 1 }),
    Payment.findOne({ booking: booking._id }),
    Review.findOne({ booking: booking._id }),
  ]);

  res.json({
    success: true,
    booking,
    history,
    payment,
    review,
    serverTimestamp: new Date().toISOString(),
  });
});

export const updateBookingStatus = asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  const updated = await transitionBookingStatus({
    booking: req.booking,
    actor: req.user,
    nextStatus: status,
    note,
  });

  const [populated, history] = await Promise.all([
    Booking.findById(updated._id)
      .populate('service', 'title titleUr basePrice')
      .populate('category', 'name nameUr slug')
      .populate('customer', 'name city area')
      .populate('provider', 'name city area'),
    BookingStatusHistory.find({ booking: updated._id })
      .populate('updatedBy', 'name role')
      .sort({ timestamp: 1 }),
  ]);

  res.json({
    success: true,
    booking: populated,
    history,
  });
});

export const getProviderAvailableSlotsForDate = asyncHandler(async (req, res) => {
  const { providerId } = req.params;
  const { date } = req.query;

  if (!isValidObjectId(providerId)) {
    throw new AppError('Invalid provider ID.', 400, 'INVALID_ID');
  }
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    throw new AppError('Valid date query param (YYYY-MM-DD) is required.', 400, 'INVALID_DATE');
  }

  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const [availability, activeBookings] = await Promise.all([
    ProviderAvailability.findOne({ provider: providerId, dayOfWeek }),
    Booking.find({
      provider: providerId,
      bookingDate: String(date),
      bookingStatus: { $in: ['Requested', 'Accepted', 'On the way', 'In Progress'] },
    }).select('bookingTime'),
  ]);

  const bookedTimes = new Set(activeBookings.map((b) => b.bookingTime));
  const defaultSlots = [
    { startTime: '09:00', endTime: '10:00', isAvailable: true },
    { startTime: '11:00', endTime: '12:00', isAvailable: true },
    { startTime: '14:00', endTime: '15:00', isAvailable: true },
    { startTime: '16:00', endTime: '17:00', isAvailable: true },
    { startTime: '18:00', endTime: '19:00', isAvailable: true },
  ];

  const baseSlots = availability
    ? availability.isAvailableDay
      ? availability.slots
      : []
    : defaultSlots;

  const slots = baseSlots.map((slot) => ({
    startTime: slot.startTime,
    endTime: slot.endTime,
    isBookable: Boolean(slot.isAvailable && !bookedTimes.has(slot.startTime)),
    isBooked: bookedTimes.has(slot.startTime),
  }));

  res.json({
    success: true,
    date,
    dayOfWeek,
    slots,
  });
});
