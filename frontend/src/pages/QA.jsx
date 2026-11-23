import { useState, useRef, useEffect } from 'react'
import { Send, Loader2, Bot, User, Lightbulb } from 'lucide-react'
import { askQuestion } from '../api'

const SUGGESTED = [
  'What is No Claim Bonus?',
  'Is windshield damage covered?',
  'What if my policy expires?',
  'Comprehensive vs third-party?',
  'How does claim settlement work?',
  'What are general exclusions?',
]

const FAQ_ANSWERS = {
  'What is No Claim Bonus?': `The No Claim Bonus (NCB) is a discount on your Own Damage (OD) premium for each claim-free year. The discounts are: 20% after 1 year, 25% after 2 years, 35% after 3 years, 45% after 4 years, and 50% after 5+ years.\n\nNCB applies only to OD premium. Making a claim resets it to 0%. NCB belongs to the policyholder, not the vehicle. 90-day grace period to renew without losing NCB.`,
  'Is windshield damage covered?': `Yes, windshield and glass damage is covered under Own Damage section. Glass parts have 0% depreciation — you get full reimbursement. You still pay the compulsory deductible (typically Rs 1,000 for private cars).`,
  'What if my policy expires?': `You lose all coverage immediately. Any claim after expiry will not be honoured. You lose accumulated NCB if you don't renew within 90 days. Driving without valid insurance is punishable under Motor Vehicles Act.`,
  'Comprehensive vs third-party?': `Third-Party Only: Minimum legally required. Covers liability to third parties only. Does NOT cover your own vehicle.\n\nComprehensive: OD + TP + Personal Accident. Covers your vehicle (fire, theft, accident, natural calamities), third parties, and owner-driver. Add-ons only available with comprehensive.`,
  'How does claim settlement work?': `Steps: Intimation → FIR (if needed) → Surveyor Inspection → Document Submission → Processing → Settlement.\n\nCashless: Network garage, insurer pays directly. 3-7 days.\nReimbursement: Any garage, you pay and get reimbursed. 15-30 days.`,
  'What are general exclusions?': `Common exclusions: Use outside India, contractual liability, misuse of vehicle, unlicensed driver, nuclear contamination, war, depreciation/wear and tear, drunk driving, overloading.`,
}

export default function QA() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const chatEnd = useRef()

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const ask = async (question) => {
    const q = question || input.trim()
    if (!q) return
    setInput('')
    setMessages(m => [...m, { role: 'user', text: q }])
    setLoading(true)

    try {
      const data = await askQuestion(q)
      setMessages(m => [...m, { role: 'bot', text: data.answer, sources: data.sources }])
    } catch {
      const localAnswer = FAQ_ANSWERS[q]
      if (localAnswer) {
        setMessages(m => [...m, { role: 'bot', text: localAnswer, sources: ['Local FAQ'] }])
      } else {
        setMessages(m => [...m, {
          role: 'bot',
          text: 'I can answer questions about motor insurance from Bajaj Allianz, ICICI Lombard, and SBI General. Try one of the suggested questions, or start the RAG backend for full answers.',
          sources: ['System — RAG backend not connected'],
        }])
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full px-2">
            <Bot className="w-12 h-12 text-gray-200 mb-3" />
            <p className="text-sm font-medium text-gray-400 mb-5 text-center">Ask me about motor insurance</p>
            <div className="grid grid-cols-2 gap-2 w-full">
              {SUGGESTED.map(q => (
                <button
                  key={q}
                  onClick={() => ask(q)}
                  className="text-left text-xs p-3 rounded-xl bg-white border border-gray-100 text-gray-600 active:bg-purple-50"
                >
                  <Lightbulb className="w-3 h-3 inline mr-1 text-amber-400" />{q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-2 ${m.role === 'user' ? 'justify-end' : ''}`}>
                {m.role === 'bot' && (
                  <div className="w-7 h-7 rounded-full bg-purple-100 flex items-center justify-center shrink-0">
                    <Bot className="w-3.5 h-3.5 text-purple-700" />
                  </div>
                )}
                <div className={`max-w-[80%] rounded-2xl px-3 py-2.5 ${
                  m.role === 'user' ? 'bg-primary text-white' : 'bg-white text-gray-800 border border-gray-100'
                }`}>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed">{m.text}</p>
                  {m.sources && (
                    <p className="text-[10px] text-gray-400 mt-1.5 pt-1.5 border-t border-gray-100">
                      {m.sources.join(', ')}
                    </p>
                  )}
                </div>
                {m.role === 'user' && (
                  <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5 text-blue-700" />
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex gap-2">
                <div className="w-7 h-7 rounded-full bg-purple-100 flex items-center justify-center shrink-0">
                  <Bot className="w-3.5 h-3.5 text-purple-700" />
                </div>
                <div className="bg-white rounded-2xl px-3 py-2.5 flex items-center gap-2 text-gray-400 text-xs border border-gray-100">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Thinking...
                </div>
              </div>
            )}
            <div ref={chatEnd} />
          </div>
        )}
      </div>

      <div className="px-4 pb-2 pt-1.5 bg-gray-50 border-t border-gray-100">
        <form onSubmit={(e) => { e.preventDefault(); ask() }} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="Ask about motor insurance..."
            disabled={loading}
            className="flex-1 px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-purple-400 bg-white"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="bg-purple-600 text-white px-3.5 py-2.5 rounded-xl disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
