import { Router } from 'express';
import {
  listDepartments, createDepartment, updateDepartment, deleteDepartment,
} from '../controllers/departmentController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { departmentSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(listDepartments));
router.post('/', authorize('settings', 'create'), validate({ body: departmentSchema }), asyncHandler(createDepartment));
router.put('/:id', authorize('settings', 'edit'), validate({ body: departmentSchema.partial() }), asyncHandler(updateDepartment));
router.delete('/:id', authorize('settings', 'delete'), asyncHandler(deleteDepartment));

export default router;
