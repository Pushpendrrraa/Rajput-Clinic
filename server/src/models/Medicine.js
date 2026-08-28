import mongoose from 'mongoose'

export const MEDICINE_UNITS = [
  'TABLET',
  'CAPSULE',
  'STRIP',
  'BOTTLE',
  'SACHET',
  'TUBE',
  'VIAL',
  'BOX',
  'PACK',
  'PIECE'
]

const medicineSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Medicine name is required'],
      trim: true,
      index: true
    },
    genericName: {
      type: String,
      trim: true,
      index: true,
      default: ''
    },
    manufacturer: {
      type: String,
      trim: true,
      default: ''
    },
    category: {
      type: String,
      trim: true,
      index: true,
      default: ''
    },
    unit: {
      type: String,
      required: [true, 'Medicine selling unit is required'],
      uppercase: true,
      enum: {
        values: MEDICINE_UNITS,
        message: '{VALUE} is not a valid medicine selling unit'
      }
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true
    },
    deletedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
)

// Text index on name and genericName for search operations
medicineSchema.index({ name: 'text', genericName: 'text' })

const Medicine = mongoose.model('Medicine', medicineSchema)

export default Medicine
