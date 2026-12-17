import { lazy, Suspense } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import NotFound from './pages/NotFound'

// Halaman alat memuat pdf.js; dipisah supaya beranda cepat terbuka
const ToolPage = lazy(() => import('./pages/ToolPage'))
const About = lazy(() => import('./pages/About'))
const ScanPage = lazy(() => import('./pages/ScanPage'))

function Loading() {
  return (
    <div className="flex justify-center py-32" role="status" aria-label="Loading">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="tentang" element={<About />} />
            <Route path="scan-doc" element={<ScanPage />} />
            <Route path=":toolId" element={<ToolPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </HashRouter>
  )
}
