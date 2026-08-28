import mongoose from 'mongoose'

const medicineBatchSchema = new mongoose.Schema(
  {
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medicine',
      required: [true, 'Medicine ID is required'],
      index: true
    },
    batchNumber: {
      type: String,
      required: [true, 'Batch number is required'],
      trim: true,
      index: true
    },
    expiryDate: {
      type: Date,
      required: [true, 'Expiry date is required'],
      index: true
    },
    purchasePrice: {
      type: Number,
      required: [true, 'Purchase price is required'],
      min: [0, 'Purchase price cannot be negative']
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative']
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [0, 'Quantity cannot be negative'],
      default: 0
    },
    supplier: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
)

// Compound index for querying specific batches of a medicine quickly
medicineBatchSchema.index({ medicineId: 1, batchNumber: 1 })

// Compound index for sorting & filtering batches by medicine and expiry date
medicineBatchSchema.index({ medicineId: 1, expiryDate: 1 })

const MedicineBatch = mongoose.model('MedicineBatch', medicineBatchSchema)

export default MedicineBatch
