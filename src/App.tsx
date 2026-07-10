import { Routes, Route, Navigate } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import Templates from './pages/Templates'
import DownloadPdfs from './pages/DownloadPdfs'

const APP_KEY = '__APP_KEY__' as any

function App() {
  return (
    <div className="app-key-provider">
      <Routes>
        <Route path="/" element={<Navigate to="/order-ledger" replace />} />
        <Route path="/order-ledger" element={<Dashboard />} />
        <Route path="/order-ledger/templates" element={<Templates />} />
        <Route path="/order-ledger/download-pdfs" element={<DownloadPdfs />} />
        <Route path="*" element={<Navigate to="/order-ledger" replace />} />
      </Routes>
    </div>
  )
}

export default App
