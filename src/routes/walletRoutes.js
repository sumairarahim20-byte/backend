import express from 'express';
import { creditMyDemoWallet, getMyWallet } from '../controllers/walletPaymentController.js';
import { authenticateUser } from '../middleware/auth.js';
import { paymentLimiter } from '../middleware/rateLimit.js';
import { validateBody, walletTopupSchema } from '../validators/schemas.js';

const router = express.Router();

router.use(authenticateUser);
router.get('/', getMyWallet);
router.post('/credit', paymentLimiter, validateBody(walletTopupSchema), creditMyDemoWallet);

export default router;
