import { BrowserRouter, Routes, Route, NavLink, useLocation } from 'react-router-dom'
import { Home as HomeIcon, Camera, FileText, MessageCircleQuestion, AlertTriangle } from 'lucide-react'
import Home from './pages/Home'
import FileClaim from './pages/FileClaim'
import Policies from './pages/Policies'
import DamageCheck from './pages/DamageCheck'
import QA from './pages/QA'
import FraudCheck from './pages/FraudCheck'

const tabs = [
  { to: '/', icon: HomeIcon, label: 'Home' },
  { to: '/file-claim', icon: FileText, label: 'Claim' },
  { to: '/damage-check', icon: Camera, label: 'Damage' },
  { to: '/fraud-check', icon: AlertTriangle, label: 'Fraud' },
  { to: '/qa', icon: MessageCircleQuestion, label: 'Ask AI' },
]

function BottomNav() {
  const { pathname } = useLocation()
  return (
    <nav className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-200 flex justify-around items-center h-16 z-50 safe-bottom">
      {tabs.map(({ to, icon: Icon, label }) => {
        const active = pathname === to
        return (
          <NavLink
            key={to}
            to={to}
            className="flex flex-col items-center gap-0.5 no-underline pt-1.5 flex-1"
          >
            <Icon className={`w-5 h-5 ${active ? 'text-primary' : 'text-gray-400'}`} strokeWidth={active ? 2.5 : 1.8} />
            <span className={`text-[10px] font-medium ${active ? 'text-primary' : 'text-gray-400'}`}>{label}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}

function StatusBar() {
  return (
    <div className="bg-white px-5 pt-3 pb-2 flex items-center justify-between sticky top-0 z-40 border-b border-gray-100">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-primary" />
        <span className="font-bold text-sm text-gray-900 tracking-tight">InsureAI</span>
      </div>
      <span className="text-xs text-gray-400">Motor Claims</span>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="h-full flex flex-col bg-gray-50 relative">
        <StatusBar />
        <main className="flex-1 overflow-y-auto pb-18">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/file-claim" element={<FileClaim />} />
            <Route path="/policies" element={<Policies />} />
            <Route path="/damage-check" element={<DamageCheck />} />
            <Route path="/qa" element={<QA />} />
            <Route path="/fraud-check" element={<FraudCheck />} />
          </Routes>
        </main>
        <BottomNav />
      </div>
    </BrowserRouter>
  )
}
