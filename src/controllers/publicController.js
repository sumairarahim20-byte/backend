import { Booking } from '../models/Booking.js';
import { BookingStatusHistory } from '../models/BookingStatusHistory.js';
import { AppError, asyncHandler } from '../utils/errors.js';

export const getPublicTrackingByToken = asyncHandler(async (req, res) => {
  const { token } = req.params;
  if (!token || token.length < 16) {
    throw new AppError('Invalid tracking token.', 400, 'INVALID_TOKEN');
  }

  // Strictly select non-PII fields only!
  const booking = await Booking.findOne({ publicTrackingToken: token })
    .select('trackingNumber bookingStatus category service bookingDate bookingTime updatedAt')
    .populate('category', 'name nameUr')
    .populate('service', 'title titleUr');

  if (!booking) {
    throw new AppError('Tracking record not found.', 404, 'TRACKING_NOT_FOUND');
  }

  const history = await BookingStatusHistory.find({ booking: booking._id })
    .select('previousStatus newStatus timestamp note -_id')
    .sort({ timestamp: 1 });

  res.json({
    success: true,
    tracking: {
      trackingNumber: booking.trackingNumber,
      serviceCategory: booking.category?.name || 'Service',
      serviceCategoryUr: booking.category?.nameUr || '',
      serviceTitle: booking.service?.title || '',
      generalStatus: booking.bookingStatus,
      scheduledDate: booking.bookingDate,
      scheduledTime: booking.bookingTime,
      lastUpdatedAt: booking.updatedAt,
      history,
    },
  });
});
