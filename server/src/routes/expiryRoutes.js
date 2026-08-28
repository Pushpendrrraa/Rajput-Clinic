import express from 'express'
import { getExpiryList, getExpirySummaryController } from '../controllers/expiryController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { authorizeRoles } from '../middleware/roleMiddleware.js'

const router = express.Router()

router.use(authenticate, authorizeRoles('ADMIN', 'PHARMACIST'))

router.get('/', getExpiryList)
router.get('/summary', getExpirySummaryController)

export default router

