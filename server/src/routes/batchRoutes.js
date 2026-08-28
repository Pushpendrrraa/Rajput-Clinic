import express from 'express'
import {
  getBatches,
  createBatchController,
  getBatchesByMedicineController,
  adjustBatchStockController
} from '../controllers/batchController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { authorizeRoles } from '../middleware/roleMiddleware.js'

const router = express.Router()

router.get(
  '/',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST', 'DOCTOR'),
  getBatches
)

router.get(
  '/medicine/:medicineId',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST', 'DOCTOR'),
  getBatchesByMedicineController
)

router.post(
  '/',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST'),
  createBatchController
)

router.patch(
  '/:id/stock',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST'),
  adjustBatchStockController
)

export default router
