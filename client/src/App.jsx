import { Routes, Route } from 'react-router-dom'

function Home() {
  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full bg-slate-800 rounded-xl shadow-lg p-8 border border-slate-700 text-center">
        <h1 className="text-3xl font-bold text-blue-400 mb-2">Rajput Clinic</h1>
        <p className="text-slate-300 mb-6">Clinic Management System Foundation</p>
        <div className="inline-block bg-blue-500/10 text-blue-400 border border-blue-500/20 px-4 py-2 rounded-lg text-sm font-medium">
          Frontend Foundation Ready (Vite + React + Tailwind CSS)
        </div>
      </div>
    </div>
  )
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
    </Routes>
  )
}

export default App

