import { Router } from 'express';
import {
  listTests, createTest, updateTest, deleteTest, listRequests, getRequest, createRequest,
  updateRequestStatus, saveResult, reportPdf,
} from '../controllers/laboratoryController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { labTestSchema, labRequestSchema, labResultSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/tests', authorize('laboratory', 'view'), asyncHandler(listTests));
router.post('/tests', authorize('laboratory', 'create'), validate({ body: labTestSchema }), asyncHandler(createTest));
router.put('/tests/:id', authorize('laboratory', 'edit'), validate({ body: labTestSchema.partial() }), asyncHandler(updateTest));
router.delete('/tests/:id', authorize('laboratory', 'delete'), asyncHandler(deleteTest));

router.get('/requests', authorize('laboratory', 'view'), asyncHandler(listRequests));
router.post('/requests', authorize('laboratory', 'create'), validate({ body: labRequestSchema }), asyncHandler(createRequest));
router.get('/requests/:id', authorize('laboratory', 'view'), asyncHandler(getRequest));
router.get('/requests/:id/report', authorize('laboratory', 'view'), asyncHandler(reportPdf));
router.patch('/requests/:id/status', authorize('laboratory', 'edit'), asyncHandler(updateRequestStatus));
router.put('/requests/:id/items/:itemId/result', authorize('laboratory', 'edit'), validate({ body: labResultSchema }), asyncHandler(saveResult));

export default router;
