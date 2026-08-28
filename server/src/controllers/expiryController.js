import { getExpiringBatches, getExpirySummary } from '../services/expiryService.js'

/**
 * Controller to fetch list of expiring/expired medicine batches.
 * GET /api/expiry?days=30
 */
export const getExpiryList = async (req, res) => {
  try {
    let days = 30

    if (req.query.days !== undefined) {
      days = Number(req.query.days)
      if (isNaN(days) || days <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Query parameter "days" must be a positive number'
        })
      }
    }

    const data = await getExpiringBatches(days)

    return res.status(200).json({
      success: true,
      count: data.length,
      days,
      data
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error while fetching expiry list'
    })
  }
}

/**
 * Controller to fetch summary counts of expired/expiring medicine batches.
 * GET /api/expiry/summary
 */
export const getExpirySummaryController = async (req, res) => {
  try {
    const summary = await getExpirySummary()

    return res.status(200).json({
      success: true,
      data: summary
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error while fetching expiry summary'
    })
  }
}
