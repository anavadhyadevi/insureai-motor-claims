import { Link } from 'react-router-dom'
import {
  Camera, FileText, MessageCircleQuestion,
  AlertTriangle, ArrowRight, Shield, ChevronRight
} from 'lucide-react'

const actions = [
  {
    icon: FileText,
    title: 'File a Claim',
    desc: 'Submit accident details & photos',
    to: '/file-claim',
    bg: 'bg-blue-50',
    color: 'text-blue-600',
  },
  {
    icon: Camera,
    title: 'Damage Check',
    desc: 'AI-powered damage assessment',
    to: '/damage-check',
    bg: 'bg-emerald-50',
    color: 'text-emerald-600',
  },
  {
    icon: AlertTriangle,
    title: 'Fraud Check',
    desc: 'Evaluate claim risk factors',
    to: '/fraud-check',
    bg: 'bg-amber-50',
    color: 'text-amber-600',
  },
  {
    icon: MessageCircleQuestion,
    title: 'Ask InsureAI',
    desc: 'Policy questions answered instantly',
    to: '/qa',
    bg: 'bg-purple-50',
    color: 'text-purple-600',
  },
]

const insurers = ['Bajaj Allianz', 'ICICI Lombard', 'SBI General']

export default function Home() {
  return (
    <div className="px-5 py-4">
      {/* Greeting */}
      <div className="mb-5">
        <h1 className="text-xl font-bold text-gray-900">Hello there 👋</h1>
        <p className="text-sm text-gray-500 mt-0.5">What would you like to do today?</p>
      </div>

      {/* Quick Actions Grid */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        {actions.map(({ icon: Icon, title, desc, to, bg, color }) => (
          <Link
            key={to}
            to={to}
            className="bg-white rounded-2xl p-4 no-underline border border-gray-100 active:scale-[0.98] transition-transform"
          >
            <div className={`${bg} ${color} w-10 h-10 rounded-xl flex items-center justify-center mb-3`}>
              <Icon className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-gray-900">{title}</div>
            <div className="text-xs text-gray-400 mt-0.5 leading-snug">{desc}</div>
          </Link>
        ))}
      </div>

      {/* How it works */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-5">
        <h2 className="text-sm font-bold text-gray-900 mb-3">How It Works</h2>
        <div className="space-y-3">
          {[
            { n: '1', text: 'Upload accident photos & describe what happened' },
            { n: '2', text: 'AI analyses damage severity and checks for fraud' },
            { n: '3', text: 'Get instant assessment and claim recommendation' },
          ].map(({ n, text }) => (
            <div key={n} className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                {n}
              </div>
              <p className="text-sm text-gray-600 leading-snug">{text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Insurers */}
      <div className="mb-4">
        <h2 className="text-sm font-bold text-gray-900 mb-2.5">Supported Insurers</h2>
        <div className="space-y-2">
          {insurers.map(name => (
            <Link
              key={name}
              to="/policies"
              className="flex items-center justify-between bg-white rounded-xl px-4 py-3 border border-gray-100 no-underline active:bg-gray-50"
            >
              <div className="flex items-center gap-3">
                <Shield className="w-4 h-4 text-primary-light" />
                <span className="text-sm font-medium text-gray-800">{name}</span>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </Link>
          ))}
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        {[
          { v: '3', l: 'AI Models' },
          { v: '<10s', l: 'Analysis' },
          { v: '24/7', l: 'Available' },
        ].map(({ v, l }) => (
          <div key={l} className="bg-white rounded-xl py-3 text-center border border-gray-100">
            <div className="text-lg font-bold text-primary">{v}</div>
            <div className="text-[10px] text-gray-400 font-medium">{l}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
