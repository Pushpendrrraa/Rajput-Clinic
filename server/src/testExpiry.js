import dotenv from 'dotenv'
import mongoose from 'mongoose'
import connectDB from './config/db.js'
import Medicine from './models/Medicine.js'
import MedicineBatch from './models/MedicineBatch.js'
import {
  getExpiringBatches,
  getExpirySummary,
  calculateDaysRemaining,
  determineExpiryStatus
} from './services/expiryService.js'

dotenv.config()

let passedTests = 0
let failedTests = 0

function logTest(testName, passed, details = '') {
  if (passed) {
    passedTests++
    console.log(`[PASS] ${testName}${details ? ' - ' + details : ''}`)
  } else {
    failedTests++
    console.error(`[FAIL] ${testName}${details ? ' - ' + details : ''}`)
  }
}

async function runExpiryTests() {
  console.log('--- Starting Expiry Service & API Unit Tests ---\n')

  try {
    await connectDB()
  } catch (error) {
    console.error('Failed to connect to MongoDB:', error.message)
    process.exit(1)
  }

  let testMedicine = null
  const createdBatchIds = []

  try {
    // 1. Create temporary Medicine test record
    testMedicine = await Medicine.create({
      name: 'Test Expiry Medicine 500mg',
      genericName: 'TestGeneric',
      manufacturer: 'Test Labs',
      category: 'Analgesic',
      unit: 'TABLET'
    })
    console.log(`Created temporary Medicine with ID: ${testMedicine._id}`)

    const now = new Date()
    const createRelativeDate = (offsetDays, hours = 12) => {
      const d = new Date(now)
      d.setDate(d.getDate() + offsetDays)
      d.setHours(hours, 0, 0, 0)
      return d
    }

    // 2. Create temporary MedicineBatch test records
    const batchDefs = [
      { batchNumber: 'TEST-EXP-YESTERDAY', expiryDate: createRelativeDate(-1), quantity: 50, purchasePrice: 10, sellingPrice: 15 },
      { batchNumber: 'TEST-EXP-TODAY', expiryDate: createRelativeDate(0), quantity: 40, purchasePrice: 10, sellingPrice: 15 },
      { batchNumber: 'TEST-EXP-3DAYS', expiryDate: createRelativeDate(3), quantity: 30, purchasePrice: 10, sellingPrice: 15 },
      { batchNumber: 'TEST-EXP-7DAYS', expiryDate: createRelativeDate(7), quantity: 25, purchasePrice: 10, sellingPrice: 15 },
      { batchNumber: 'TEST-EXP-15DAYS', expiryDate: createRelativeDate(15), quantity: 20, purchasePrice: 10, sellingPrice: 15 },
      { batchNumber: 'TEST-EXP-30DAYS', expiryDate: createRelativeDate(30), quantity: 15, purchasePrice: 10, sellingPrice: 15 },
      { batchNumber: 'TEST-EXP-31DAYS', expiryDate: createRelativeDate(31), quantity: 10, purchasePrice: 10, sellingPrice: 15 },
      { batchNumber: 'TEST-EXP-QTY-ZERO', expiryDate: createRelativeDate(3), quantity: 0, purchasePrice: 10, sellingPrice: 15 }
    ]

    for (const def of batchDefs) {
      const batch = await MedicineBatch.create({
        medicineId: testMedicine._id,
        ...def
      })
      createdBatchIds.push(batch._id)
    }
    console.log(`Created ${createdBatchIds.length} test MedicineBatch records.\n`)

    // 3. Test getExpiringBatches(30)
    console.log('--- Testing getExpiringBatches(30) ---')
    const batches30 = await getExpiringBatches(30)

    // Filter to only our test batches to prevent interference from other DB data
    const ourBatches = batches30.filter((b) => createdBatchIds.some((id) => id.equals(b.batchId)))

    const batchMap = {}
    ourBatches.forEach((b) => {
      batchMap[b.batchNumber] = b
    })

    // Verify 1: Expired batch status & daysRemaining
    const expiredBatch = batchMap['TEST-EXP-YESTERDAY']
    logTest(
      'Yesterday batch is classified as EXPIRED',
      expiredBatch && expiredBatch.status === 'EXPIRED' && expiredBatch.daysRemaining < 0,
      expiredBatch ? `status=${expiredBatch.status}, daysRemaining=${expiredBatch.daysRemaining}` : 'Not found'
    )

    // Verify 2: Today batch is EXPIRING_SOON with daysRemaining = 0
    const todayBatch = batchMap['TEST-EXP-TODAY']
    logTest(
      'Today batch is classified as EXPIRING_SOON with daysRemaining = 0',
      todayBatch && todayBatch.status === 'EXPIRING_SOON' && todayBatch.daysRemaining === 0,
      todayBatch ? `status=${todayBatch.status}, daysRemaining=${todayBatch.daysRemaining}` : 'Not found'
    )

    // Verify 3: 3-day batch is EXPIRING_SOON
    const batch3Days = batchMap['TEST-EXP-3DAYS']
    logTest(
      '3-day batch is classified as EXPIRING_SOON',
      batch3Days && batch3Days.status === 'EXPIRING_SOON' && batch3Days.daysRemaining === 3,
      batch3Days ? `status=${batch3Days.status}, daysRemaining=${batch3Days.daysRemaining}` : 'Not found'
    )

    // Verify 4: 7-day batch is EXPIRING_SOON
    const batch7Days = batchMap['TEST-EXP-7DAYS']
    logTest(
      '7-day batch is classified as EXPIRING_SOON',
      batch7Days && batch7Days.status === 'EXPIRING_SOON' && batch7Days.daysRemaining === 7,
      batch7Days ? `status=${batch7Days.status}, daysRemaining=${batch7Days.daysRemaining}` : 'Not found'
    )

    // Verify 5: 15-day batch is EXPIRING
    const batch15Days = batchMap['TEST-EXP-15DAYS']
    logTest(
      '15-day batch is classified as EXPIRING',
      batch15Days && batch15Days.status === 'EXPIRING' && batch15Days.daysRemaining === 15,
      batch15Days ? `status=${batch15Days.status}, daysRemaining=${batch15Days.daysRemaining}` : 'Not found'
    )

    // Verify 6: 30-day batch is EXPIRING
    const batch30Days = batchMap['TEST-EXP-30DAYS']
    logTest(
      '30-day batch is classified as EXPIRING',
      batch30Days && batch30Days.status === 'EXPIRING' && batch30Days.daysRemaining === 30,
      batch30Days ? `status=${batch30Days.status}, daysRemaining=${batch30Days.daysRemaining}` : 'Not found'
    )

    // Verify 7: 31-day batch is NOT returned
    const batch31Days = batchMap['TEST-EXP-31DAYS']
    logTest(
      '31-day batch is NOT returned when days = 30',
      !batch31Days,
      batch31Days ? 'Erroneously included 31-day batch' : 'Correctly omitted'
    )

    // Verify 8: Quantity = 0 batch is NOT returned
    const batchQtyZero = batchMap['TEST-EXP-QTY-ZERO']
    logTest(
      'Quantity = 0 batch is NOT returned',
      !batchQtyZero,
      batchQtyZero ? 'Erroneously included zero-quantity batch' : 'Correctly omitted'
    )

    // Verify 9: Results are sorted by expiryDate ascending
    let isSorted = true
    for (let i = 0; i < ourBatches.length - 1; i++) {
      if (new Date(ourBatches[i].expiryDate) > new Date(ourBatches[i + 1].expiryDate)) {
        isSorted = false
        break
      }
    }
    logTest(
      'Results are sorted by expiryDate ascending',
      isSorted && ourBatches.length === 6,
      `Returned ${ourBatches.length} test batches in proper order`
    )

    // 4. Test getExpirySummary()
    console.log('\n--- Testing getExpirySummary() ---')
    const summary = await getExpirySummary()
    console.log('Current DB Summary:', JSON.stringify(summary, null, 2))

    // Calculate expected test batch counts
    const expectedExpired = ourBatches.filter((b) => b.status === 'EXPIRED').length
    const expectedExpiringSoon = ourBatches.filter((b) => b.status === 'EXPIRING_SOON').length
    const expectedExpiring = ourBatches.filter((b) => b.status === 'EXPIRING').length

    logTest(
      'Summary count validation for test dataset',
      expectedExpired === 1 && expectedExpiringSoon === 3 && expectedExpiring === 2,
      `Expired: ${expectedExpired}, Expiring Soon: ${expectedExpiringSoon}, Expiring: ${expectedExpiring}`
    )

    // 5. Test Parameter Validation
    console.log('\n--- Testing Parameter Validation ---')
    try {
      await getExpiringBatches(-10)
      logTest('Fail on negative days parameter', false, 'Should have thrown error')
    } catch (err) {
      logTest('Fail on negative days parameter', true, err.message)
    }

    try {
      await getExpiringBatches('invalid')
      logTest('Fail on non-numeric days parameter', false, 'Should have thrown error')
    } catch (err) {
      logTest('Fail on non-numeric days parameter', true, err.message)
    }

  } catch (error) {
    console.error('Test execution error:', error)
    failedTests++
  } finally {
    // 6. Cleanup
    console.log('\n--- Cleaning up temporary test data ---')
    if (createdBatchIds.length > 0) {
      await MedicineBatch.deleteMany({ _id: { $in: createdBatchIds } })
      console.log(`Deleted ${createdBatchIds.length} test MedicineBatch records.`)
    }
    if (testMedicine) {
      await Medicine.findByIdAndDelete(testMedicine._id)
      console.log(`Deleted test Medicine record.`)
    }

    await mongoose.disconnect()
    console.log('Disconnected from MongoDB.')
  }

  // 7. Summary & Exit
  console.log('\n==========================================')
  console.log(`EXPIRY TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`)
  console.log('==========================================\n')

  if (failedTests > 0) {
    process.exit(1)
  }
}

runExpiryTests()
