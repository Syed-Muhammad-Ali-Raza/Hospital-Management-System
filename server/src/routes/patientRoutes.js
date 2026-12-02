import { Router } from 'express';
import {
  listPatients, patientLookup, getPatient, createPatient, updatePatient, deletePatient,
  addDocument, deleteDocument,
} from '../controllers/patientController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { patientCreateSchema, patientUpdateSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { upload } from '../middleware/upload.js';

const router = Router();
router.use(authenticate);

router.get('/lookup', authorize('patients', 'view'), asyncHandler(patientLookup));
router.get('/', authorize('patients', 'view'), asyncHandler(listPatients));
router.post('/', authorize('patients', 'create'), validate({ body: patientCreateSchema }), asyncHandler(createPatient));
router.delete('/documents/:documentId', authorize('patients', 'edit'), asyncHandler(deleteDocument));
router.get('/:id', authorize('patients', 'view'), asyncHandler(getPatient));
router.put('/:id', authorize('patients', 'edit'), validate({ body: patientUpdateSchema }), asyncHandler(updatePatient));
router.delete('/:id', authorize('patients', 'delete'), asyncHandler(deletePatient));
router.post('/:id/documents', authorize('patients', 'edit'), upload.single('file'), asyncHandler(addDocument));

export default router;
