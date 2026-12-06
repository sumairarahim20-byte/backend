import express from 'express';
import { changePassword, getMe, login, logout, register, updateProfile } from '../controllers/authController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { changePasswordSchema, loginSchema, registerSchema, updateProfileSchema, validateBody } from '../validators/schemas.js';

const router = express.Router();

router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/logout', authenticateUser, logout);
router.get('/me', authenticateUser, getMe);
router.patch('/profile', authenticateUser, validateBody(updateProfileSchema), updateProfile);
router.patch('/change-password', authenticateUser, validateBody(changePasswordSchema), changePassword);

export default router;
