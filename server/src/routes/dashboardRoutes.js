import { Router } from 'express';
import {
  getStats, getCharts, getTodayAppointments, getAlerts,
} from '../controllers/dashboardController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);
router.use(authorize('dashboard', 'view'));

router.get('/stats', asyncHandler(getStats));
router.get('/charts', asyncHandler(getCharts));
router.get('/today-appointments', asyncHandler(getTodayAppointments));
router.get('/alerts', asyncHandler(getAlerts));

export default router;
