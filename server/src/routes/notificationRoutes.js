import express from 'express'
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead
} from '../controllers/notificationController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { authorizeRoles } from '../middleware/roleMiddleware.js'

const router = express.Router()

router.get(
  '/',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST'),
  getNotifications
)

router.patch(
  '/read-all',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST'),
  markAllNotificationsRead
)

router.patch(
  '/:id/read',
  authenticate,
  authorizeRoles('ADMIN', 'PHARMACIST'),
  markNotificationRead
)

export default router
