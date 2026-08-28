import express from 'express'
import { getExpiryList, getExpirySummaryController } from '../controllers/expiryController.js'

const router = express.Router()

router.get('/', getExpiryList)
router.get('/summary', getExpirySummaryController)

export default router
