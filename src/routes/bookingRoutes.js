import express from 'express';
import {
  createBooking,
  getBookingDetails,
  getProviderAvailableSlotsForDate,
  listBookings,
  updateBookingStatus,
} from '../controllers/bookingController.js';
import { authenticateUser, authorizeRoles, checkBookingOwnership } from '../middleware/auth.js';
import { createBookingSchema, updateBookingStatusSchema, validateBody } from '../validators/schemas.js';

const router = express.Router();

router.use(authenticateUser);
router.get('/', listBookings);
router.post('/', authorizeRoles('customer'), validateBody(createBookingSchema), createBooking);
router.get('/slots/:providerId', getProviderAvailableSlotsForDate);
router.get('/:id', checkBookingOwnership, getBookingDetails);
router.patch(
  '/:id/status',
  checkBookingOwnership,
  validateBody(updateBookingStatusSchema),
  updateBookingStatus
);

export default router;
