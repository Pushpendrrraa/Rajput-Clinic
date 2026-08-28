import MedicineBatch from '../models/MedicineBatch.js'

/**
 * Normalizes a date to midnight (00:00:00.000) for consistent day-level calculations.
 * @param {Date|string|number} date 
 * @returns {Date}
 */
const getMidnightDate = (date) => {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

/**
 * Calculates remaining days from reference date (today) to target expiry date.
 * - Negative number for expired batches.
 * - 0 if expiry is today.
 * - Positive number for future expiry.
 * @param {Date|string} expiryDate 
 * @param {Date} referenceDate 
 * @returns {number}
 */
export const calculateDaysRemaining = (expiryDate, referenceDate = new Date()) => {
  const today = getMidnightDate(referenceDate)
  const exp = getMidnightDate(expiryDate)
  const diffMs = exp.getTime() - today.getTime()
  return Math.round(diffMs / (1000 * 60 * 60 * 24))
}

/**
 * Determines expiry status based on days remaining.
 * Categories:
 * - EXPIRED: daysRemaining < 0 (expiryDate < current date)
 * - EXPIRING_SOON: 0 <= daysRemaining <= 7 (expiryDate >= current date AND <= current date + 7 days)
 * - EXPIRING: 7 < daysRemaining <= 30 (expiryDate > current date + 7 days AND <= current date + 30 days)
 * @param {number} daysRemaining 
 * @returns {string} 'EXPIRED' | 'EXPIRING_SOON' | 'EXPIRING'
 */
export const determineExpiryStatus = (daysRemaining) => {
  if (daysRemaining < 0) {
    return 'EXPIRED'
  } else if (daysRemaining <= 7) {
    return 'EXPIRING_SOON'
  } else {
    return 'EXPIRING'
  }
}

/**
 * Retrieves expiring and expired batches up to a specified number of days in the future.
 * Only batches with quantity > 0 are included.
 * 
 * @param {number} days - Number of days in the future to include (default: 30)
 * @returns {Promise<Array>} Array of normalized batch objects sorted by expiryDate ascending.
 */
export const getExpiringBatches = async (days = 30) => {
  const daysNum = Number(days)
  if (isNaN(daysNum) || daysNum <= 0) {
    throw new Error('Days parameter must be a positive number')
  }

  const now = new Date()
  const startOfToday = getMidnightDate(now)

  // End boundary date: end of the target day (today + days)
  const endThresholdDate = new Date(startOfToday)
  endThresholdDate.setDate(endThresholdDate.getDate() + daysNum)
  endThresholdDate.setHours(23, 59, 59, 999)

  // Query batches with quantity > 0 and expiryDate <= endThresholdDate using the index on expiryDate
  const batches = await MedicineBatch.find({
    quantity: { $gt: 0 },
    expiryDate: { $lte: endThresholdDate }
  })
    .populate({
      path: 'medicineId',
      select: 'name genericName manufacturer category unit'
    })
    .sort({ expiryDate: 1 })

  // Normalize data and compute daysRemaining & status
  const normalizedBatches = batches.map((batch) => {
    const daysRemaining = calculateDaysRemaining(batch.expiryDate, now)
    const status = determineExpiryStatus(daysRemaining)

    const medicine = batch.medicineId || {}

    return {
      batchId: batch._id,
      medicineId: medicine._id || batch.medicineId,
      medicineName: medicine.name || '',
      genericName: medicine.genericName || '',
      manufacturer: medicine.manufacturer || '',
      category: medicine.category || '',
      unit: medicine.unit || '',
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      quantity: batch.quantity,
      purchasePrice: batch.purchasePrice,
      sellingPrice: batch.sellingPrice,
      supplier: batch.supplier || '',
      status,
      daysRemaining
    }
  })

  return normalizedBatches
}

/**
 * Returns summary counts of expired, expiring soon, and expiring medicine batches.
 * 
 * @returns {Promise<Object>} Summary counts { expired, expiringSoon, expiring, total }
 */
export const getExpirySummary = async () => {
  const batches = await getExpiringBatches(30)

  let expired = 0
  let expiringSoon = 0
  let expiring = 0

  for (const batch of batches) {
    if (batch.status === 'EXPIRED') {
      expired++
    } else if (batch.status === 'EXPIRING_SOON') {
      expiringSoon++
    } else if (batch.status === 'EXPIRING') {
      expiring++
    }
  }

  return {
    expired,
    expiringSoon,
    expiring,
    total: expired + expiringSoon + expiring
  }
}
