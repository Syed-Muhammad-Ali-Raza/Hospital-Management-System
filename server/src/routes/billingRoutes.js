import { Router } from 'express';
import {
  listInvoices, getInvoice, createInvoice, updateInvoice, addPayment, cancelInvoice,
  listPayments, downloadInvoicePdf, billingSummary,
} from '../controllers/billingController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { invoiceSchema, paymentSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/summary', authorize('billing', 'view'), asyncHandler(billingSummary));
router.get('/invoices', authorize('billing', 'view'), asyncHandler(listInvoices));
router.post('/invoices', authorize('billing', 'create'), validate({ body: invoiceSchema }), asyncHandler(createInvoice));
router.get('/invoices/:id', authorize('billing', 'view'), asyncHandler(getInvoice));
router.put('/invoices/:id', authorize('billing', 'edit'), asyncHandler(updateInvoice));
router.post('/invoices/:id/payments', authorize('billing', 'create'), validate({ body: paymentSchema }), asyncHandler(addPayment));
router.patch('/invoices/:id/cancel', authorize('billing', 'edit'), asyncHandler(cancelInvoice));
router.get('/invoices/:id/pdf', authorize('billing', 'view'), asyncHandler(downloadInvoicePdf));
router.get('/payments', authorize('billing', 'view'), asyncHandler(listPayments));

export default router;
