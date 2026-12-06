import express from 'express';
import {
  applyOrUpdateProvider,
  getMyProviderProfile,
  getPrivateVerificationDocument,
  getProviderDashboardStats,
  getPublicProviderProfile,
  listVerifiedProviders,
  updateAvailability,
  uploadVerificationDocs,
} from '../controllers/providerController.js';
import { authenticateUser, authorizeRoles } from '../middleware/auth.js';
import { verificationUpload } from '../middleware/upload.js';
import { availabilitySchema, providerApplySchema, validateBody } from '../validators/schemas.js';

const router = express.Router();

// Public verified provider discovery
router.get('/', listVerifiedProviders);
router.get('/me/profile', authenticateUser, authorizeRoles('provider'), getMyProviderProfile);
router.get('/me/dashboard', authenticateUser, authorizeRoles('provider'), getProviderDashboardStats);
router.post('/apply', authenticateUser, authorizeRoles('provider'), validateBody(providerApplySchema), applyOrUpdateProvider);
router.post(
  '/documents',
  authenticateUser,
  authorizeRoles('provider'),
  verificationUpload.array('documents', 5),
  uploadVerificationDocs
);
router.put('/availability', authenticateUser, authorizeRoles('provider'), validateBody(availabilitySchema), updateAvailability);
router.get('/:providerUserId/documents/:docId', authenticateUser, getPrivateVerificationDocument);
router.get('/:providerUserId', getPublicProviderProfile);

export default router;
