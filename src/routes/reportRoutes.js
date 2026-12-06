import express from 'express';
import { exportReportCsv, exportReportPdf, getReportPreview } from '../controllers/reportsController.js';
import { verifyAdmin } from '../middleware/auth.js';

const router = express.Router();

router.use(...verifyAdmin);
router.get('/preview', getReportPreview);
router.get('/export/csv', exportReportCsv);
router.get('/export/pdf', exportReportPdf);

export default router;
