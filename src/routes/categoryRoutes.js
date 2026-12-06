import express from 'express';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../controllers/catalogController.js';
import { verifyAdmin } from '../middleware/auth.js';

const router = express.Router();

router.get('/', listCategories);
router.post('/', ...verifyAdmin, createCategory);
router.patch('/:id', ...verifyAdmin, updateCategory);
router.delete('/:id', ...verifyAdmin, deleteCategory);

export default router;
