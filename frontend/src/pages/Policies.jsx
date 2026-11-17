import { useState } from 'react'
import { Shield, Check, ChevronDown, ChevronUp, IndianRupee } from 'lucide-react'

const policies = [
  {
    id: 'tp',
    name: 'Third-Party Only',
    provider: 'All Insurers',
    premium: '2,500',
    period: '/year',
    description: 'Minimum legally required cover. Covers liability to third parties for injury or property damage.',
    badge: 'Mandatory',
    badgeColor: 'bg-red-100 text-red-700',
    features: [
      'Third-party bodily injury cover (unlimited)',
      'Third-party property damage (up to Rs 7.5 lakh)',
      'Owner-driver personal accident cover (Rs 15 lakh)',
      'Mandatory under Motor Vehicles Act',
    ],
    notCovered: [
      'Own vehicle damage',
      'Theft or fire damage',
      'Natural calamity damage',
      'No add-ons available',
    ],
  },
  {
    id: 'comprehensive',
    name: 'Comprehensive Package',
    provider: 'Bajaj Allianz / ICICI Lombard / SBI General',
    premium: '8,000',
    period: '/year',
    description: 'Full protection for your vehicle plus third-party liability. Covers accidents, theft, fire, natural calamities, and more.',
    badge: 'Recommended',
    badgeColor: 'bg-green-100 text-green-700',
    highlight: true,
    features: [
      'Everything in Third-Party Only',
      'Own damage cover (IDV-based)',
      'Fire and theft protection',
      'Natural calamity cover (flood, earthquake, storm)',
      'Riot, strike, and terrorism cover',
      'Transit damage cover',
      'Personal accident cover for owner-driver',
      'Zero depreciation on glass parts',
    ],
    notCovered: [
      'Engine protection (add-on available)',
      'Consumables (add-on available)',
      'Tyre damage (add-on available)',
      'Depreciation on non-glass parts (without ZD add-on)',
    ],
  },
  {
    id: 'comprehensive-plus',
    name: 'Comprehensive + Add-ons',
    provider: 'Bajaj Allianz / ICICI Lombard',
    premium: '12,500',
    period: '/year',
    description: 'Maximum protection with popular add-ons for bumper-to-bumper coverage and NCB protection.',
    badge: 'Premium',
    badgeColor: 'bg-purple-100 text-purple-700',
    features: [
      'Everything in Comprehensive Package',
      'Zero Depreciation cover',
      'Engine & Gearbox Protection',
      'NCB Protect (retain NCB after a claim)',
      'Consumable Expenses cover',
      'Roadside Assistance',
      'Return to Invoice cover',
      'Key Replacement cover',
    ],
    notCovered: [
      'Wear and tear',
      'Mechanical/electrical breakdown',
      'Consequential loss',
      'Use outside India',
    ],
  },
]

const ncbTable = [
  { years: 'After 1 year', discount: '20%' },
  { years: 'After 2 years', discount: '25%' },
  { years: 'After 3 years', discount: '35%' },
  { years: 'After 4 years', discount: '45%' },
  { years: 'After 5+ years', discount: '50%' },
]

export default function Policies() {
  const [expanded, setExpanded] = useState('comprehensive')

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <div className="text-center mb-10">
        <div className="flex items-center justify-center gap-2 mb-4">
          <Shield className="w-8 h-8 text-primary" />
          <h1 className="text-3xl font-bold text-gray-900">Choose Your Policy</h1>
        </div>
        <p className="text-gray-600 max-w-2xl mx-auto">
          Compare motor insurance policies from Bajaj Allianz, ICICI Lombard, and SBI General.
          All information sourced from actual policy documents.
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-16">
        {policies.map((policy) => (
          <div
            key={policy.id}
            className={`bg-white rounded-xl border-2 overflow-hidden transition-all ${
              policy.highlight ? 'border-primary shadow-lg scale-[1.02]' : 'border-gray-200 shadow-sm'
            }`}
          >
            {policy.highlight && (
              <div className="bg-primary text-white text-center py-1.5 text-sm font-medium">
                Most Popular
              </div>
            )}
            <div className="p-6">
              <div className="flex items-start justify-between mb-3">
                <h3 className="text-xl font-bold text-gray-900">{policy.name}</h3>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full ${policy.badgeColor}`}>
                  {policy.badge}
                </span>
              </div>
              <p className="text-sm text-gray-500 mb-4">{policy.provider}</p>
              <div className="flex items-baseline gap-1 mb-4">
                <IndianRupee className="w-5 h-5 text-gray-900" />
                <span className="text-3xl font-bold text-gray-900">{policy.premium}</span>
                <span className="text-gray-500">{policy.period}</span>
              </div>
              <p className="text-sm text-gray-600 mb-6">{policy.description}</p>

              <button
                onClick={() => setExpanded(expanded === policy.id ? '' : policy.id)}
                className="w-full flex items-center justify-between text-sm font-medium text-primary py-2"
              >
                View details
                {expanded === policy.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {expanded === policy.id && (
                <div className="mt-4 space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold text-green-700 mb-2">Covered</h4>
                    <ul className="space-y-1.5">
                      {policy.features.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-sm text-gray-700">
                          <Check className="w-4 h-4 text-green-500 mt-0.5 shrink-0" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-red-700 mb-2">Not Covered</h4>
                    <ul className="space-y-1.5">
                      {policy.notCovered.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-sm text-gray-500">
                          <span className="text-red-400 mt-0.5 shrink-0">&#x2717;</span>
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <button className={`w-full mt-6 py-2.5 rounded-lg font-semibold text-sm transition-colors ${
                policy.highlight
                  ? 'bg-primary text-white hover:bg-primary-dark'
                  : 'border border-primary text-primary hover:bg-blue-50'
              }`}>
                Select Plan
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* NCB Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 max-w-2xl mx-auto">
        <h2 className="text-xl font-bold text-gray-900 mb-2">No Claim Bonus (NCB) Discounts</h2>
        <p className="text-sm text-gray-500 mb-4">
          Discount on OD premium for each claim-free year. NCB is portable across insurers.
        </p>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b">
              <th className="pb-2">Claim-Free Period</th>
              <th className="pb-2 text-right">NCB Discount</th>
            </tr>
          </thead>
          <tbody>
            {ncbTable.map(({ years, discount }) => (
              <tr key={years} className="border-b last:border-0">
                <td className="py-2.5 text-gray-700">{years}</td>
                <td className="py-2.5 text-right font-semibold text-green-700">{discount}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-gray-400 mt-3">
          NCB resets to 0% if a claim is made during the policy year (unless NCB Protect add-on is active).
          90-day grace period to renew without losing NCB.
        </p>
      </div>
    </div>
  )
}
