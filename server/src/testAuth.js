import dotenv from 'dotenv'
import mongoose from 'mongoose'
import jwt from 'jsonwebtoken'
import connectDB from './config/db.js'
import User from './models/User.js'
import { register, login, getMe, hashPassword, comparePassword } from './controllers/authController.js'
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

function createMockReqRes({ body = {}, headers = {}, query = {}, user = null } = {}) {
  const req = {
    body,
    headers,
    query,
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

async function runAuthTests() {
  console.log('--- Starting Auth, User Model & Authorization Tests ---\n')

  try {
    await connectDB()
  } catch (error) {
    console.error('Failed to connect to MongoDB:', error.message)
    process.exit(1)
  }

  const createdUserIds = []

  try {
    // ==========================================
    // 1. USER MODEL TESTS
    // ==========================================
    console.log('--- 1. User Model Tests ---')

    // Test 1.1: Valid user creation
    let validUser
    try {
      const hashed = await hashPassword('Password123!')
      validUser = await User.create({
        name: 'Model Test User',
        email: 'modeltest@example.com',
        password: hashed,
        role: 'PATIENT',
        phone: '1234567890'
      })
      createdUserIds.push(validUser._id)
      logTest('User Model: Valid user creation', true, `ID: ${validUser._id}`)
    } catch (err) {
      logTest('User Model: Valid user creation', false, err.message)
    }

    // Test 1.2: Duplicate email rejection
    try {
      await User.create({
        name: 'Dup User',
        email: 'modeltest@example.com',
        password: 'Password123!',
        role: 'PATIENT'
      })
      logTest('User Model: Duplicate email rejected', false, 'Expected error for duplicate email')
    } catch (err) {
      const isDup = err.code === 11000 || err.name === 'ValidationError'
      logTest('User Model: Duplicate email rejected', isDup, isDup ? 'Correctly rejected duplicate email' : err.message)
    }

    // Test 1.3: Invalid role rejection
    try {
      await User.create({
        name: 'Bad Role User',
        email: 'badrole@example.com',
        password: 'Password123!',
        role: 'SUPERADMIN'
      })
      logTest('User Model: Invalid role rejected', false, 'Expected validation error')
    } catch (err) {
      const isValErr = err.name === 'ValidationError'
      logTest('User Model: Invalid role rejected', isValErr, isValErr ? 'Correctly rejected invalid role' : err.message)
    }

    // Test 1.4: Password is not returned in normal queries
    if (validUser) {
      const fetched = await User.findById(validUser._id)
      logTest(
        'User Model: Password hidden by default',
        fetched && fetched.password === undefined,
        fetched && fetched.password === undefined ? 'Password field omitted in query' : 'Password was exposed'
      )
    }

    // ==========================================
    // 2. PASSWORD SECURITY TESTS
    // ==========================================
    console.log('\n--- 2. Password Security Tests ---')

    const rawPassword = 'SecurePassword123'
    const hashed = await hashPassword(rawPassword)
    const isCorrect = await comparePassword(rawPassword, hashed)
    const isIncorrect = await comparePassword('WrongPassword123', hashed)

    logTest('Password: Hashing works & differs from plaintext', typeof hashed === 'string' && hashed !== rawPassword)
    logTest('Password: Correct password accepted', isCorrect === true)
    logTest('Password: Incorrect password rejected', isIncorrect === false)

    // ==========================================
    // 3. REGISTER CONTROLLER TESTS
    // ==========================================
    console.log('\n--- 3. Registration Tests ---')

    // Test 3.1: Valid PATIENT registration succeeds
    const regPatientMock = createMockReqRes({
      body: {
        name: 'Patient Reg User',
        email: 'patientreg@example.com',
        password: 'PatientPassword123',
        role: 'PATIENT',
        phone: '9876543210'
      }
    })
    await register(regPatientMock.req, regPatientMock.res)
    const isRegSuccess = regPatientMock.res.statusCode === 201 && regPatientMock.res.responseData?.success === true
    if (regPatientMock.res.responseData?.data?.id) {
      createdUserIds.push(regPatientMock.res.responseData.data.id)
    }
    logTest('Register: Valid PATIENT registration succeeds', isRegSuccess, `Status: ${regPatientMock.res.statusCode}`)

    // Test 3.2: Omitted role defaults to PATIENT
    const regNoRoleMock = createMockReqRes({
      body: {
        name: 'No Role User',
        email: 'norole@example.com',
        password: 'PatientPassword123'
      }
    })
    await register(regNoRoleMock.req, regNoRoleMock.res)
    const isNoRoleSuccess = regNoRoleMock.res.statusCode === 201 && regNoRoleMock.res.responseData?.data?.role === 'PATIENT'
    if (regNoRoleMock.res.responseData?.data?.id) {
      createdUserIds.push(regNoRoleMock.res.responseData.data.id)
    }
    logTest('Register: Registration without role defaults to PATIENT', isNoRoleSuccess, `Role: ${regNoRoleMock.res.responseData?.data?.role}`)

    // Test 3.3: Public ADMIN registration rejected with 403
    const regAdminMock = createMockReqRes({
      body: {
        name: 'Hacker Admin',
        email: 'hackeradmin@example.com',
        password: 'AdminPassword123',
        role: 'ADMIN'
      }
    })
    await register(regAdminMock.req, regAdminMock.res)
    logTest(
      'Register: Public ADMIN registration rejected with 403',
      regAdminMock.res.statusCode === 403,
      `Status: ${regAdminMock.res.statusCode}`
    )

    // Test 3.4: Public DOCTOR registration rejected with 403
    const regDoctorMock = createMockReqRes({
      body: {
        name: 'Hacker Doctor',
        email: 'hackerdoctor@example.com',
        password: 'DoctorPassword123',
        role: 'DOCTOR'
      }
    })
    await register(regDoctorMock.req, regDoctorMock.res)
    logTest(
      'Register: Public DOCTOR registration rejected with 403',
      regDoctorMock.res.statusCode === 403,
      `Status: ${regDoctorMock.res.statusCode}`
    )

    // Test 3.5: Public PHARMACIST registration rejected with 403
    const regPharmMock = createMockReqRes({
      body: {
        name: 'Hacker Pharmacist',
        email: 'hackerpharm@example.com',
        password: 'PharmPassword123',
        role: 'PHARMACIST'
      }
    })
    await register(regPharmMock.req, regPharmMock.res)
    logTest(
      'Register: Public PHARMACIST registration rejected with 403',
      regPharmMock.res.statusCode === 403,
      `Status: ${regPharmMock.res.statusCode}`
    )

    // Test 3.6: Duplicate email registration rejected with 400
    const regDupMock = createMockReqRes({
      body: {
        name: 'Dup Reg User',
        email: 'patientreg@example.com',
        password: 'PatientPassword123'
      }
    })
    await register(regDupMock.req, regDupMock.res)
    logTest(
      'Register: Duplicate email registration rejected with 400',
      regDupMock.res.statusCode === 400,
      `Status: ${regDupMock.res.statusCode}`
    )

    // ==========================================
    // 4. LOGIN CONTROLLER TESTS
    // ==========================================
    console.log('\n--- 4. Login Tests ---')

    // Create a staff user directly for tests (e.g. PHARMACIST & inactive user)
    const pharmHashed = await hashPassword('PharmSecret123')
    const pharmUser = await User.create({
      name: 'Staff Pharmacist',
      email: 'pharmacist@example.com',
      password: pharmHashed,
      role: 'PHARMACIST',
      isActive: true
    })
    createdUserIds.push(pharmUser._id)

    const inactiveHashed = await hashPassword('Inactive123')
    const inactiveUser = await User.create({
      name: 'Inactive User',
      email: 'inactive@example.com',
      password: inactiveHashed,
      role: 'PATIENT',
      isActive: false
    })
    createdUserIds.push(inactiveUser._id)

    // Test 4.1: Valid credentials return JWT
    const loginValidMock = createMockReqRes({
      body: {
        email: 'pharmacist@example.com',
        password: 'PharmSecret123'
      }
    })
    await login(loginValidMock.req, loginValidMock.res)
    const loginToken = loginValidMock.res.responseData?.data?.token
    logTest(
      'Login: Valid credentials return JWT',
      loginValidMock.res.statusCode === 200 && typeof loginToken === 'string',
      `Status: ${loginValidMock.res.statusCode}`
    )

    // Test 4.2: Invalid password rejected
    const loginBadPassMock = createMockReqRes({
      body: {
        email: 'pharmacist@example.com',
        password: 'WrongPassword'
      }
    })
    await login(loginBadPassMock.req, loginBadPassMock.res)
    logTest(
      'Login: Invalid password rejected',
      loginBadPassMock.res.statusCode === 401 && loginBadPassMock.res.responseData?.message === 'Invalid email or password',
      `Message: ${loginBadPassMock.res.responseData?.message}`
    )

    // Test 4.3: Nonexistent email rejected
    const loginNoUserMock = createMockReqRes({
      body: {
        email: 'nonexistent@example.com',
        password: 'PharmSecret123'
      }
    })
    await login(loginNoUserMock.req, loginNoUserMock.res)
    logTest(
      'Login: Nonexistent email rejected',
      loginNoUserMock.res.statusCode === 401 && loginNoUserMock.res.responseData?.message === 'Invalid email or password',
      `Message: ${loginNoUserMock.res.responseData?.message}`
    )

    // Test 4.4: Inactive user rejected
    const loginInactiveMock = createMockReqRes({
      body: {
        email: 'inactive@example.com',
        password: 'Inactive123'
      }
    })
    await login(loginInactiveMock.req, loginInactiveMock.res)
    logTest(
      'Login: Inactive user rejected',
      loginInactiveMock.res.statusCode === 401 && loginInactiveMock.res.responseData?.message === 'Account is deactivated',
      `Message: ${loginInactiveMock.res.responseData?.message}`
    )

    // ==========================================
    // 5. JWT & AUTH MIDDLEWARE TESTS
    // ==========================================
    console.log('\n--- 5. JWT & Auth Middleware Tests ---')

    // Test 5.1: Valid token accepted
    let authNextCalled = false
    const validAuthMock = createMockReqRes({
      headers: {
        authorization: `Bearer ${loginToken}`
      }
    })
    authenticate(validAuthMock.req, validAuthMock.res, () => {
      authNextCalled = true
    })
    logTest(
      'Auth Middleware: Valid token accepted',
      authNextCalled && validAuthMock.req.user?.userId.toString() === pharmUser._id.toString() && validAuthMock.req.user?.role === 'PHARMACIST',
      `Attached req.user: ${JSON.stringify(validAuthMock.req.user)}`
    )

    // Test 5.2: Missing token header rejected
    const missingAuthMock = createMockReqRes({ headers: {} })
    authenticate(missingAuthMock.req, missingAuthMock.res, () => {})
    logTest('Auth Middleware: Missing token rejected with 401', missingAuthMock.res.statusCode === 401)

    // Test 5.3: Invalid token signature rejected
    const invalidAuthMock = createMockReqRes({
      headers: { authorization: 'Bearer invalid.jwt.token' }
    })
    authenticate(invalidAuthMock.req, invalidAuthMock.res, () => {})
    logTest('Auth Middleware: Invalid token rejected with 401', invalidAuthMock.res.statusCode === 401)

    // Test 5.4: Expired token rejected
    const expiredToken = jwt.sign(
      { userId: pharmUser._id, role: 'PHARMACIST' },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' }
    )
    const expiredAuthMock = createMockReqRes({
      headers: { authorization: `Bearer ${expiredToken}` }
    })
    authenticate(expiredAuthMock.req, expiredAuthMock.res, () => {})
    logTest('Auth Middleware: Expired token rejected with 401', expiredAuthMock.res.statusCode === 401)

    // ==========================================
    // 6. ROLE MIDDLEWARE TESTS
    // ==========================================
    console.log('\n--- 6. Role Middleware Tests ---')

    const adminRoleMiddleware = authorizeRoles('ADMIN')
    const staffRoleMiddleware = authorizeRoles('ADMIN', 'PHARMACIST')

    // Test 6.1: ADMIN accepted by ADMIN-only middleware
    let adminNextCalled = false
    const adminReqMock = createMockReqRes({ user: { userId: '123', role: 'ADMIN' } })
    adminRoleMiddleware(adminReqMock.req, adminReqMock.res, () => { adminNextCalled = true })
    logTest('Role Middleware: ADMIN accepted by ADMIN-only route', adminNextCalled)

    // Test 6.2: PHARMACIST rejected by ADMIN-only middleware
    const pharmOnAdminMock = createMockReqRes({ user: { userId: '123', role: 'PHARMACIST' } })
    adminRoleMiddleware(pharmOnAdminMock.req, pharmOnAdminMock.res, () => {})
    logTest('Role Middleware: PHARMACIST rejected by ADMIN-only route (403)', pharmOnAdminMock.res.statusCode === 403)

    // Test 6.3: PHARMACIST accepted by ADMIN/PHARMACIST middleware
    let staffNextCalled = false
    const pharmReqMock = createMockReqRes({ user: { userId: '123', role: 'PHARMACIST' } })
    staffRoleMiddleware(pharmReqMock.req, pharmReqMock.res, () => { staffNextCalled = true })
    logTest('Role Middleware: PHARMACIST accepted by ADMIN/PHARMACIST route', staffNextCalled)

    // Test 6.4: PATIENT rejected from ADMIN/PHARMACIST middleware
    const patientOnStaffMock = createMockReqRes({ user: { userId: '123', role: 'PATIENT' } })
    staffRoleMiddleware(patientOnStaffMock.req, patientOnStaffMock.res, () => {})
    logTest('Role Middleware: PATIENT rejected by ADMIN/PHARMACIST route (403)', patientOnStaffMock.res.statusCode === 403)

    // ==========================================
    // 7. CURRENT USER ENDPOINT (GET /me)
    // ==========================================
    console.log('\n--- 7. Current User (/api/auth/me) Tests ---')

    const meMock = createMockReqRes({ user: { userId: pharmUser._id, role: 'PHARMACIST' } })
    await getMe(meMock.req, meMock.res)
    const meData = meMock.res.responseData?.data
    logTest(
      'GET /api/auth/me returns authenticated user details',
      meMock.res.statusCode === 200 && meData?.email === 'pharmacist@example.com' && meData?.password === undefined,
      `Email: ${meData?.email}, Role: ${meData?.role}`
    )

    // ==========================================
    // 8. EXPIRY API AUTHORIZATION TESTS
    // ==========================================
    console.log('\n--- 8. Expiry API Authorization Tests ---')

    // Test unauthenticated access to expiry
    const expiryUnauthMock = createMockReqRes({ headers: {} })
    authenticate(expiryUnauthMock.req, expiryUnauthMock.res, () => {})
    logTest('Expiry Authorization: Unauthenticated request rejected (401)', expiryUnauthMock.res.statusCode === 401)

    // Test PATIENT access to expiry
    const expiryPatientMock = createMockReqRes({ user: { userId: '123', role: 'PATIENT' } })
    staffRoleMiddleware(expiryPatientMock.req, expiryPatientMock.res, () => {})
    logTest('Expiry Authorization: PATIENT request rejected (403)', expiryPatientMock.res.statusCode === 403)

    // Test PHARMACIST access to expiry
    let expiryPharmPassed = false
    const expiryPharmMock = createMockReqRes({ user: { userId: '123', role: 'PHARMACIST' } })
    staffRoleMiddleware(expiryPharmMock.req, expiryPharmMock.res, () => { expiryPharmPassed = true })
    logTest('Expiry Authorization: PHARMACIST request accepted', expiryPharmPassed)

    // Test ADMIN access to expiry
    let expiryAdminPassed = false
    const expiryAdminMock = createMockReqRes({ user: { userId: '123', role: 'ADMIN' } })
    staffRoleMiddleware(expiryAdminMock.req, expiryAdminMock.res, () => { expiryAdminPassed = true })
    logTest('Expiry Authorization: ADMIN request accepted', expiryAdminPassed)

  } catch (error) {
    console.error('Test execution error:', error)
    failedTests++
  } finally {
    // ==========================================
    // CLEANUP
    // ==========================================
    console.log('\n--- Cleaning up temporary test users ---')
    if (createdUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdUserIds } })
      console.log(`Deleted ${createdUserIds.length} test User records.`)
    }

    await mongoose.disconnect()
    console.log('Disconnected from MongoDB.')
  }

  // ==========================================
  // SUMMARY & EXIT
  // ==========================================
  console.log('\n==========================================')
  console.log(`AUTH TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`)
  console.log('==========================================\n')

  if (failedTests > 0) {
    process.exit(1)
  }
}

runAuthTests()
