import dotenv from 'dotenv'
import mongoose from 'mongoose'
import jwt from 'jsonwebtoken'
import connectDB from './config/db.js'
import User from './models/User.js'
import Medicine from './models/Medicine.js'
import MedicineBatch from './models/MedicineBatch.js'
import Notification from './models/Notification.js'
import {
  getMedicines,
  createMedicine,
  getMedicineById,
  updateMedicine,
  deleteMedicine
} from './controllers/medicineController.js'
import {
  getBatches,
  createBatchController,
  getBatchesByMedicineController,
  adjustBatchStockController
} from './controllers/batchController.js'
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead
} from './controllers/notificationController.js'
import { checkAndGenerateNotifications, LOW_STOCK_THRESHOLD } from './services/inventoryService.js'
import { authenticate } from './middleware/authMiddleware.js'
import { authorizeRoles } from './middleware/roleMiddleware.js'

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

/**
 * Creates mock req and res objects for testing controllers & middlewares directly.
 */
function createMockReqRes({ body = {}, params = {}, query = {}, headers = {}, user = null } = {}) {
  const req = {
    body,
    params,
    query,
    headers,
    user
  }

  const res = {
    statusCode: 200,
    responseData: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(data) {
      this.responseData = data
      return this
    }
  }

  return { req, res }
}

async function runInventoryTests() {
  console.log('--- Starting Step 7 Medicine & Inventory Management API Unit Tests ---\n')

  try {
    await connectDB()
  } catch (error) {
    console.error('Failed to connect to MongoDB:', error.message)
    process.exit(1)
  }

  const createdUserIds = []
  const createdMedicineIds = []
  const createdBatchIds = []

  let adminUser, pharmacistUser, doctorUser, patientUser
  let adminToken, pharmacistToken, doctorToken, patientToken

  try {
    // 0. Setup test users for role authorization testing
    adminUser = await User.create({
      name: 'Admin Test User',
      email: 'admin_inv_test@example.com',
      password: 'Password123!',
      role: 'ADMIN'
    })
    createdUserIds.push(adminUser._id)

    pharmacistUser = await User.create({
      name: 'Pharmacist Test User',
      email: 'pharm_inv_test@example.com',
      password: 'Password123!',
      role: 'PHARMACIST'
    })
    createdUserIds.push(pharmacistUser._id)

    doctorUser = await User.create({
      name: 'Doctor Test User',
      email: 'doc_inv_test@example.com',
      password: 'Password123!',
      role: 'DOCTOR'
    })
    createdUserIds.push(doctorUser._id)

    patientUser = await User.create({
      name: 'Patient Test User',
      email: 'pat_inv_test@example.com',
      password: 'Password123!',
      role: 'PATIENT'
    })
    createdUserIds.push(patientUser._id)

    const secret = process.env.JWT_SECRET || 'fallback_secret'
    adminToken = jwt.sign({ userId: adminUser._id, role: 'ADMIN' }, secret, { expiresIn: '1h' })
    pharmacistToken = jwt.sign({ userId: pharmacistUser._id, role: 'PHARMACIST' }, secret, { expiresIn: '1h' })
    doctorToken = jwt.sign({ userId: doctorUser._id, role: 'DOCTOR' }, secret, { expiresIn: '1h' })
    patientToken = jwt.sign({ userId: patientUser._id, role: 'PATIENT' }, secret, { expiresIn: '1h' })

    const adminContext = { userId: adminUser._id.toString(), role: 'ADMIN' }
    const pharmacistContext = { userId: pharmacistUser._id.toString(), role: 'PHARMACIST' }
    const doctorContext = { userId: doctorUser._id.toString(), role: 'DOCTOR' }
    const patientContext = { userId: patientUser._id.toString(), role: 'PATIENT' }

    // ==========================================
    // 1. MEDICINE API TESTS
    // ==========================================
    console.log('--- 1. Medicine API Tests ---')

    // Test 1.1: Medicine creation by Pharmacist
    let createdMed1
    const { req: reqCreate1, res: resCreate1 } = createMockReqRes({
      user: pharmacistContext,
      body: {
        name: 'Amoxicillin 500mg',
        genericName: 'Amoxicillin',
        manufacturer: 'Cipla',
        category: 'Antibiotic',
        unit: 'CAPSULE'
      }
    })
    await createMedicine(reqCreate1, resCreate1)
    logTest(
      'Medicine creation (valid input)',
      resCreate1.statusCode === 201 && resCreate1.responseData.success && resCreate1.responseData.data._id,
      `Status: ${resCreate1.statusCode}, Name: ${resCreate1.responseData?.data?.name}`
    )
    if (resCreate1.responseData?.data?._id) {
      createdMed1 = resCreate1.responseData.data
      createdMedicineIds.push(createdMed1._id)
    }

    // Test 1.2: Second Medicine creation for search/filter tests
    let createdMed2
    const { req: reqCreate2, res: resCreate2 } = createMockReqRes({
      user: adminContext,
      body: {
        name: 'Ibuprofen 400mg',
        genericName: 'Ibuprofen',
        manufacturer: 'Sun Pharma',
        category: 'Analgesic',
        unit: 'TABLET'
      }
    })
    await createMedicine(reqCreate2, resCreate2)
    if (resCreate2.responseData?.data?._id) {
      createdMed2 = resCreate2.responseData.data
      createdMedicineIds.push(createdMed2._id)
    }

    // Test 1.3: Medicine retrieval (GET /api/medicines)
    const { req: reqGetMeds, res: resGetMeds } = createMockReqRes({
      user: doctorContext
    })
    await getMedicines(reqGetMeds, resGetMeds)
    const foundMed1 = resGetMeds.responseData?.data?.some((m) => m._id.toString() === createdMed1._id.toString())
    logTest(
      'Medicine retrieval (GET all medicines)',
      resGetMeds.statusCode === 200 && resGetMeds.responseData.success && foundMed1,
      `Returned ${resGetMeds.responseData?.count} items`
    )

    // Test 1.4: Medicine retrieval by ID
    const { req: reqGetMedId, res: resGetMedId } = createMockReqRes({
      user: doctorContext,
      params: { id: createdMed1._id.toString() }
    })
    await getMedicineById(reqGetMedId, resGetMedId)
    logTest(
      'Medicine retrieval by ID',
      resGetMedId.statusCode === 200 && resGetMedId.responseData?.data?.name === 'Amoxicillin 500mg',
      `Found: ${resGetMedId.responseData?.data?.name}`
    )

    // Test 1.5: Medicine search by name / genericName
    const { req: reqSearch, res: resSearch } = createMockReqRes({
      user: pharmacistContext,
      query: { search: 'Amoxicillin' }
    })
    await getMedicines(reqSearch, resSearch)
    const searchMatch = resSearch.responseData?.data?.some((m) => m._id.toString() === createdMed1._id.toString())
    logTest(
      'Medicine search by query string',
      resSearch.statusCode === 200 && searchMatch,
      `Search query 'Amoxicillin' returned ${resSearch.responseData?.count} result(s)`
    )

    // Test 1.6: Medicine filtering by category and unit
    const { req: reqFilter, res: resFilter } = createMockReqRes({
      user: pharmacistContext,
      query: { category: 'Analgesic', unit: 'TABLET' }
    })
    await getMedicines(reqFilter, resFilter)
    const filterMatch = resFilter.responseData?.data?.every(
      (m) => m.category.toLowerCase() === 'analgesic' && m.unit === 'TABLET'
    )
    logTest(
      'Medicine category & unit filtering',
      resFilter.statusCode === 200 && filterMatch && resFilter.responseData?.count > 0,
      `Matched ${resFilter.responseData?.count} item(s)`
    )

    // Test 1.7: Medicine update (PUT /api/medicines/:id)
    const { req: reqUpdate, res: resUpdate } = createMockReqRes({
      user: adminContext,
      params: { id: createdMed1._id.toString() },
      body: { name: 'Amoxicillin 500mg (Updated)', manufacturer: 'Cipla Labs' }
    })
    await updateMedicine(reqUpdate, resUpdate)
    logTest(
      'Medicine update',
      resUpdate.statusCode === 200 && resUpdate.responseData?.data?.name === 'Amoxicillin 500mg (Updated)',
      `Updated name: ${resUpdate.responseData?.data?.name}`
    )

    // Test 1.8: Invalid medicine data rejection (missing name, invalid unit)
    const { req: reqInvalidUnit, res: resInvalidUnit } = createMockReqRes({
      user: pharmacistContext,
      body: { name: 'Bad Unit Med', unit: 'INVALID_UNIT_TYPE' }
    })
    await createMedicine(reqInvalidUnit, resInvalidUnit)
    logTest(
      'Invalid medicine unit rejection',
      resInvalidUnit.statusCode === 400 && !resInvalidUnit.responseData.success,
      `Rejected with: ${resInvalidUnit.responseData?.message}`
    )

    // Test 1.9: Medicine soft-delete
    let tempMedToDelete = await Medicine.create({
      name: 'Temp Delete Medicine',
      unit: 'BOTTLE'
    })
    createdMedicineIds.push(tempMedToDelete._id)

    const { req: reqDelete, res: resDelete } = createMockReqRes({
      user: adminContext,
      params: { id: tempMedToDelete._id.toString() }
    })
    await deleteMedicine(reqDelete, resDelete)
    logTest(
      'Medicine soft-delete',
      resDelete.statusCode === 200 && resDelete.responseData?.data?.isDeleted === true,
      `Status: ${resDelete.statusCode}, isDeleted=${resDelete.responseData?.data?.isDeleted}`
    )

    // Verify soft-deleted medicine is excluded from GET /api/medicines
    const { req: reqVerifyDeleted, res: resVerifyDeleted } = createMockReqRes({ user: doctorContext })
    await getMedicines(reqVerifyDeleted, resVerifyDeleted)
    const deletedInList = resVerifyDeleted.responseData?.data?.some((m) => m._id.toString() === tempMedToDelete._id.toString())
    logTest(
      'Soft-deleted medicine excluded from default GET list',
      !deletedInList,
      'Soft-deleted medicine correctly omitted'
    )

    // ==========================================
    // 2. INVENTORY / BATCH API TESTS
    // ==========================================
    console.log('\n--- 2. Inventory / Batch API Tests ---')

    const dateToday = new Date()
    const createFutureDate = (days) => new Date(dateToday.getTime() + days * 24 * 60 * 60 * 1000)

    // Test 2.1: Valid batch creation
    let createdBatch1, createdBatch2, createdBatch3
    const { req: reqCreateBatch1, res: resCreateBatch1 } = createMockReqRes({
      user: pharmacistContext,
      body: {
        medicineId: createdMed1._id.toString(),
        batchNumber: 'BATCH-AMX-001',
        expiryDate: createFutureDate(90),
        purchasePrice: 50,
        sellingPrice: 75,
        quantity: 100,
        supplier: 'MediSupply Co'
      }
    })
    await createBatchController(reqCreateBatch1, resCreateBatch1)
    logTest(
      'Batch creation (valid input)',
      resCreateBatch1.statusCode === 201 && resCreateBatch1.responseData?.data?._id,
      `ID: ${resCreateBatch1.responseData?.data?._id}`
    )
    if (resCreateBatch1.responseData?.data?._id) {
      createdBatch1 = resCreateBatch1.responseData.data
      createdBatchIds.push(createdBatch1._id)
    }

    // Test 2.2: Invalid medicine reference rejection
    const invalidObjId = new mongoose.Types.ObjectId()
    const { req: reqBadMedRef, res: resBadMedRef } = createMockReqRes({
      user: pharmacistContext,
      body: {
        medicineId: invalidObjId.toString(),
        batchNumber: 'BATCH-BAD-001',
        expiryDate: createFutureDate(30),
        purchasePrice: 10,
        sellingPrice: 15,
        quantity: 20
      }
    })
    await createBatchController(reqBadMedRef, resBadMedRef)
    logTest(
      'Invalid medicine reference rejection',
      resBadMedRef.statusCode === 400 && !resBadMedRef.responseData.success,
      `Message: ${resBadMedRef.responseData?.message}`
    )

    // Test 2.3: Create additional batches with different expiry dates for FEFO test
    const { req: reqCreateBatch2, res: resCreateBatch2 } = createMockReqRes({
      user: adminContext,
      body: {
        medicineId: createdMed1._id.toString(),
        batchNumber: 'BATCH-AMX-EARLIER',
        expiryDate: createFutureDate(10), // Earlier expiry
        purchasePrice: 48,
        sellingPrice: 75,
        quantity: 15,
        supplier: 'MediSupply Co'
      }
    })
    await createBatchController(reqCreateBatch2, resCreateBatch2)
    if (resCreateBatch2.responseData?.data?._id) {
      createdBatch2 = resCreateBatch2.responseData.data
      createdBatchIds.push(createdBatch2._id)
    }

    const { req: reqCreateBatch3, res: resCreateBatch3 } = createMockReqRes({
      user: pharmacistContext,
      body: {
        medicineId: createdMed1._id.toString(),
        batchNumber: 'BATCH-AMX-LATER',
        expiryDate: createFutureDate(180), // Later expiry
        purchasePrice: 52,
        sellingPrice: 80,
        quantity: 200,
        supplier: 'PharmaDist'
      }
    })
    await createBatchController(reqCreateBatch3, resCreateBatch3)
    if (resCreateBatch3.responseData?.data?._id) {
      createdBatch3 = resCreateBatch3.responseData.data
      createdBatchIds.push(createdBatch3._id)
    }

    // Test 2.4: FEFO ordering verification (GET /api/batches/medicine/:medicineId)
    const { req: reqFEFO, res: resFEFO } = createMockReqRes({
      user: doctorContext,
      params: { medicineId: createdMed1._id.toString() }
    })
    await getBatchesByMedicineController(reqFEFO, resFEFO)

    const fefoBatches = resFEFO.responseData?.data || []
    let isFEFOSorted = fefoBatches.length >= 3
    for (let i = 0; i < fefoBatches.length - 1; i++) {
      if (new Date(fefoBatches[i].expiryDate) > new Date(fefoBatches[i + 1].expiryDate)) {
        isFEFOSorted = false
        break
      }
    }
    logTest(
      'FEFO ordering (batches sorted by expiryDate ascending)',
      resFEFO.statusCode === 200 && isFEFOSorted,
      `Returned ${fefoBatches.length} batches in correct FEFO order`
    )

    // Test 2.5: Stock increase (PATCH /api/batches/:id/stock with delta > 0)
    const { req: reqIncStock, res: resIncStock } = createMockReqRes({
      user: pharmacistContext,
      params: { id: createdBatch1._id.toString() },
      body: { delta: 25 }
    })
    await adjustBatchStockController(reqIncStock, resIncStock)
    logTest(
      'Stock increase (positive delta)',
      resIncStock.statusCode === 200 && resIncStock.responseData?.data?.quantity === 125,
      `Previous Qty: 100, New Qty: ${resIncStock.responseData?.data?.quantity}`
    )

    // Test 2.6: Stock decrease (PATCH /api/batches/:id/stock with delta < 0)
    const { req: reqDecStock, res: resDecStock } = createMockReqRes({
      user: pharmacistContext,
      params: { id: createdBatch1._id.toString() },
      body: { delta: -25 }
    })
    await adjustBatchStockController(reqDecStock, resDecStock)
    logTest(
      'Stock decrease (negative delta)',
      resDecStock.statusCode === 200 && resDecStock.responseData?.data?.quantity === 100,
      `New Qty: ${resDecStock.responseData?.data?.quantity}`
    )

    // Test 2.7: Negative stock rejection
    const { req: reqNegStock, res: resNegStock } = createMockReqRes({
      user: adminContext,
      params: { id: createdBatch1._id.toString() },
      body: { delta: -500 }
    })
    await adjustBatchStockController(reqNegStock, resNegStock)
    logTest(
      'Negative stock rejection',
      resNegStock.statusCode === 400 && !resNegStock.responseData.success,
      `Message: ${resNegStock.responseData?.message}`
    )

    // ==========================================
    // 3. NOTIFICATION INTEGRATION & DEDUPLICATION TESTS
    // ==========================================
    console.log('\n--- 3. Notification Integration & Deduplication Tests ---')

    // Test 3.1: Expiring-soon batch notification generation
    // createdBatch2 has expiryDate = today + 10 days (or let's adjust stock to trigger check, or batch creation already triggered check!)
    // Let's create an expiring-soon batch (expiryDate = today + 3 days)
    const { req: reqExpiringSoonBatch, res: resExpiringSoonBatch } = createMockReqRes({
      user: pharmacistContext,
      body: {
        medicineId: createdMed1._id.toString(),
        batchNumber: 'BATCH-EXP-SOON-TEST',
        expiryDate: createFutureDate(3),
        purchasePrice: 10,
        sellingPrice: 15,
        quantity: 50
      }
    })
    await createBatchController(reqExpiringSoonBatch, resExpiringSoonBatch)
    const expiringSoonBatch = resExpiringSoonBatch.responseData?.data
    if (expiringSoonBatch) createdBatchIds.push(expiringSoonBatch._id)

    // Check notifications generated for Pharmacist
    const { req: reqGetNotifs1, res: resGetNotifs1 } = createMockReqRes({
      user: pharmacistContext
    })
    await getNotifications(reqGetNotifs1, resGetNotifs1)
    const hasExpiringNotif = resGetNotifs1.responseData?.data?.some(
      (n) => n.title === 'Batch Expiring Soon' && n.relatedBatchId?._id?.toString() === expiringSoonBatch._id.toString()
    )
    logTest(
      'Expiry notification generation (Expiring Soon)',
      resGetNotifs1.statusCode === 200 && hasExpiringNotif,
      `Notification created for pharmacist`
    )

    // Test 3.2: Low stock notification generation (quantity <= LOW_STOCK_THRESHOLD)
    const { req: reqLowStockBatch, res: resLowStockBatch } = createMockReqRes({
      user: pharmacistContext,
      body: {
        medicineId: createdMed1._id.toString(),
        batchNumber: 'BATCH-LOW-STOCK-TEST',
        expiryDate: createFutureDate(100),
        purchasePrice: 10,
        sellingPrice: 15,
        quantity: 5 // <= LOW_STOCK_THRESHOLD (10)
      }
    })
    await createBatchController(reqLowStockBatch, resLowStockBatch)
    const lowStockBatch = resLowStockBatch.responseData?.data
    if (lowStockBatch) createdBatchIds.push(lowStockBatch._id)

    const { req: reqGetNotifs2, res: resGetNotifs2 } = createMockReqRes({
      user: adminContext
    })
    await getNotifications(reqGetNotifs2, resGetNotifs2)
    const hasLowStockNotif = resGetNotifs2.responseData?.data?.some(
      (n) => n.type === 'LOW_STOCK' && n.relatedBatchId?._id?.toString() === lowStockBatch._id.toString()
    )
    logTest(
      'Low-stock notification generation (quantity <= 10)',
      resGetNotifs2.statusCode === 200 && hasLowStockNotif,
      `Notification created for admin`
    )

    // Test 3.3: Notification deduplication (triggering check multiple times)
    const initialNotifCount = (await Notification.find({ recipientId: adminUser._id })).length
    await checkAndGenerateNotifications(lowStockBatch)
    await checkAndGenerateNotifications(lowStockBatch)
    const finalNotifCount = (await Notification.find({ recipientId: adminUser._id })).length
    logTest(
      'Notification deduplication (no duplicate entries created)',
      initialNotifCount === finalNotifCount,
      `Count before: ${initialNotifCount}, Count after repeated calls: ${finalNotifCount}`
    )

    // Test 3.4: Mark single notification as read
    const notifToRead = resGetNotifs1.responseData?.data?.[0]
    let readNotifId = notifToRead ? notifToRead._id.toString() : null

    if (readNotifId) {
      const { req: reqMarkRead, res: resMarkRead } = createMockReqRes({
        user: pharmacistContext,
        params: { id: readNotifId }
      })
      await markNotificationRead(reqMarkRead, resMarkRead)
      logTest(
        'Mark single notification as read',
        resMarkRead.statusCode === 200 && resMarkRead.responseData?.data?.isRead === true,
        `Status: ${resMarkRead.statusCode}, isRead=${resMarkRead.responseData?.data?.isRead}`
      )
    } else {
      logTest('Mark single notification as read', false, 'No notification available to read')
    }

    // Test 3.5: Mark all notifications as read
    const { req: reqMarkAll, res: resMarkAll } = createMockReqRes({
      user: pharmacistContext
    })
    await markAllNotificationsRead(reqMarkAll, resMarkAll)
    const unreadRemaining = await Notification.countDocuments({ recipientId: pharmacistUser._id, isRead: false })
    logTest(
      'Mark all notifications as read',
      resMarkAll.statusCode === 200 && unreadRemaining === 0,
      `Modified count: ${resMarkAll.responseData?.modifiedCount}, Unread remaining: ${unreadRemaining}`
    )

    // ==========================================
    // 4. ROLE-BASED AUTHORIZATION TESTS
    // ==========================================
    console.log('\n--- 4. Role-Based Authorization Tests ---')

    // Test 4.1: ADMIN permissions
    const { req: reqAdminMed, res: resAdminMed } = createMockReqRes({ user: adminContext })
    await getMedicines(reqAdminMed, resAdminMed)
    logTest('ADMIN full medicine/inventory read permission', resAdminMed.statusCode === 200)

    // Test 4.2: PHARMACIST permissions
    const { req: reqPharmMed, res: resPharmMed } = createMockReqRes({ user: pharmacistContext })
    await getMedicines(reqPharmMed, resPharmMed)
    logTest('PHARMACIST full medicine/inventory read permission', resPharmMed.statusCode === 200)

    // Test 4.3: DOCTOR read permission
    const { req: reqDocMed, res: resDocMed } = createMockReqRes({ user: doctorContext })
    await getMedicines(reqDocMed, resDocMed)
    logTest('DOCTOR read-only medicine access allowed', resDocMed.statusCode === 200)

    const { req: reqDocBatch, res: resDocBatch } = createMockReqRes({ user: doctorContext })
    await getBatches(reqDocBatch, resDocBatch)
    logTest('DOCTOR read-only batch access allowed', resDocBatch.statusCode === 200)

    // Test 4.4: DOCTOR write rejection via roleMiddleware
    const doctorWriteMiddleware = authorizeRoles('ADMIN', 'PHARMACIST')
    const { req: reqDocWrite, res: resDocWrite } = createMockReqRes({ user: doctorContext })
    let docWriteNextCalled = false
    doctorWriteMiddleware(reqDocWrite, resDocWrite, () => {
      docWriteNextCalled = true
    })
    logTest(
      'DOCTOR write action rejected with 403 Forbidden',
      resDocWrite.statusCode === 403 && !docWriteNextCalled,
      `Status: ${resDocWrite.statusCode}, Message: ${resDocWrite.responseData?.message}`
    )

    // Test 4.5: PATIENT rejection across APIs
    const patientMiddleware = authorizeRoles('ADMIN', 'PHARMACIST', 'DOCTOR')
    const { req: reqPatientAccess, res: resPatientAccess } = createMockReqRes({ user: patientContext })
    let patientNextCalled = false
    patientMiddleware(reqPatientAccess, resPatientAccess, () => {
      patientNextCalled = true
    })
    logTest(
      'PATIENT access rejected with 403 Forbidden',
      resPatientAccess.statusCode === 403 && !patientNextCalled,
      `Status: ${resPatientAccess.statusCode}`
    )

    // Test 4.6: Unauthenticated rejection via authMiddleware
    const { req: reqUnauth, res: resUnauth } = createMockReqRes({ headers: {} })
    let unauthNextCalled = false
    authenticate(reqUnauth, resUnauth, () => {
      unauthNextCalled = true
    })
    logTest(
      'Unauthenticated request rejected with 401 Unauthorized',
      resUnauth.statusCode === 401 && !unauthNextCalled,
      `Status: ${resUnauth.statusCode}`
    )

  } catch (error) {
    console.error('Test execution error:', error)
    failedTests++
  } finally {
    // Cleanup temporary test data
    console.log('\n--- Cleaning up temporary test data ---')
    if (createdBatchIds.length > 0) {
      await MedicineBatch.deleteMany({ _id: { $in: createdBatchIds } })
      await Notification.deleteMany({ relatedBatchId: { $in: createdBatchIds } })
      console.log(`Deleted ${createdBatchIds.length} test MedicineBatch records & associated notifications.`)
    }
    if (createdMedicineIds.length > 0) {
      await Medicine.deleteMany({ _id: { $in: createdMedicineIds } })
      console.log(`Deleted ${createdMedicineIds.length} test Medicine records.`)
    }
    if (createdUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdUserIds } })
      await Notification.deleteMany({ recipientId: { $in: createdUserIds } })
      console.log(`Deleted ${createdUserIds.length} test User records & notifications.`)
    }

    await mongoose.disconnect()
    console.log('Disconnected from MongoDB.')
  }

  // Summary & Exit
  console.log('\n==========================================')
  console.log(`INVENTORY TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`)
  console.log('==========================================\n')

  if (failedTests > 0) {
    process.exit(1)
  }
}

runInventoryTests()
