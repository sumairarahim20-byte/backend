import express from 'express';
import { getPaymentReceipt, listPayments, payForBooking } from '../controllers/walletPaymentController.js';
import { authenticateUser, authorizeRoles } from '../middleware/auth.js';
import { paymentLimiter } from '../middleware/rateLimit.js';
import { payBookingSchema, validateBody } from '../validators/schemas.js';

const router = express.Router();

router.use(authenticateUser);
router.get('/', listPayments);
router.post('/pay', authorizeRoles('customer'), paymentLimiter, validateBody(payBookingSchema), payForBooking);
router.get('/receipt/:id', getPaymentReceipt);

export default router;
