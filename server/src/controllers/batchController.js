import {
  createBatch,
  getAllBatches,
  getBatchesByMedicine,
  adjustBatchStock
} from '../services/inventoryService.js'

/**
 * GET /api/batches
 * Retrieves all medicine batches sorted by FEFO (expiryDate ascending).
 */
export const getBatches = async (req, res) => {
  try {
    const batches = await getAllBatches(req.query)
    return res.status(200).json({
      success: true,
      count: batches.length,
      data: batches
    })
  } catch (error) {
    console.error('Error fetching batches:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch batches',
      error: error.message
    })
  }
}

/**
 * POST /api/batches
 * Creates a new batch for a medicine.
 */
export const createBatchController = async (req, res) => {
  try {
    const batch = await createBatch(req.body)
    return res.status(201).json({
      success: true,
      message: 'Medicine batch created successfully',
      data: batch
    })
  } catch (error) {
    const isClientError =
      error.message.includes('not found') ||
      error.message.includes('required') ||
      error.message.includes('negative') ||
      error.message.includes('Valid') ||
      error.message.includes('soft-deleted')

    const status = isClientError ? 400 : 500
    if (status === 500) {
      console.error('Error creating batch:', error)
    }

    return res.status(status).json({
      success: false,
      message: error.message
    })
  }
}

/**
 * GET /api/batches/medicine/:medicineId
 * Retrieves batches for a specific medicine sorted by FEFO (expiryDate ascending).
 */
export const getBatchesByMedicineController = async (req, res) => {
  try {
    const { medicineId } = req.params
    const batches = await getBatchesByMedicine(medicineId)
    return res.status(200).json({
      success: true,
      count: batches.length,
      data: batches
    })
  } catch (error) {
    const isClientError = error.message.includes('not found') || error.message.includes('Valid')
    const status = isClientError ? (error.message.includes('not found') ? 404 : 400) : 500
    if (status === 500) {
      console.error('Error fetching batches by medicine ID:', error)
    }

    return res.status(status).json({
      success: false,
      message: error.message
    })
  }
}

/**
 * PATCH /api/batches/:id/stock
 * Adjusts the stock quantity of a batch safely and atomically.
 * Prevents negative stock.
 */
export const adjustBatchStockController = async (req, res) => {
  try {
    const { id } = req.params
    const updatedBatch = await adjustBatchStock(id, req.body)
    return res.status(200).json({
      success: true,
      message: 'Stock adjusted successfully',
      data: updatedBatch
    })
  } catch (error) {
    const isClientError =
      error.message.includes('not found') ||
      error.message.includes('negative') ||
      error.message.includes('required') ||
      error.message.includes('Invalid') ||
      error.message.includes('provided') ||
      error.message.includes('Valid')

    let status = 500
    if (error.message.includes('batch not found')) {
      status = 404
    } else if (isClientError) {
      status = 400
    }

    if (status === 500) {
      console.error('Error adjusting batch stock:', error)
    }

    return res.status(status).json({
      success: false,
      message: error.message
    })
  }
}
