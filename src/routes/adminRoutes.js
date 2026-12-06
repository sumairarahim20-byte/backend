import express from 'express';
import {
  adminCreditUserWallet,
  adminToggleWalletFreeze,
  getAdminOverview,
  listAdminUsers,
  listAdminWallets,
  listProviderApplications,
  reviewProviderVerification,
  toggleUserActive,
} from '../controllers/adminController.js';
import { listBookings } from '../controllers/bookingController.js';
import { listPayments } from '../controllers/walletPaymentController.js';
import { listReviews } from '../controllers/reviewController.js';
import { verifyAdmin } from '../middleware/auth.js';

const router = express.Router();

router.use(...verifyAdmin);

router.get('/overview', getAdminOverview);
router.get('/users', listAdminUsers);
router.patch('/users/:id/toggle-active', toggleUserActive);
router.get('/providers', listProviderApplications);
router.patch('/providers/:id/verify', reviewProviderVerification);
router.get('/bookings', listBookings);
router.get('/payments', listPayments);
router.get('/wallets', listAdminWallets);
router.post('/wallets/:userId/credit', adminCreditUserWallet);
router.patch('/wallets/:walletId/toggle-freeze', adminToggleWalletFreeze);
router.get('/reviews', listReviews);

export default router;
