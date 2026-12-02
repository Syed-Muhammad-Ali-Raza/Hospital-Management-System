import { Router } from 'express';
import {
  listWards, createWard, updateWard, deleteWard,
} from '../controllers/bedController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { wardSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/', authorize('beds', 'view'), asyncHandler(listWards));
router.post('/', authorize('beds', 'create'), validate({ body: wardSchema }), asyncHandler(createWard));
router.put('/:id', authorize('beds', 'edit'), validate({ body: wardSchema.partial() }), asyncHandler(updateWard));
router.delete('/:id', authorize('beds', 'delete'), asyncHandler(deleteWard));

export default router;
