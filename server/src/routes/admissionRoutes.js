import { Router } from 'express';
import {
  listAdmissions, getAdmission, admitPatient, updateAdmission, transferPatient, dischargePatient,
} from '../controllers/admissionController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { admissionSchema, transferSchema, dischargeSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/', authorize('beds', 'view'), asyncHandler(listAdmissions));
router.post('/', authorize('beds', 'create'), validate({ body: admissionSchema }), asyncHandler(admitPatient));
router.get('/:id', authorize('beds', 'view'), asyncHandler(getAdmission));
router.put('/:id', authorize('beds', 'edit'), asyncHandler(updateAdmission));
router.post('/:id/transfer', authorize('beds', 'edit'), validate({ body: transferSchema }), asyncHandler(transferPatient));
router.post('/:id/discharge', authorize('beds', 'edit'), validate({ body: dischargeSchema }), asyncHandler(dischargePatient));

export default router;
