import mongoose from 'mongoose'
import Medicine, { MEDICINE_UNITS } from '../models/Medicine.js'

/**
 * GET /api/medicines
 * Retrieves list of medicines with optional search & filtering.
 * Excludes soft-deleted medicines by default unless includeDeleted=true is passed.
 */
export const getMedicines = async (req, res) => {
  try {
    const { search, q, category, unit, includeDeleted } = req.query
    const queryStr = (search || q || '').trim()

    const filter = {}

    // Exclude soft-deleted medicines unless explicitly requested
    if (includeDeleted !== 'true') {
      filter.isDeleted = { $ne: true }
    }

    // Text search or regex search
    if (queryStr) {
      // Use MongoDB text index when available, with regex fallback for partial matching
      filter.$or = [
        { $text: { $search: queryStr } },
        { name: { $regex: queryStr, $options: 'i' } },
        { genericName: { $regex: queryStr, $options: 'i' } }
      ]
    }

    if (category) {
      filter.category = { $regex: category.trim(), $options: 'i' }
    }

    if (unit) {
      filter.unit = unit.trim().toUpperCase()
    }

    const medicines = await Medicine.find(filter).sort({ name: 1 })

    return res.status(200).json({
      success: true,
      count: medicines.length,
      data: medicines
    })
  } catch (error) {
    console.error('Error fetching medicines:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch medicines',
      error: error.message
    })
  }
}

/**
 * POST /api/medicines
 * Creates a new medicine entry.
 */
export const createMedicine = async (req, res) => {
  try {
    const { name, genericName, manufacturer, category, unit } = req.body

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Medicine name is required'
      })
    }

    if (!unit || typeof unit !== 'string' || !unit.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Medicine unit is required'
      })
    }

    const upperUnit = unit.trim().toUpperCase()
    if (!MEDICINE_UNITS.includes(upperUnit)) {
      return res.status(400).json({
        success: false,
        message: `Invalid unit '${unit}'. Allowed units: ${MEDICINE_UNITS.join(', ')}`
      })
    }

    const medicine = new Medicine({
      name: name.trim(),
      genericName: genericName ? genericName.trim() : '',
      manufacturer: manufacturer ? manufacturer.trim() : '',
      category: category ? category.trim() : '',
      unit: upperUnit
    })

    const savedMedicine = await medicine.save()

    return res.status(201).json({
      success: true,
      message: 'Medicine created successfully',
      data: savedMedicine
    })
  } catch (error) {
    console.error('Error creating medicine:', error)
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation Error',
        errors: Object.values(error.errors).map((e) => e.message)
      })
    }
    return res.status(500).json({
      success: false,
      message: 'Failed to create medicine',
      error: error.message
    })
  }
}

/**
 * GET /api/medicines/:id
 * Retrieves a single medicine by ID.
 */
export const getMedicineById = async (req, res) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid medicine ID format'
      })
    }

    const medicine = await Medicine.findOne({ _id: id, isDeleted: { $ne: true } })

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: 'Medicine not found'
      })
    }

    return res.status(200).json({
      success: true,
      data: medicine
    })
  } catch (error) {
    console.error('Error fetching medicine by ID:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch medicine',
      error: error.message
    })
  }
}

/**
 * PUT /api/medicines/:id
 * Updates an existing medicine.
 */
export const updateMedicine = async (req, res) => {
  try {
    const { id } = req.params
    const { name, genericName, manufacturer, category, unit } = req.body

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid medicine ID format'
      })
    }

    const medicine = await Medicine.findOne({ _id: id, isDeleted: { $ne: true } })

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: 'Medicine not found'
      })
    }

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Medicine name cannot be empty'
        })
      }
      medicine.name = name.trim()
    }

    if (genericName !== undefined) {
      medicine.genericName = genericName ? genericName.trim() : ''
    }

    if (manufacturer !== undefined) {
      medicine.manufacturer = manufacturer ? manufacturer.trim() : ''
    }

    if (category !== undefined) {
      medicine.category = category ? category.trim() : ''
    }

    if (unit !== undefined) {
      if (typeof unit !== 'string' || !unit.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Medicine unit cannot be empty'
        })
      }
      const upperUnit = unit.trim().toUpperCase()
      if (!MEDICINE_UNITS.includes(upperUnit)) {
        return res.status(400).json({
          success: false,
          message: `Invalid unit '${unit}'. Allowed units: ${MEDICINE_UNITS.join(', ')}`
        })
      }
      medicine.unit = upperUnit
    }

    const updatedMedicine = await medicine.save()

    return res.status(200).json({
      success: true,
      message: 'Medicine updated successfully',
      data: updatedMedicine
    })
  } catch (error) {
    console.error('Error updating medicine:', error)
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation Error',
        errors: Object.values(error.errors).map((e) => e.message)
      })
    }
    return res.status(500).json({
      success: false,
      message: 'Failed to update medicine',
      error: error.message
    })
  }
}

/**
 * DELETE /api/medicines/:id
 * Safe soft-deletes a medicine.
 */
export const deleteMedicine = async (req, res) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid medicine ID format'
      })
    }

    const medicine = await Medicine.findOne({ _id: id, isDeleted: { $ne: true } })

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: 'Medicine not found'
      })
    }

    medicine.isDeleted = true
    medicine.deletedAt = new Date()
    const savedMedicine = await medicine.save()

    return res.status(200).json({
      success: true,
      message: 'Medicine soft-deleted successfully',
      data: savedMedicine
    })
  } catch (error) {
    console.error('Error deleting medicine:', error)
    return res.status(500).json({
      success: false,
      message: 'Failed to delete medicine',
      error: error.message
    })
  }
}
