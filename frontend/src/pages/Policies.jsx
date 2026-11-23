import { useState } from 'react'
import { Shield, Check, ChevronDown, ChevronUp, IndianRupee } from 'lucide-react'

const policies = [
  {
    id: 'tp',
    name: 'Third-Party Only',
    provider: 'All Insurers',
    premium: '2,500',
    description: 'Minimum legally required cover for third-party liability.',
    badge: 'Mandatory',
    badgeColor: 'bg-red-100 text-red-700',
    features: [
      'Third-party bodily injury (unlimited)',
      'Property damage (up to Rs 7.5L)',
      'Owner-driver PA cover (Rs 15L)',
    ],
    notCovered: [
      'Own vehicle damage',
      'Theft or fire damage',
      'No add-ons available',
    ],
  },
  {
    id: 'comprehensive',
    name: 'Comprehensive',
    provider: 'Bajaj Allianz / ICICI / SBI',
    premium: '8,000',
    description: 'Full protection — accidents, theft, fire, natural calamities.',
    badge: 'Recommended',
    badgeColor: 'bg-green-100 text-green-700',
    highlight: true,
    features: [
      'Everything in Third-Party',
      'Own damage cover (IDV-based)',
      'Fire and theft protection',
      'Natural calamity cover',
      'Zero depreciation on glass',
    ],
    notCovered: [
      'Engine protection (add-on)',
      'Consumables (add-on)',
      'Tyre damage (add-on)',
    ],
  },
  {
    id: 'comprehensive-plus',
    name: 'Comprehensive+',
    provider: 'Bajaj Allianz / ICICI',
    premium: '12,500',
    description: 'Maximum protection with bumper-to-bumper add-ons.',
    badge: 'Premium',
    badgeColor: 'bg-purple-100 text-purple-700',
    features: [
      'Everything in Comprehensive',
      'Zero Depreciation cover',
      'Engine & Gearbox Protection',
      'NCB Protect',
      'Roadside Assistance',
    ],
    notCovered: [
      'Wear and tear',
      'Mechanical breakdown',
      'Use outside India',
    ],
  },
]

const ncbTable = [
  { years: '1 year', discount: '20%' },
  { years: '2 years', discount: '25%' },
  { years: '3 years', discount: '35%' },
  { years: '4 years', discount: '45%' },
  { years: '5+ years', discount: '50%' },
]

export default function Policies() {
  const [expanded, setExpanded] = useState('comprehensive')

  return (
    <div className="px-5 py-4">
      <div className="text-center mb-5">
        <Shield className="w-7 h-7 text-primary mx-auto mb-2" />
        <h1 className="text-lg font-bold text-gray-900">Choose Your Policy</h1>
        <p className="text-xs text-gray-500 mt-1">Compare motor insurance plans</p>
      </div>

      <div className="space-y-3 mb-6">
        {policies.map(policy => (
          <div
            key={policy.id}
            className={`bg-white rounded-2xl overflow-hidden border-2 ${
              policy.highlight ? 'border-primary' : 'border-gray-100'
            }`}
          >
            {policy.highlight && (
              <div className="bg-primary text-white text-center py-1 text-[10px] font-semibold">Most Popular</div>
            )}
            <div className="p-4">
              <div className="flex items-start justify-between mb-1">
                <h3 className="text-sm font-bold text-gray-900">{policy.name}</h3>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${policy.badgeColor}`}>{policy.badge}</span>
              </div>
              <p className="text-[10px] text-gray-400 mb-2">{policy.provider}</p>
              <div className="flex items-baseline gap-0.5 mb-2">
                <IndianRupee className="w-3.5 h-3.5 text-gray-900" />
                <span className="text-xl font-bold text-gray-900">{policy.premium}</span>
                <span className="text-xs text-gray-500">/yr</span>
              </div>
              <p className="text-xs text-gray-600 mb-3">{policy.description}</p>

              <button
                onClick={() => setExpanded(expanded === policy.id ? '' : policy.id)}
                className="flex items-center gap-1 text-xs font-medium text-primary mb-2"
              >
                {expanded === policy.id ? 'Hide' : 'View'} details
                {expanded === policy.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {expanded === policy.id && (
                <div className="space-y-3 mb-3">
                  <div>
                    <h4 className="text-[10px] font-semibold text-green-700 mb-1.5">Covered</h4>
                    {policy.features.map(f => (
                      <div key={f} className="flex items-start gap-1.5 text-xs text-gray-700 mb-1">
                        <Check className="w-3.5 h-3.5 text-green-500 mt-0.5 shrink-0" />{f}
                      </div>
                    ))}
                  </div>
                  <div>
                    <h4 className="text-[10px] font-semibold text-red-700 mb-1.5">Not Covered</h4>
                    {policy.notCovered.map(f => (
                      <div key={f} className="flex items-start gap-1.5 text-xs text-gray-500 mb-1">
                        <span className="text-red-400 mt-0.5 shrink-0">&#x2717;</span>{f}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button className={`w-full py-2 rounded-xl text-xs font-semibold ${
                policy.highlight
                  ? 'bg-primary text-white'
                  : 'border border-primary text-primary'
              }`}>
                Select Plan
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4">
        <h2 className="text-sm font-bold text-gray-900 mb-1">NCB Discounts</h2>
        <p className="text-[10px] text-gray-500 mb-3">OD premium discount for each claim-free year</p>
        <div className="space-y-2">
          {ncbTable.map(({ years, discount }) => (
            <div key={years} className="flex items-center justify-between text-xs">
              <span className="text-gray-600">{years}</span>
              <span className="font-bold text-green-700">{discount}</span>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-gray-400 mt-3">NCB resets if a claim is made. 90-day grace period to renew.</p>
      </div>
    </div>
  )
}
