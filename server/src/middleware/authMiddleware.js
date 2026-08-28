import jwt from 'jsonwebtoken'

/**
 * Middleware to authenticate requests using JWT tokens.
 * Expects 'Authorization: Bearer <token>' header.
 */
export const authenticate = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Authorization header missing or malformed.'
      })
    }

    const token = authHeader.split(' ')[1]

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Bearer token missing.'
      })
    }

    const secret = process.env.JWT_SECRET
    if (!secret) {
      console.error('Server configuration error: JWT_SECRET environment variable is missing.')
      return res.status(500).json({
        success: false,
        message: 'Server configuration error: JWT_SECRET is missing.'
      })
    }

    const decoded = jwt.verify(token, secret)

    req.user = {
      userId: decoded.userId,
      role: decoded.role
    }

    next()
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.'
    })
  }
}
