import express from 'express';
import { changePassword, getMe, updateProfile } from '../controllers/authController.js';
import { authenticateUser } from '../middleware/auth.js';
import { changePasswordSchema, updateProfileSchema, validateBody } from '../validators/schemas.js';

const router = express.Router();

router.use(authenticateUser);
router.get('/profile', getMe);
router.patch('/profile', validateBody(updateProfileSchema), updateProfile);
router.patch('/password', validateBody(changePasswordSchema), changePassword);

export default router;
