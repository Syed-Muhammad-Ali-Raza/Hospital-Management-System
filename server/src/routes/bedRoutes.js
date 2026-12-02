import { Router } from 'express';
import {
  listBeds, createBed, updateBed, deleteBed, bedAvailability,
} from '../controllers/bedController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { bedSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/availability', authorize('beds', 'view'), asyncHandler(bedAvailability));
router.get('/', authorize('beds', 'view'), asyncHandler(listBeds));
router.post('/', authorize('beds', 'create'), validate({ body: bedSchema }), asyncHandler(createBed));
router.put('/:id', authorize('beds', 'edit'), validate({ body: bedSchema.partial() }), asyncHandler(updateBed));
router.delete('/:id', authorize('beds', 'delete'), asyncHandler(deleteBed));

export default router;
