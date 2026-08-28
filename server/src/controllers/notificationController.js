import mongoose from 'mongoose'
import Notification from '../models/Notification.js'

/**
 * GET /api/notifications
 * Retrieves notifications for the currently logged-in user inbox.
 * Supports filtering by isRead query parameter.
 */
export const getNotifications = async (req, res) => {
  try {
    const userId = req.user.userId
    const { isRead } = req.query

    const filter = { recipientId: userId }

    if (isRead !== undefined) {
      filter.isRead = isRead === 'true'
    }

    const notifications = await Notification.find(filter)
      .populate({
        path: 'relatedBatchId',
        select: 'batchNumber expiryDate quantity medicineId',
        populate: {
          path: 'medicineId',
          select: 'name genericName unit'
        }
      })
      .sort({ createdAt: -1 })

    const unreadCount = await Notification.countDocuments({
      recipientId: userId,
      isRead: false
    })

    return res.status(200).json({
      success: true,
      count: notifications.length,
      unreadCount,
      data: notifications
    })
  } catch (error) {
    console.error('Error fetching notifications:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch notifications',
      error: error.message
    })
  }
}

/**
 * PATCH /api/notifications/:id/read
 * Marks a specific notification as read.
 */
export const markNotificationRead = async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.userId

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid notification ID format'
      })
    }

    const notification = await Notification.findOne({
      _id: id,
      recipientId: userId
    })

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      })
    }

    notification.isRead = true
    const updatedNotification = await notification.save()

    return res.status(200).json({
      success: true,
      message: 'Notification marked as read',
      data: updatedNotification
    })
  } catch (error) {
    console.error('Error marking notification as read:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to update notification',
      error: error.message
    })
  }
}

/**
 * PATCH /api/notifications/read-all
 * Marks all notifications as read for the logged-in user.
 */
export const markAllNotificationsRead = async (req, res) => {
  try {
    const userId = req.user.userId

    const result = await Notification.updateMany(
      { recipientId: userId, isRead: false },
      { $set: { isRead: true } }
    )

    return res.status(200).json({
      success: true,
      message: 'All notifications marked as read',
      modifiedCount: result.modifiedCount || result.nModified || 0
    })
  } catch (error) {
    console.error('Error marking all notifications as read:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to mark notifications as read',
      error: error.message
    })
  }
}
