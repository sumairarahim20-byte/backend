import { Booking } from '../models/Booking.js';

/**
 * Computes fresh aggregate stats for smart polling endpoints.
 * Keeps database queries lightweight and stateless.
 */
export async function getSystemHeartbeatSummary() {
  const [totalBookings, activeBookings] = await Promise.all([
    Booking.countDocuments(),
    Booking.countDocuments({
      bookingStatus: { $in: ['Requested', 'Accepted', 'On the way', 'In Progress'] },
    }),
  ]);
  return {
    totalBookings,
    activeBookings,
    checkedAt: new Date().toISOString(),
  };
}
