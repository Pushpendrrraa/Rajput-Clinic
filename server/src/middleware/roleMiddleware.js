/**
 * Middleware factory to authorize requests based on user roles.
 * Must be used after the authenticate middleware.
 * 
 * @param {...string} allowedRoles - Roles permitted to access the route
 */
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required before authorization.'
      })
    }

    const userRole = req.user.role.toUpperCase()
    const normalizedAllowedRoles = allowedRoles.map((r) => r.toUpperCase())

    if (!normalizedAllowedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: 'Access forbidden: Insufficient role permissions'
      })
    }

    next()
  }
}
