import { Router } from 'express';
import {
  summary, patientsTrend, revenueTrend, departments, doctors, exportReport,
} from '../controllers/reportController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);
router.use(authorize('reports', 'view'));

router.get('/summary', asyncHandler(summary));
router.get('/patients-trend', asyncHandler(patientsTrend));
router.get('/revenue-trend', asyncHandler(revenueTrend));
router.get('/departments', asyncHandler(departments));
router.get('/doctors', asyncHandler(doctors));
router.get('/export', asyncHandler(exportReport));

export default router;
