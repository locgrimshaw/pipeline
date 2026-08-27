import { lazy, Suspense } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import AdminHealth from './pages/AdminHealth'
import AdminMerge from './pages/AdminMerge'
import Buyer from './pages/Buyer'
import Dashboard from './pages/Dashboard'
import Framework from './pages/Framework'
import Login from './pages/Login'
import Notice from './pages/Notice'
import OurFrameworks from './pages/OurFrameworks'
import Pipeline from './pages/Pipeline'
import PursuitDetail from './pages/PursuitDetail'
import Pursuits from './pages/Pursuits'
import Search from './pages/Search'
import Supplier from './pages/Supplier'

// MapLibre is by far the heaviest dependency; load it only on /map.
const MapView = lazy(() => import('./pages/MapView'))

export default function App() {
  const { session, loading, atLeast } = useAuth()

  if (loading) return <p className="muted" style={{ padding: '2rem' }}>Loading…</p>
  if (!session) return <Login />

  return (
    <div className="layout">
      <nav className="side">
        <NavLink to="/" className="brand">Pipeline Tracker</NavLink>
        <NavLink to="/" end className={({ isActive }) => `item${isActive ? ' active' : ''}`}>Dashboard</NavLink>
        <NavLink to="/search" className={({ isActive }) => `item${isActive ? ' active' : ''}`}>Search</NavLink>
        <NavLink to="/pipeline" className={({ isActive }) => `item${isActive ? ' active' : ''}`}>Forward pipeline</NavLink>
        <NavLink to="/map" className={({ isActive }) => `item${isActive ? ' active' : ''}`}>Map</NavLink>
        <div className="group">Practice</div>
        <NavLink to="/frameworks/ours" className={({ isActive }) => `item${isActive ? ' active' : ''}`}>Our frameworks</NavLink>
        <NavLink to="/pursuits" className={({ isActive }) => `item${isActive ? ' active' : ''}`}>Pursuits</NavLink>
        {atLeast('admin') && (
          <>
            <div className="group">Admin</div>
            <NavLink to="/admin/merge" className={({ isActive }) => `item${isActive ? ' active' : ''}`}>Entity merge</NavLink>
            <NavLink to="/admin/health" className={({ isActive }) => `item${isActive ? ' active' : ''}`}>Ingest health</NavLink>
          </>
        )}
      </nav>
      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/search" element={<Search />} />
          <Route path="/notice/:ocid" element={<Notice />} />
          <Route path="/buyer/:id" element={<Buyer />} />
          <Route path="/supplier/:id" element={<Supplier />} />
          <Route path="/framework/:id" element={<Framework />} />
          <Route path="/frameworks/ours" element={<OurFrameworks />} />
          <Route path="/pipeline" element={<Pipeline />} />
          <Route path="/pursuits" element={<Pursuits />} />
          <Route path="/pursuits/:id" element={<PursuitDetail />} />
          <Route path="/map" element={
            <Suspense fallback={<p className="muted">Loading map…</p>}><MapView /></Suspense>
          } />
          <Route path="/admin/merge" element={<AdminMerge />} />
          <Route path="/admin/health" element={<AdminHealth />} />
        </Routes>
      </main>
    </div>
  )
}
