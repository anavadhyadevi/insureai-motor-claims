import { Link } from 'react-router-dom'
import {
  Shield, Camera, FileText, MessageCircleQuestion,
  AlertTriangle, ArrowRight, CheckCircle2
} from 'lucide-react'

const features = [
  {
    icon: Camera,
    title: 'AI Damage Assessment',
    desc: 'Upload accident photos and get instant damage analysis powered by our YOLO-based computer vision model.',
    to: '/damage-check',
    color: 'bg-blue-100 text-blue-700',
  },
  {
    icon: FileText,
    title: 'File a Claim',
    desc: 'Submit your claim details, upload photos, and get your claim processed with AI-assisted review.',
    to: '/file-claim',
    color: 'bg-green-100 text-green-700',
  },
  {
    icon: AlertTriangle,
    title: 'Fraud Detection',
    desc: 'Our ML ensemble model evaluates claims for potential fraud indicators, ensuring fair processing.',
    to: '/fraud-check',
    color: 'bg-amber-100 text-amber-700',
  },
  {
    icon: MessageCircleQuestion,
    title: 'Ask InsureAI',
    desc: 'Get instant answers about motor insurance policies, coverage, claims process, and more.',
    to: '/qa',
    color: 'bg-purple-100 text-purple-700',
  },
]

const stats = [
  { value: '3', label: 'AI Models' },
  { value: '< 10s', label: 'Damage Analysis' },
  { value: '3', label: 'Insurers Covered' },
  { value: '24/7', label: 'AI Assistance' },
]

export default function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-gradient-to-br from-blue-900 via-blue-800 to-blue-700 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-28">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 mb-6">
              <Shield className="w-10 h-10 text-amber-400" />
              <span className="text-amber-400 font-semibold text-lg">InsureAI</span>
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold leading-tight mb-6">
              Smart Motor Insurance Claims Processing
            </h1>
            <p className="text-lg md:text-xl text-blue-100 mb-8 leading-relaxed">
              AI-powered damage assessment, fraud detection, and instant policy answers.
              File claims faster with computer vision, ML models, and retrieval-augmented generation.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link
                to="/file-claim"
                className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-gray-900 font-semibold px-6 py-3 rounded-lg transition-colors no-underline"
              >
                File a Claim <ArrowRight className="w-5 h-5" />
              </Link>
              <Link
                to="/qa"
                className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-semibold px-6 py-3 rounded-lg transition-colors no-underline border border-white/20"
              >
                Ask a Question
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {stats.map(({ value, label }) => (
              <div key={label} className="text-center">
                <div className="text-3xl font-bold text-primary">{value}</div>
                <div className="text-sm text-gray-500 mt-1">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <h2 className="text-3xl font-bold text-gray-900 text-center mb-4">
          What InsureAI Can Do
        </h2>
        <p className="text-gray-600 text-center mb-12 max-w-2xl mx-auto">
          Our platform combines three specialized ML models to streamline every step of the motor insurance claims process.
        </p>
        <div className="grid md:grid-cols-2 gap-6">
          {features.map(({ icon: Icon, title, desc, to, color }) => (
            <Link
              key={to}
              to={to}
              className="group bg-white rounded-xl p-6 shadow-sm hover:shadow-md border border-gray-100 transition-all no-underline"
            >
              <div className={`inline-flex p-3 rounded-lg mb-4 ${color}`}>
                <Icon className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2 group-hover:text-primary transition-colors">
                {title}
              </h3>
              <p className="text-gray-600 leading-relaxed">{desc}</p>
              <div className="mt-4 flex items-center gap-1 text-primary font-medium text-sm">
                Get started <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="bg-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-12">How It Works</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              { step: '1', title: 'Upload & Describe', desc: 'Upload accident photos and fill in your claim details. Our AI analyses the damage in seconds.' },
              { step: '2', title: 'AI Processing', desc: 'Computer vision detects damage types and severity. The fraud model scores the claim for risk indicators.' },
              { step: '3', title: 'Get Results', desc: 'Receive a complete assessment with damage findings, severity scores, and claim recommendations.' },
            ].map(({ step, title, desc }) => (
              <div key={step} className="text-center">
                <div className="w-12 h-12 bg-primary text-white rounded-full flex items-center justify-center text-xl font-bold mx-auto mb-4">
                  {step}
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
                <p className="text-gray-600">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Insurers */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <h2 className="text-3xl font-bold text-gray-900 text-center mb-4">Policy Knowledge Base</h2>
        <p className="text-gray-600 text-center mb-10">
          Our RAG model is trained on policy documents from leading Indian insurers.
        </p>
        <div className="grid md:grid-cols-3 gap-6">
          {['Bajaj Allianz', 'ICICI Lombard', 'SBI General'].map((name) => (
            <div key={name} className="bg-white rounded-xl p-6 border border-gray-200 text-center">
              <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-3" />
              <h3 className="text-lg font-semibold text-gray-900">{name}</h3>
              <p className="text-sm text-gray-500 mt-1">Motor insurance policy documents indexed</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
