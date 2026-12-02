import { Router } from 'express';
import {
  listAppointments, getAppointment, getSlots, createAppointment, updateAppointment,
  updateAppointmentStatus, cancelAppointment,
} from '../controllers/appointmentController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { appointmentSchema, appointmentUpdateSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/slots', authorize('appointments', 'view'), asyncHandler(getSlots));
router.get('/', authorize('appointments', 'view'), asyncHandler(listAppointments));
router.post('/', authorize('appointments', 'create'), validate({ body: appointmentSchema }), asyncHandler(createAppointment));
router.get('/:id', authorize('appointments', 'view'), asyncHandler(getAppointment));
router.put('/:id', authorize('appointments', 'edit'), validate({ body: appointmentUpdateSchema }), asyncHandler(updateAppointment));
router.patch('/:id/status', authorize('appointments', 'edit'), asyncHandler(updateAppointmentStatus));
router.delete('/:id', authorize('appointments', 'edit'), asyncHandler(cancelAppointment));

export default router;
