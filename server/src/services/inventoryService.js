import mongoose from 'mongoose'
import MedicineBatch from '../models/MedicineBatch.js'
import Medicine from '../models/Medicine.js'
import Notification from '../models/Notification.js'
import User from '../models/User.js'
import { calculateDaysRemaining, determineExpiryStatus } from './expiryService.js'

/**
 * Centralized low-stock threshold configuration.
 * Any batch with quantity <= LOW_STOCK_THRESHOLD triggers a LOW_STOCK notification.
 */
export const LOW_STOCK_THRESHOLD = 10

/**
 * Checks and generates idempotent inventory notifications (Expiry & Low Stock)
 * for a specific MedicineBatch, notifying all ADMIN and PHARMACIST users.
 * 
 * @param {Object} batch - Populated or raw MedicineBatch object
 * @returns {Promise<Array>} List of generated notifications
 */
export const checkAndGenerateNotifications = async (batch) => {
  if (!batch || !batch._id) return []

  let loadedBatch = batch
  if (!batch.medicineId || typeof batch.medicineId === 'string' || batch.medicineId instanceof mongoose.Types.ObjectId) {
    loadedBatch = await MedicineBatch.findById(batch._id).populate('medicineId')
  }

  if (!loadedBatch) return []

  const medicine = loadedBatch.medicineId || {}
  const medicineName = medicine.name || 'Medicine'

  // Retrieve recipient IDs (ADMIN & PHARMACIST)
  const recipients = await User.find({
    role: { $in: ['ADMIN', 'PHARMACIST'] },
    isActive: { $ne: false }
  }).select('_id')

  if (!recipients || recipients.length === 0) return []

  const daysRemaining = calculateDaysRemaining(loadedBatch.expiryDate)
  const status = determineExpiryStatus(daysRemaining)

  const notificationsToCreate = []

  // 1. Expiry Notification Evaluation
  if (status === 'EXPIRED') {
    notificationsToCreate.push({
      type: 'EXPIRY_WARNING',
      title: 'Batch Expired',
      message: `Batch ${loadedBatch.batchNumber} of ${medicineName} expired on ${new Date(loadedBatch.expiryDate).toLocaleDateString()}.`
    })
  } else if (status === 'EXPIRING_SOON') {
    notificationsToCreate.push({
      type: 'EXPIRY_WARNING',
      title: 'Batch Expiring Soon',
      message: `Batch ${loadedBatch.batchNumber} of ${medicineName} is expiring in ${daysRemaining} day(s).`
    })
  }

  // 2. Low Stock Notification Evaluation
  if (loadedBatch.quantity <= LOW_STOCK_THRESHOLD) {
    notificationsToCreate.push({
      type: 'LOW_STOCK',
      title: 'Low Stock Alert',
      message: `Batch ${loadedBatch.batchNumber} of ${medicineName} has low stock (${loadedBatch.quantity} remaining).`
    })
  }

  const generated = []

  // Create notifications idempotently per recipient
  for (const recipient of recipients) {
    for (const notifSpec of notificationsToCreate) {
      // Deduplication check: check if notification with same recipientId, relatedBatchId, type, and title exists
      const existing = await Notification.findOne({
        recipientId: recipient._id,
        relatedBatchId: loadedBatch._id,
        type: notifSpec.type,
        title: notifSpec.title
      })

      if (!existing) {
        const createdNotif = await Notification.create({
          recipientId: recipient._id,
          type: notifSpec.type,
          title: notifSpec.title,
          message: notifSpec.message,
          relatedBatchId: loadedBatch._id,
          isRead: false
        })
        generated.push(createdNotif)
      }
    }
  }

  return generated
}

/**
 * Scans all inventory batches to trigger notifications for expired, expiring-soon, and low-stock items.
 */
export const checkAllInventoryNotifications = async () => {
  const batches = await MedicineBatch.find().populate('medicineId')
  let count = 0
  for (const batch of batches) {
    const created = await checkAndGenerateNotifications(batch)
    count += created.length
  }
  return count
}

/**
 * Creates a new medicine batch after validating medicine reference and input fields.
 * 
 * @param {Object} batchData 
 * @returns {Promise<Object>} Created MedicineBatch
 */
export const createBatch = async (batchData) => {
  const { medicineId, batchNumber, expiryDate, purchasePrice, sellingPrice, quantity, supplier } = batchData

  if (!medicineId || !mongoose.Types.ObjectId.isValid(medicineId)) {
    throw new Error('Valid Medicine ID is required')
  }

  const medicineExists = await Medicine.findOne({ _id: medicineId, isDeleted: { $ne: true } })
  if (!medicineExists) {
    throw new Error('Referenced Medicine not found or is soft-deleted')
  }

  if (!batchNumber || typeof batchNumber !== 'string' || !batchNumber.trim()) {
    throw new Error('Batch number is required')
  }

  if (!expiryDate || isNaN(new Date(expiryDate).getTime())) {
    throw new Error('Valid expiry date is required')
  }

  const pPrice = Number(purchasePrice)
  if (isNaN(pPrice) || pPrice < 0) {
    throw new Error('Purchase price cannot be negative')
  }

  const sPrice = Number(sellingPrice)
  if (isNaN(sPrice) || sPrice < 0) {
    throw new Error('Selling price cannot be negative')
  }

  const qty = Number(quantity !== undefined ? quantity : 0)
  if (isNaN(qty) || qty < 0) {
    throw new Error('Quantity cannot be negative')
  }

  const batch = new MedicineBatch({
    medicineId,
    batchNumber: batchNumber.trim(),
    expiryDate: new Date(expiryDate),
    purchasePrice: pPrice,
    sellingPrice: sPrice,
    quantity: qty,
    supplier: supplier ? supplier.trim() : ''
  })

  const savedBatch = await batch.save()
  const populatedBatch = await MedicineBatch.findById(savedBatch._id).populate({
    path: 'medicineId',
    select: 'name genericName manufacturer category unit'
  })

  // Trigger notification evaluation asynchronously
  await checkAndGenerateNotifications(populatedBatch)

  return populatedBatch
}

/**
 * Retrieves all batches sorted by FEFO (expiryDate ascending).
 * 
 * @param {Object} filterOptions 
 * @returns {Promise<Array>} List of batches
 */
export const getAllBatches = async (filterOptions = {}) => {
  const filter = {}

  if (filterOptions.medicineId) {
    if (mongoose.Types.ObjectId.isValid(filterOptions.medicineId)) {
      filter.medicineId = filterOptions.medicineId
    }
  }

  if (filterOptions.batchNumber) {
    filter.batchNumber = { $regex: filterOptions.batchNumber.trim(), $options: 'i' }
  }

  // FEFO: Sort by expiryDate ascending
  const batches = await MedicineBatch.find(filter)
    .populate({
      path: 'medicineId',
      select: 'name genericName manufacturer category unit'
    })
    .sort({ expiryDate: 1 })

  return batches
}

/**
 * Retrieves batches for a specific medicine sorted by FEFO (expiryDate ascending).
 * 
 * @param {string} medicineId 
 * @returns {Promise<Array>} List of batches for the medicine
 */
export const getBatchesByMedicine = async (medicineId) => {
  if (!medicineId || !mongoose.Types.ObjectId.isValid(medicineId)) {
    throw new Error('Valid Medicine ID is required')
  }

  const medicineExists = await Medicine.findOne({ _id: medicineId, isDeleted: { $ne: true } })
  if (!medicineExists) {
    throw new Error('Medicine not found')
  }

  // FEFO: Sort by expiryDate ascending
  const batches = await MedicineBatch.find({ medicineId })
    .populate({
      path: 'medicineId',
      select: 'name genericName manufacturer category unit'
    })
    .sort({ expiryDate: 1 })

  return batches
}

/**
 * Adjusts the stock quantity of a batch safely and atomically.
 * Prevents negative stock. Triggers low-stock / expiry notifications if criteria are met.
 * 
 * @param {string} batchId 
 * @param {Object} adjustmentData { delta, adjustment, quantity }
 * @returns {Promise<Object>} Updated MedicineBatch
 */
export const adjustBatchStock = async (batchId, adjustmentData) => {
  if (!batchId || !mongoose.Types.ObjectId.isValid(batchId)) {
    throw new Error('Valid Batch ID is required')
  }

  const batch = await MedicineBatch.findById(batchId)
  if (!batch) {
    throw new Error('Medicine batch not found')
  }

  const { delta, adjustment, quantity } = adjustmentData

  let newQuantity
  if (quantity !== undefined) {
    newQuantity = Number(quantity)
  } else if (delta !== undefined) {
    newQuantity = batch.quantity + Number(delta)
  } else if (adjustment !== undefined) {
    newQuantity = batch.quantity + Number(adjustment)
  } else {
    throw new Error('Adjustment delta or new quantity must be provided')
  }

  if (isNaN(newQuantity)) {
    throw new Error('Invalid quantity value')
  }

  if (newQuantity < 0) {
    throw new Error('Stock quantity cannot be negative')
  }

  batch.quantity = newQuantity
  const updatedBatch = await batch.save()

  const populatedBatch = await MedicineBatch.findById(updatedBatch._id).populate({
    path: 'medicineId',
    select: 'name genericName manufacturer category unit'
  })

  // Trigger notification evaluation after stock adjustment
  await checkAndGenerateNotifications(populatedBatch)

  return populatedBatch
}
