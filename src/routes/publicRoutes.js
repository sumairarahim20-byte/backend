import express from 'express';
import { getPublicTrackingByToken } from '../controllers/publicController.js';

const router = express.Router();

router.get('/track/:token', getPublicTrackingByToken);

export default router;
