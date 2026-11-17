import { useState, useRef, useEffect } from 'react'
import { MessageCircleQuestion, Send, Loader2, Bot, User, Lightbulb } from 'lucide-react'
import { askQuestion } from '../api'

const SUGGESTED = [
  'What is No Claim Bonus and how does it work?',
  'Is windshield damage covered under motor insurance?',
  'What happens if my policy expires?',
  'What is the difference between comprehensive and third-party insurance?',
  'How does the claim settlement process work?',
  'What are the general exclusions in motor insurance?',
  'Can I choose my own garage for repairs?',
  'What documents do I need to file a claim?',
]

const FAQ_ANSWERS = {
  'What is No Claim Bonus and how does it work?': `The No Claim Bonus (NCB) is a discount on your Own Damage (OD) premium for each claim-free year. The discounts are: 20% after 1 year, 25% after 2 years, 35% after 3 years, 45% after 4 years, and 50% after 5+ years.

Key points:
- NCB applies only to OD premium, not third-party.
- Making a claim resets NCB to 0% at renewal.
- NCB belongs to the policyholder, not the vehicle — you can transfer it.
- NCB is portable across insurers.
- 90-day grace period to renew without losing NCB.
- NCB Protect add-on (Bajaj Allianz & ICICI Lombard) lets you claim without losing NCB.`,

  'Is windshield damage covered under motor insurance?': `Yes, windshield and glass damage is covered under the standard Own Damage section. Key points:

- Glass parts have 0% depreciation — you get full reimbursement.
- Covered perils include stone hits, accidental breakage, storm, hail, vandalism, and theft.
- You still pay the compulsory deductible (typically Rs 1,000 for private cars).
- A standalone cracked windshield is a valid own-damage claim.
- Rubber seals around the windshield attract 50% depreciation unless Zero Depreciation add-on is active.
- Bajaj Allianz Consumable Expenses add-on covers washer fluid, sealants, and adhesives used during glass repairs.`,

  'What happens if my policy expires?': `If your policy expires and you don't renew:

- You lose all insurance coverage immediately.
- Any claim after expiry will not be honoured.
- You lose accumulated NCB if you don't renew within 90 days.
- You may need a vehicle inspection before a new policy can be issued.
- Driving without valid insurance is punishable under the Motor Vehicles Act (Rs 2,000 fine and/or 3 months imprisonment).

There is a 90-day grace period for renewal with NCB retention, but there is NO coverage during the gap between expiry and renewal.`,

  'What is the difference between comprehensive and third-party insurance?': `Third-Party Only (TP): Minimum legally required. Covers liability to third parties only (bodily injury unlimited, property up to Rs 7.5 lakh). Does NOT cover your own vehicle. Premium fixed by IRDAI.

Comprehensive (Package): OD + TP + Personal Accident. Covers your vehicle (fire, theft, accident, natural calamities, riot, terrorism, transit), third parties, and owner-driver. Add-ons are only available with comprehensive policies.`,

  'How does the claim settlement process work?': `Steps: Intimation → FIR (if needed) → Surveyor Inspection → Document Submission → Claim Processing → Settlement.

IRDAI timeline: settle within 30 days of last document. Investigation: 30 days, decision within 45 days.

Two modes:
- Cashless: Network garage, insurer pays directly. Takes 3-7 days.
- Reimbursement: Any garage, you pay and get reimbursed. Takes 15-30 days.
- Total loss/theft: 30-90 days.`,

  'What are the general exclusions in motor insurance?': `All insurers share common exclusions:
1. Use outside India
2. Contractual liability
3. Misuse of vehicle (e.g., private car for commercial hire)
4. Unlicensed or unqualified driver
5. Nuclear and radioactive contamination
6. War and warlike operations
7. Consequential loss, depreciation, wear and tear
8. Drunk driving
9. Overloading beyond registered capacity

Section-specific: OD doesn't cover mechanical breakdown; TP doesn't cover employee liability; PA doesn't cover intentional self-injury.`,

  'Can I choose my own garage for repairs?': `Yes. Network garage = cashless (insurer pays directly). Non-network garage = reimbursement (you pay, insurer reimburses after survey). Some add-ons may require network garages.`,

  'What documents do I need to file a claim?': `Documents typically needed: previous policy copy, RC (Registration Certificate), driving licence, FIR (if applicable), and photos of damage. For NCB transfer when switching insurers, you need an NCB declaration from your previous insurer.`,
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
    setMessages((m) => [...m, { role: 'user', text: q }])
    setLoading(true)

    try {
      const data = await askQuestion(q)
      setMessages((m) => [...m, { role: 'bot', text: data.answer, sources: data.sources }])
    } catch {
      const localAnswer = FAQ_ANSWERS[q]
      if (localAnswer) {
        setMessages((m) => [...m, {
          role: 'bot',
          text: localAnswer,
          sources: ['Local FAQ knowledge base (RAG backend not connected)'],
        }])
      } else {
        setMessages((m) => [...m, {
          role: 'bot',
          text: `I can answer questions about motor insurance policies from Bajaj Allianz, ICICI Lombard, and SBI General. Try one of the suggested questions, or start the RAG backend for full retrieval-augmented answers.\n\nThe RAG model uses embeddings from policy documents to find relevant passages and generate accurate answers.`,
          sources: ['System message — RAG backend not connected'],
        }])
      }
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    ask()
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 flex flex-col" style={{ height: 'calc(100vh - 8rem)' }}>
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-purple-100 rounded-lg">
          <MessageCircleQuestion className="w-6 h-6 text-purple-700" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Ask InsureAI</h1>
          <p className="text-gray-500">Get answers about motor insurance policies, coverage, and claims</p>
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 overflow-y-auto bg-white rounded-xl border border-gray-200 p-4 mb-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center">
            <Bot className="w-16 h-16 text-gray-200 mb-4" />
            <h3 className="text-lg font-medium text-gray-400 mb-6">Ask me anything about motor insurance</h3>
            <div className="grid sm:grid-cols-2 gap-2 max-w-lg w-full">
              {SUGGESTED.slice(0, 6).map((q) => (
                <button
                  key={q}
                  onClick={() => ask(q)}
                  className="text-left text-sm p-3 rounded-lg bg-gray-50 hover:bg-purple-50 hover:text-purple-700 text-gray-600 transition-colors border border-gray-100"
                >
                  <Lightbulb className="w-3.5 h-3.5 inline mr-1.5 text-amber-400" />
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}>
                {m.role === 'bot' && (
                  <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 text-purple-700" />
                  </div>
                )}
                <div className={`max-w-[80%] rounded-xl p-4 ${
                  m.role === 'user'
                    ? 'bg-primary text-white'
                    : 'bg-gray-50 text-gray-800'
                }`}>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{m.text}</p>
                  {m.sources && (
                    <div className="mt-2 pt-2 border-t border-gray-200">
                      <p className="text-xs text-gray-400">
                        Sources: {m.sources.join(', ')}
                      </p>
                    </div>
                  )}
                </div>
                {m.role === 'user' && (
                  <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4 text-blue-700" />
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-purple-700" />
                </div>
                <div className="bg-gray-50 rounded-xl p-4 flex items-center gap-2 text-gray-400 text-sm">
                  <Loader2 className="w-4 h-4 animate-spin" /> Thinking...
                </div>
              </div>
            )}
            <div ref={chatEnd} />
          </div>
        )}
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about motor insurance..."
          disabled={loading}
          className="flex-1 px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="bg-purple-600 text-white px-5 py-3 rounded-xl hover:bg-purple-700 transition-colors disabled:opacity-50"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  )
}
