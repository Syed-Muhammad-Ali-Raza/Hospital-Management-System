import { Router } from 'express';
import {
  listVisits, getVisit, createVisit, updateVisit,
} from '../controllers/opdController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { visitSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/visits', authorize('opd_ipd', 'view'), asyncHandler(listVisits));
router.post('/visits', authorize('opd_ipd', 'create'), validate({ body: visitSchema }), asyncHandler(createVisit));
router.get('/visits/:id', authorize('opd_ipd', 'view'), asyncHandler(getVisit));
router.put('/visits/:id', authorize('opd_ipd', 'edit'), asyncHandler(updateVisit));

export default router;
