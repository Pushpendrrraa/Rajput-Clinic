# Rajput Clinic

A clean, modern full-stack clinic management system.

## Project Structure

```
Rajput Clinic/
├── client/          # React + Vite frontend with Tailwind CSS & React Router
└── server/          # Node.js + Express backend with Mongoose
```

## Getting Started

### Prerequisites
- Node.js (v18+)
- npm

### Running the Backend
```bash
cd server
npm install          # Install backend dependencies (if needed)
npm run dev          # Starts the Express server with nodemon on http://localhost:5000
```

### Running the Frontend
```bash
cd client
npm install          # Install frontend dependencies (if needed)
npm run dev          # Starts Vite dev server on http://localhost:5173
```

## API Endpoints

- `GET /api/health` - Health check endpoint confirming that the API is running.
