import express from 'express'
import {
  getMedicines,
  createMedicine,
  getMedicineById,
  updateMedicine,
  deleteMedicine
} from '../controllers/medicineController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { authorizeRoles } from '../middleware/roleMiddleware.js'

const router = express.Router()

router.get(
  '/',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST', 'DOCTOR'),
  getMedicines
)

router.get(
  '/:id',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST', 'DOCTOR'),
  getMedicineById
)

router.post(
  '/',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST'),
  createMedicine
)

router.put(
  '/:id',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST'),
  updateMedicine
)

router.delete(
  '/:id',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST'),
  deleteMedicine
)

export default router
