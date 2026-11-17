import { Shield } from 'lucide-react'

export default function Footer() {
  return (
    <footer className="bg-gray-900 text-gray-400 py-10 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2 text-white font-semibold text-lg">
            <Shield className="w-5 h-5 text-primary-light" />
            InsureAI
          </div>
          <p className="text-sm text-center">
            AI-powered motor insurance claims processing. Built with computer vision, fraud detection, and RAG.
          </p>
          <p className="text-sm">&copy; {new Date().getFullYear()} InsureAI</p>
        </div>
      </div>
    </footer>
  )
}
