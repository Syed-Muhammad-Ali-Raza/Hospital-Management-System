import { Router } from 'express';
import {
  listUsers, listDoctors, getUser, createUser, updateUser, deleteUser, listAttendance,
  saveAttendance, listShifts, createShift, updateShift, deleteShift, listSchedules,
  createSchedule, updateSchedule, deleteSchedule,
} from '../controllers/staffController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  userCreateSchema, userUpdateSchema, attendanceSchema, shiftSchema, scheduleSchema,
} from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/doctors', asyncHandler(listDoctors));
router.get('/users', authorize('staff', 'view'), asyncHandler(listUsers));
router.post('/users', authorize('staff', 'create'), validate({ body: userCreateSchema }), asyncHandler(createUser));
router.get('/users/:id', authorize('staff', 'view'), asyncHandler(getUser));
router.put('/users/:id', authorize('staff', 'edit'), validate({ body: userUpdateSchema }), asyncHandler(updateUser));
router.delete('/users/:id', authorize('staff', 'delete'), asyncHandler(deleteUser));

router.get('/attendance', authorize('staff', 'view'), asyncHandler(listAttendance));
router.post('/attendance', authorize('staff', 'edit'), validate({ body: attendanceSchema }), asyncHandler(saveAttendance));

router.get('/shifts', authorize('staff', 'view'), asyncHandler(listShifts));
router.post('/shifts', authorize('staff', 'create'), validate({ body: shiftSchema }), asyncHandler(createShift));
router.put('/shifts/:id', authorize('staff', 'edit'), validate({ body: shiftSchema.partial() }), asyncHandler(updateShift));
router.delete('/shifts/:id', authorize('staff', 'delete'), asyncHandler(deleteShift));

router.get('/schedules', authorize('staff', 'view'), asyncHandler(listSchedules));
router.post('/schedules', authorize('staff', 'create'), validate({ body: scheduleSchema }), asyncHandler(createSchedule));
router.put('/schedules/:id', authorize('staff', 'edit'), validate({ body: scheduleSchema.partial() }), asyncHandler(updateSchedule));
router.delete('/schedules/:id', authorize('staff', 'delete'), asyncHandler(deleteSchedule));

export default router;
