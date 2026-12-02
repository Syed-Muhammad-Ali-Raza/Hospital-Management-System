import { Router } from 'express';
import {
  getHospital, updateHospital, getPermissions, updatePermissions, getRoles,
  listAuditLogs, getAuditFilters, backupDatabase,
} from '../controllers/settingsController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { hospitalSettingsSchema, permissionsSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/hospital', asyncHandler(getHospital));
router.put('/hospital', authorize('settings', 'edit'), validate({ body: hospitalSettingsSchema }), asyncHandler(updateHospital));
router.get('/permissions', authorize('settings', 'view'), asyncHandler(getPermissions));
router.put('/permissions', authorize('settings', 'edit'), validate({ body: permissionsSchema }), asyncHandler(updatePermissions));
router.get('/roles', authorize('settings', 'view'), asyncHandler(getRoles));
router.get('/audit-logs/filters', authorize('settings', 'view'), asyncHandler(getAuditFilters));
router.get('/audit-logs', authorize('settings', 'view'), asyncHandler(listAuditLogs));
router.get('/backup', authorize('settings', 'edit'), asyncHandler(backupDatabase));

export default router;
