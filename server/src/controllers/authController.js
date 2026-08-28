import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import User, { USER_ROLES } from '../models/User.js'

/**
 * Hashes a plaintext password securely using bcrypt.
 * @param {string} password 
 * @returns {Promise<string>}
 */
export const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(10)
  return bcrypt.hash(password, salt)
}

/**
 * Compares a plaintext password with a hashed password.
 * @param {string} password 
 * @param {string} hashedPassword 
 * @returns {Promise<boolean>}
 */
export const comparePassword = async (password, hashedPassword) => {
  return bcrypt.compare(password, hashedPassword)
}

/**
 * Register a new user (Public endpoint, defaults to PATIENT role).
 * Staff roles (ADMIN, DOCTOR, PHARMACIST) are forbidden from public registration.
 * POST /api/auth/register
 */
export const register = async (req, res) => {
  try {
    const { name, email, password, role, phone } = req.body

    // Validate required fields
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Name is required' })
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ success: false, message: 'Email is required' })
    }
    if (!password) {
      return res.status(400).json({ success: false, message: 'Password is required' })
    }

    // Validate email format
    const emailRegex = /^\S+@\S+\.\S+$/
    if (!emailRegex.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'Invalid email format' })
    }

    // Validate password length
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long' })
    }

    // Handle role validation & public registration security
    const targetRole = role ? role.toString().trim().toUpperCase() : 'PATIENT'

    if (!USER_ROLES.includes(targetRole)) {
      return res.status(400).json({ success: false, message: `${targetRole} is not a valid user role` })
    }

    // Security Rule: Public registration only allows PATIENT role
    if (targetRole !== 'PATIENT') {
      return res.status(403).json({
        success: false,
        message: 'Public registration for staff roles (ADMIN, DOCTOR, PHARMACIST) is forbidden'
      })
    }

    const normalizedEmail = email.trim().toLowerCase()

    // Check if email already exists
    const existingUser = await User.findOne({ email: normalizedEmail })
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Email is already registered' })
    }

    // Hash password & create user
    const hashedPassword = await hashPassword(password)

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: targetRole,
      phone: phone ? phone.trim() : ''
    })

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during registration'
    })
  }
}

/**
 * Authenticates a user and returns a JWT token.
 * POST /api/auth/login
 */
export const login = async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      })
    }

    const normalizedEmail = email.trim().toLowerCase()

    // Retrieve user including the password field
    const user = await User.findOne({ email: normalizedEmail }).select('+password')

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      })
    }

    // Check if user account is active
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated'
      })
    }

    // Verify password
    const isPasswordValid = await comparePassword(password, user.password)
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      })
    }

    const secret = process.env.JWT_SECRET
    if (!secret) {
      console.error('Server configuration error: JWT_SECRET is missing')
      return res.status(500).json({
        success: false,
        message: 'Server configuration error: JWT_SECRET is missing'
      })
    }

    const expiresIn = process.env.JWT_EXPIRES_IN || '1d'

    const token = jwt.sign(
      {
        userId: user._id,
        role: user.role
      },
      secret,
      { expiresIn }
    )

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role
        }
      }
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during login'
    })
  }
}

/**
 * Returns current authenticated user profile.
 * GET /api/auth/me
 */
export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId)

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      })
    }

    return res.status(200).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone || '',
        isActive: user.isActive
      }
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error fetching user profile'
    })
  }
}
