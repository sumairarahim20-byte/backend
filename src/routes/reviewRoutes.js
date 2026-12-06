import express from 'express';
import { createReview, listReviews } from '../controllers/reviewController.js';
import { authenticateUser, authorizeRoles } from '../middleware/auth.js';
import { createReviewSchema, validateBody } from '../validators/schemas.js';

const router = express.Router();

router.get('/', authenticateUser, listReviews);
router.get('/provider/:providerId', (req, _res, next) => {
  req.query.providerId = req.params.providerId;
  next();
}, listReviews);
router.post('/', authenticateUser, authorizeRoles('customer'), validateBody(createReviewSchema), createReview);

export default router;
