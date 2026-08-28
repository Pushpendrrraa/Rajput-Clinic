import dotenv from 'dotenv'
import mongoose from 'mongoose'
import connectDB from './config/db.js'
import { Medicine, MedicineBatch, Notification } from './models/index.js'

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

async function runTests() {
  console.log('--- Starting Mongoose Model Verification Tests ---\n')

  try {
    await connectDB()
  } catch (error) {
    console.error('Failed to connect to MongoDB:', error.message)
    process.exit(1)
  }

  let savedMedicine = null
  let savedBatch = null
  let savedNotification = null

  // ==========================================
  // 1. MEDICINE TESTS
  // ==========================================
  console.log('--- Running Medicine Tests ---')

  // Test 1.1: Valid Medicine creation and saving
  try {
    const validMedicine = new Medicine({
      name: 'Paracetamol 500mg',
      genericName: 'Paracetamol',
      manufacturer: 'Test Pharma',
      category: 'Analgesic',
      unit: 'TABLET'
    })
    savedMedicine = await validMedicine.save()
    logTest(
      'Medicine: Save valid medicine',
      true,
      `ID: ${savedMedicine._id}`
    )
  } catch (error) {
    logTest('Medicine: Save valid medicine', false, error.message)
  }

  // Test 1.2: Invalid unit validation failure
  try {
    const invalidMedicine = new Medicine({
      name: 'Invalid Unit Test Medicine',
      unit: 'INVALID_UNIT'
    })
    await invalidMedicine.validate()
    logTest('Medicine: Fail on invalid unit', false, 'Expected validation to fail, but it passed')
  } catch (error) {
    const isValidationError = error.name === 'ValidationError' || (error.errors && error.errors.unit)
    logTest(
      'Medicine: Fail on invalid unit',
      isValidationError,
      isValidationError ? 'Correctly rejected invalid unit' : error.message
    )
  }

  // ==========================================
  // 2. MEDICINE BATCH TESTS
  // ==========================================
  console.log('\n--- Running MedicineBatch Tests ---')

  // Test 2.1: Valid MedicineBatch creation and saving
  if (savedMedicine) {
    try {
      const validBatch = new MedicineBatch({
        medicineId: savedMedicine._id,
        batchNumber: 'TEST-BATCH-001',
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        purchasePrice: 10,
        sellingPrice: 15,
        quantity: 100,
        supplier: 'Test Supplier'
      })
      savedBatch = await validBatch.save()
      logTest(
        'MedicineBatch: Save valid batch',
        true,
        `ID: ${savedBatch._id}`
      )
    } catch (error) {
      logTest('MedicineBatch: Save valid batch', false, error.message)
    }
  } else {
    logTest('MedicineBatch: Save valid batch', false, 'Skipped due to missing savedMedicine')
  }

  // Test 2.2: Negative purchasePrice validation failure
  try {
    const invalidBatch = new MedicineBatch({
      medicineId: savedMedicine ? savedMedicine._id : new mongoose.Types.ObjectId(),
      batchNumber: 'TEST-BATCH-NEG-PURCHASE',
      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      purchasePrice: -10,
      sellingPrice: 15,
      quantity: 100
    })
    await invalidBatch.validate()
    logTest('MedicineBatch: Fail on negative purchasePrice', false, 'Expected validation to fail, but it passed')
  } catch (error) {
    const isValidationError = error.name === 'ValidationError' || (error.errors && error.errors.purchasePrice)
    logTest(
      'MedicineBatch: Fail on negative purchasePrice',
      isValidationError,
      isValidationError ? 'Correctly rejected negative purchasePrice' : error.message
    )
  }

  // Test 2.3: Negative sellingPrice validation failure
  try {
    const invalidBatch = new MedicineBatch({
      medicineId: savedMedicine ? savedMedicine._id : new mongoose.Types.ObjectId(),
      batchNumber: 'TEST-BATCH-NEG-SELLING',
      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      purchasePrice: 10,
      sellingPrice: -15,
      quantity: 100
    })
    await invalidBatch.validate()
    logTest('MedicineBatch: Fail on negative sellingPrice', false, 'Expected validation to fail, but it passed')
  } catch (error) {
    const isValidationError = error.name === 'ValidationError' || (error.errors && error.errors.sellingPrice)
    logTest(
      'MedicineBatch: Fail on negative sellingPrice',
      isValidationError,
      isValidationError ? 'Correctly rejected negative sellingPrice' : error.message
    )
  }

  // Test 2.4: Negative quantity validation failure
  try {
    const invalidBatch = new MedicineBatch({
      medicineId: savedMedicine ? savedMedicine._id : new mongoose.Types.ObjectId(),
      batchNumber: 'TEST-BATCH-NEG-QTY',
      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      purchasePrice: 10,
      sellingPrice: 15,
      quantity: -50
    })
    await invalidBatch.validate()
    logTest('MedicineBatch: Fail on negative quantity', false, 'Expected validation to fail, but it passed')
  } catch (error) {
    const isValidationError = error.name === 'ValidationError' || (error.errors && error.errors.quantity)
    logTest(
      'MedicineBatch: Fail on negative quantity',
      isValidationError,
      isValidationError ? 'Correctly rejected negative quantity' : error.message
    )
  }

  // ==========================================
  // 3. NOTIFICATION TESTS
  // ==========================================
  console.log('\n--- Running Notification Tests ---')

  const validRecipientId = new mongoose.Types.ObjectId()

  // Test 3.1: Valid Notification creation and saving
  try {
    const validNotification = new Notification({
      recipientId: validRecipientId,
      type: 'EXPIRY_WARNING',
      title: 'Batch Expiry Warning',
      message: 'Batch TEST-BATCH-001 is expiring soon',
      relatedBatchId: savedBatch ? savedBatch._id : null
    })
    savedNotification = await validNotification.save()
    logTest(
      'Notification: Save valid notification',
      true,
      `ID: ${savedNotification._id}`
    )
  } catch (error) {
    logTest('Notification: Save valid notification', false, error.message)
  }

  // Test 3.2: Invalid notification type validation failure
  try {
    const invalidNotification = new Notification({
      recipientId: validRecipientId,
      type: 'INVALID_TYPE',
      title: 'Invalid Type Test',
      message: 'Test message'
    })
    await invalidNotification.validate()
    logTest('Notification: Fail on invalid notification type', false, 'Expected validation to fail, but it passed')
  } catch (error) {
    const isValidationError = error.name === 'ValidationError' || (error.errors && error.errors.type)
    logTest(
      'Notification: Fail on invalid notification type',
      isValidationError,
      isValidationError ? 'Correctly rejected invalid type' : error.message
    )
  }

  // ==========================================
  // 4. INDEX TESTS
  // ==========================================
  console.log('\n--- Running Index Tests ---')

  // Ensure indexes are built in MongoDB
  await Medicine.init()
  await MedicineBatch.init()
  await Notification.init()

  // Fetch indexes from MongoDB
  const medicineIndexes = await Medicine.listIndexes()
  const medicineBatchIndexes = await MedicineBatch.listIndexes()
  const notificationIndexes = await Notification.listIndexes()

  console.log('Medicine Indexes:', JSON.stringify(medicineIndexes, null, 2))
  console.log('MedicineBatch Indexes:', JSON.stringify(medicineBatchIndexes, null, 2))
  console.log('Notification Indexes:', JSON.stringify(notificationIndexes, null, 2))

  // Helper to check key equality / text index presence
  const hasIndex = (indexesList, keySpec) => {
    return indexesList.some((idx) => {
      const keyKeys = Object.keys(keySpec)
      const idxKeyKeys = Object.keys(idx.key)

      // Text index special handling
      if (keySpec.name === 'text' && keySpec.genericName === 'text') {
        if (idx.key.name === 'text' && idx.key.genericName === 'text') return true
        if (idx.key._fts === 'text' && idx.weights && idx.weights.name && idx.weights.genericName) return true
        if (idx.name && idx.name.includes('name_text_genericName_text')) return true
        return false
      }

      if (keyKeys.length !== idxKeyKeys.length) return false
      return keyKeys.every((k) => idx.key[k] === keySpec[k])
    })
  }

  // Verify Medicine text index
  const hasMedTextIndex = hasIndex(medicineIndexes, { name: 'text', genericName: 'text' })
  logTest('Index Test: Medicine text index (name + genericName)', hasMedTextIndex)

  // Verify MedicineBatch compound index 1: medicineId + batchNumber
  const hasBatchNumIndex = hasIndex(medicineBatchIndexes, { medicineId: 1, batchNumber: 1 })
  logTest('Index Test: MedicineBatch index (medicineId + batchNumber)', hasBatchNumIndex)

  // Verify MedicineBatch compound index 2: medicineId + expiryDate
  const hasBatchExpiryIndex = hasIndex(medicineBatchIndexes, { medicineId: 1, expiryDate: 1 })
  logTest('Index Test: MedicineBatch index (medicineId + expiryDate)', hasBatchExpiryIndex)

  // Verify Notification compound index: recipientId + isRead + createdAt
  const hasNotificationIndex = hasIndex(notificationIndexes, { recipientId: 1, isRead: 1, createdAt: -1 })
  logTest('Index Test: Notification index (recipientId + isRead + createdAt)', hasNotificationIndex)

  // ==========================================
  // 5. CLEANUP
  // ==========================================
  console.log('\n--- Cleanup ---')
  if (savedNotification) {
    try {
      await Notification.findByIdAndDelete(savedNotification._id)
      console.log('Deleted test Notification.')
    } catch (err) {
      console.error('Error deleting test Notification:', err.message)
    }
  }

  if (savedBatch) {
    try {
      await MedicineBatch.findByIdAndDelete(savedBatch._id)
      console.log('Deleted test MedicineBatch.')
    } catch (err) {
      console.error('Error deleting test MedicineBatch:', err.message)
    }
  }

  if (savedMedicine) {
    try {
      await Medicine.findByIdAndDelete(savedMedicine._id)
      console.log('Deleted test Medicine.')
    } catch (err) {
      console.error('Error deleting test Medicine:', err.message)
    }
  }

  await mongoose.disconnect()
  console.log('Disconnected from MongoDB.')

  // ==========================================
  // 6. SUMMARY & EXIT
  // ==========================================
  console.log('\n==========================================')
  console.log(`TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`)
  console.log('==========================================\n')

  if (failedTests > 0) {
    process.exit(1)
  }
}

runTests()
