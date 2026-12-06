import express from 'express';
import {
  createService,
  deleteService,
  getServiceDetail,
  listServices,
  updateService,
} from '../controllers/catalogController.js';
import { verifyAdmin } from '../middleware/auth.js';

const router = express.Router();

router.get('/', listServices);
router.get('/:idOrSlug', getServiceDetail);
router.post('/', ...verifyAdmin, createService);
router.patch('/:id', ...verifyAdmin, updateService);
router.delete('/:id', ...verifyAdmin, deleteService);

export default router;
