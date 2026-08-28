import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import connectDB from './config/db.js'
import authRoutes from './routes/authRoutes.js'
import expiryRoutes from './routes/expiryRoutes.js'
import medicineRoutes from './routes/medicineRoutes.js'
import batchRoutes from './routes/batchRoutes.js'
import notificationRoutes from './routes/notificationRoutes.js'

dotenv.config()

// Initialize MongoDB connection
connectDB()

const app = express()
const PORT = process.env.PORT || 5000

// Middleware
app.use(cors())
app.use(express.json())

// Routes
app.use('/api/auth', authRoutes)
app.use('/api/expiry', expiryRoutes)
app.use('/api/medicines', medicineRoutes)
app.use('/api/batches', batchRoutes)
app.use('/api/notifications', notificationRoutes)


const dbStateMap = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
}

// Health check endpoint
app.get('/api/health', (req, res) => {
  const dbState = mongoose.connection.readyState
  const dbStatus = dbStateMap[dbState] || 'unknown'

  res.status(200).json({
    status: 'ok',
    message: 'Rajput Clinic API is running',
    database: {
      status: dbStatus,
      connected: dbState === 1
    },
    timestamp: new Date().toISOString()
  })
})

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`)
})


