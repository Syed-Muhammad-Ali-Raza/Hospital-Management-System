import { Router } from 'express';
import {
  listRooms, createRoom, updateRoom, deleteRoom,
} from '../controllers/bedController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { roomSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/', authorize('beds', 'view'), asyncHandler(listRooms));
router.post('/', authorize('beds', 'create'), validate({ body: roomSchema }), asyncHandler(createRoom));
router.put('/:id', authorize('beds', 'edit'), validate({ body: roomSchema.partial() }), asyncHandler(updateRoom));
router.delete('/:id', authorize('beds', 'delete'), asyncHandler(deleteRoom));

export default router;
