import { Router } from 'express';
import {
  listMedicines, getMedicine, getMedicineAlerts, createMedicine, updateMedicine, deleteMedicine,
  adjustStock, listStockMovements, listSuppliers, createSupplier, updateSupplier, deleteSupplier,
  listPurchases, getPurchase, createPurchase,
} from '../controllers/pharmacyController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  medicineSchema, stockAdjustmentSchema, supplierSchema, purchaseSchema,
} from '../validators/schemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/medicines/alerts', authorize('pharmacy', 'view'), asyncHandler(getMedicineAlerts));
router.get('/medicines', authorize('pharmacy', 'view'), asyncHandler(listMedicines));
router.post('/medicines', authorize('pharmacy', 'create'), validate({ body: medicineSchema }), asyncHandler(createMedicine));
router.get('/medicines/:id', authorize('pharmacy', 'view'), asyncHandler(getMedicine));
router.put('/medicines/:id', authorize('pharmacy', 'edit'), validate({ body: medicineSchema.partial() }), asyncHandler(updateMedicine));
router.delete('/medicines/:id', authorize('pharmacy', 'delete'), asyncHandler(deleteMedicine));
router.post('/medicines/:id/stock', authorize('pharmacy', 'edit'), validate({ body: stockAdjustmentSchema }), asyncHandler(adjustStock));
router.get('/stock-movements', authorize('pharmacy', 'view'), asyncHandler(listStockMovements));

router.get('/suppliers', authorize('pharmacy', 'view'), asyncHandler(listSuppliers));
router.post('/suppliers', authorize('pharmacy', 'create'), validate({ body: supplierSchema }), asyncHandler(createSupplier));
router.put('/suppliers/:id', authorize('pharmacy', 'edit'), validate({ body: supplierSchema.partial() }), asyncHandler(updateSupplier));
router.delete('/suppliers/:id', authorize('pharmacy', 'delete'), asyncHandler(deleteSupplier));

router.get('/purchases', authorize('pharmacy', 'view'), asyncHandler(listPurchases));
router.post('/purchases', authorize('pharmacy', 'create'), validate({ body: purchaseSchema }), asyncHandler(createPurchase));
router.get('/purchases/:id', authorize('pharmacy', 'view'), asyncHandler(getPurchase));

export default router;
