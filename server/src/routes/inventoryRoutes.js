import { Router } from 'express';
import {
  listItems, createItem, updateItem, deleteItem, listTransactions, createTransaction,
  listVendors, createVendor, updateVendor, deleteVendor,
} from '../controllers/inventoryController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { inventoryItemSchema, inventoryTransactionSchema, vendorSchema } from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/items', authorize('inventory', 'view'), asyncHandler(listItems));
router.post('/items', authorize('inventory', 'create'), validate({ body: inventoryItemSchema }), asyncHandler(createItem));
router.put('/items/:id', authorize('inventory', 'edit'), validate({ body: inventoryItemSchema.partial() }), asyncHandler(updateItem));
router.delete('/items/:id', authorize('inventory', 'delete'), asyncHandler(deleteItem));

router.get('/transactions', authorize('inventory', 'view'), asyncHandler(listTransactions));
router.post('/transactions', authorize('inventory', 'edit'), validate({ body: inventoryTransactionSchema }), asyncHandler(createTransaction));

router.get('/vendors', authorize('inventory', 'view'), asyncHandler(listVendors));
router.post('/vendors', authorize('inventory', 'create'), validate({ body: vendorSchema }), asyncHandler(createVendor));
router.put('/vendors/:id', authorize('inventory', 'edit'), validate({ body: vendorSchema.partial() }), asyncHandler(updateVendor));
router.delete('/vendors/:id', authorize('inventory', 'delete'), asyncHandler(deleteVendor));

export default router;
