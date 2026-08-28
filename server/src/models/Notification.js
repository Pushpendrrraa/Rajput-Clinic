import mongoose from 'mongoose'

export const NOTIFICATION_TYPES = ['EXPIRY_WARNING', 'LOW_STOCK', 'SYSTEM', 'INFO']

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recipient ID is required'],
      index: true
    },
    type: {
      type: String,
      required: [true, 'Notification type is required'],
      uppercase: true,
      enum: {
        values: NOTIFICATION_TYPES,
        message: '{VALUE} is not a valid notification type'
      },
      default: 'INFO',
      index: true
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true
    },
    relatedBatchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MedicineBatch',
      default: null,
      index: true
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  {
    timestamps: true
  }
)

// Compound index for efficient recipient notification inbox queries
notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 })

const Notification = mongoose.model('Notification', notificationSchema)

export default Notification
