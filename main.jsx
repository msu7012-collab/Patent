import React from 'react'
import ReactDOM from 'react-dom/client'
import TeamScheduler from './TeamScheduler'

// 로컬 스토리지로 storage API 폴리필 (Vercel 환경용)
window.storage = {
  get: async (key) => {
    const val = localStorage.getItem(key)
    return val ? { value: val } : null
  },
  set: async (key, value) => {
    localStorage.setItem(key, value)
    return { value }
  },
  delete: async (key) => {
    localStorage.removeItem(key)
    return { deleted: true }
  },
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <TeamScheduler />
  </React.StrictMode>
)
