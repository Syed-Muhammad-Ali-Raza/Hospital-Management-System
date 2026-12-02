import { Router } from 'express';
import {
  listPrescriptions, getPrescription, createPrescription, cancelPrescription, dispensePrescription,
} from '../controllers/opdController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { prescriptionSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/', authorize('pharmacy', 'view'), asyncHandler(listPrescriptions));
router.post('/', authorize('opd_ipd', 'create'), validate({ body: prescriptionSchema }), asyncHandler(createPrescription));
router.get('/:id', authorize('pharmacy', 'view'), asyncHandler(getPrescription));
router.patch('/:id/cancel', authorize('opd_ipd', 'edit'), asyncHandler(cancelPrescription));
router.post('/:id/dispense', authorize('pharmacy', 'edit'), asyncHandler(dispensePrescription));

export default router;
