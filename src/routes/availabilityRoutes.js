import express from 'express';
import { getProviderAvailableSlotsForDate } from '../controllers/bookingController.js';
import { updateAvailability } from '../controllers/providerController.js';
import { authenticateUser, authorizeRoles } from '../middleware/auth.js';
import { ProviderAvailability } from '../models/ProviderAvailability.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { isValidObjectId } from '../utils/sanitize.js';
import { availabilitySchema, validateBody } from '../validators/schemas.js';

const router = express.Router();

router.get('/:providerId', asyncHandler(async (req, res) => {
  const { providerId } = req.params;
  if (!isValidObjectId(providerId)) throw new AppError('Invalid provider ID.', 400, 'INVALID_ID');
  const schedule = await ProviderAvailability.find({ provider: providerId }).sort({ dayOfWeek: 1 });
  res.json({ success: true, schedule });
}));

router.get('/:providerId/slots', getProviderAvailableSlotsForDate);
router.put('/', authenticateUser, authorizeRoles('provider'), validateBody(availabilitySchema), updateAvailability);

export default router;
