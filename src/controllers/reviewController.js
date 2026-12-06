import { Booking } from '../models/Booking.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Review } from '../models/Review.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { isValidObjectId } from '../utils/sanitize.js';

export const createReview = asyncHandler(async (req, res) => {
  const { bookingId, rating, comment } = req.body;
  if (!isValidObjectId(bookingId)) {
    throw new AppError('Invalid booking ID.', 400, 'INVALID_ID');
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw new AppError('Booking not found.', 404, 'BOOKING_NOT_FOUND');
  }

  if (String(booking.customer) !== String(req.user._id)) {
    throw new AppError('You can only review your own bookings.', 403, 'FORBIDDEN');
  }

  if (booking.bookingStatus !== 'Completed') {
    throw new AppError('Only completed bookings can be reviewed.', 400, 'BOOKING_NOT_COMPLETED');
  }

  const existing = await Review.findOne({ booking: booking._id });
  if (existing) {
    throw new AppError('A review has already been submitted for this booking.', 409, 'DUPLICATE_REVIEW');
  }

  const review = await Review.create({
    booking: booking._id,
    customer: req.user._id,
    provider: booking.provider,
    service: booking.service,
    rating,
    comment,
  });

  // Recalculate provider aggregate rating & review count
  const stats = await Review.aggregate([
    { $match: { provider: booking.provider } },
    {
      $group: {
        _id: '$provider',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  if (stats.length > 0) {
    await ProviderProfile.updateOne(
      { user: booking.provider },
      {
        $set: {
          averageRating: Number(stats[0].avgRating.toFixed(2)),
          reviewCount: stats[0].count,
        },
      }
    );
  }

  const populated = await Review.findById(review._id)
    .populate('customer', 'name city')
    .populate('provider', 'name')
    .populate('service', 'title')
    .populate('booking', 'trackingNumber');

  res.status(201).json({ success: true, review: populated });
});

export const listReviews = asyncHandler(async (req, res) => {
  const { providerId } = req.query;
  const query = {};

  if (providerId && isValidObjectId(String(providerId))) {
    query.provider = providerId;
  } else if (req.user?.role === 'customer') {
    query.customer = req.user._id;
  } else if (req.user?.role === 'provider') {
    query.provider = req.user._id;
  }

  const reviews = await Review.find(query)
    .populate('customer', 'name city')
    .populate('provider', 'name')
    .populate('service', 'title')
    .populate('booking', 'trackingNumber')
    .sort({ createdAt: -1 })
    .limit(100);

  res.json({ success: true, reviews });
});
