import { useState } from 'react'
import { AlertTriangle, Loader2, ShieldCheck, ShieldAlert, Info } from 'lucide-react'
import { checkFraud } from '../api'

const MAKES = ['Honda', 'Toyota', 'Ford', 'Mazda', 'Chevrolet', 'Pontiac', 'Accura', 'Dodge', 'Mercury', 'Jaguar', 'Nisson', 'Porche', 'Saturn', 'VW', 'Saab', 'BMW', 'Mercedes', 'Ferrari', 'Lexus']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const fields = {
  Month: { type: 'select', options: MONTHS, label: 'Accident Month' },
  WeekOfMonth: { type: 'number', min: 1, max: 5, label: 'Week of Month' },
  DayOfWeek: { type: 'select', options: DAYS, label: 'Accident Day' },
  Make: { type: 'select', options: MAKES, label: 'Vehicle Make' },
  AccidentArea: { type: 'select', options: ['Urban', 'Rural'], label: 'Accident Area' },
  MonthClaimed: { type: 'select', options: MONTHS, label: 'Claim Month' },
  WeekOfMonthClaimed: { type: 'number', min: 1, max: 5, label: 'Claim Week of Month' },
  DayOfWeekClaimed: { type: 'select', options: DAYS, label: 'Claim Day' },
  Sex: { type: 'select', options: ['Male', 'Female'], label: 'Gender' },
  MaritalStatus: { type: 'select', options: ['Single', 'Married', 'Divorced', 'Widow'], label: 'Marital Status' },
  Age: { type: 'number', min: 16, max: 100, label: 'Age' },
  Fault: { type: 'select', options: ['Policy Holder', 'Third Party'], label: 'Fault' },
  VehicleCategory: { type: 'select', options: ['Sport', 'Utility', 'Sedan'], label: 'Vehicle Category' },
  VehiclePrice: { type: 'select', options: ['less than 20000', '20000 to 29000', '30000 to 39000', '40000 to 59000', '60000 to 69000', 'more than 69000'], label: 'Vehicle Price Range' },
  Deductible: { type: 'number', min: 0, max: 1000, label: 'Deductible' },
  DriverRating: { type: 'number', min: 1, max: 4, label: 'Driver Rating (1-4)' },
  PastNumberOfClaims: { type: 'select', options: ['none', '1', '2 to 4', 'more than 4'], label: 'Past Claims' },
  AgeOfVehicle: { type: 'select', options: ['new', '2 years', '3 years', '4 years', '5 years', '6 years', '7 years', 'more than 7'], label: 'Vehicle Age' },
  AgeOfPolicyHolder: { type: 'select', options: ['16 to 17', '18 to 20', '21 to 25', '26 to 30', '31 to 35', '36 to 40', '41 to 50', '51 to 65', 'over 65'], label: 'Policyholder Age Range' },
  PoliceReportFiled: { type: 'select', options: ['Yes', 'No'], label: 'Police Report Filed' },
  WitnessPresent: { type: 'select', options: ['Yes', 'No'], label: 'Witness Present' },
  AgentType: { type: 'select', options: ['Internal', 'External'], label: 'Agent Type' },
  NumberOfSuppliments: { type: 'select', options: ['none', '1 to 2', '3 to 5', 'more than 5'], label: 'Supplements' },
  AddressChange_Claim: { type: 'select', options: ['no change', 'under 6 months', '1 year', '2 to 3 years', '4 to 8 years'], label: 'Address Change Since Claim' },
  NumberOfCars: { type: 'select', options: ['1 vehicle', '2 vehicles', '3 to 4', '5 to 8', 'more than 8'], label: 'Number of Cars' },
  BasePolicy: { type: 'select', options: ['Liability', 'Collision', 'All Perils'], label: 'Base Policy' },
  Days_Policy_Accident: { type: 'select', options: ['none', '1 to 7', '8 to 15', '15 to 30', 'more than 30'], label: 'Days: Policy to Accident' },
  Days_Policy_Claim: { type: 'select', options: ['none', '8 to 15', '15 to 30', 'more than 30'], label: 'Days: Policy to Claim' },
  Year: { type: 'select', options: ['1994', '1995', '1996'], label: 'Policy Year' },
}

const initial = Object.fromEntries(Object.keys(fields).map((k) => [k, '']))

const DEMO_CLAIM = {
  Month: 'Dec', WeekOfMonth: '5', DayOfWeek: 'Wednesday', Make: 'Honda',
  AccidentArea: 'Urban', MonthClaimed: 'Jan', WeekOfMonthClaimed: '1',
  DayOfWeekClaimed: 'Tuesday', Sex: 'Female', MaritalStatus: 'Single',
  Age: '21', Fault: 'Policy Holder', VehicleCategory: 'Sport',
  VehiclePrice: 'more than 69000', Deductible: '300', DriverRating: '1',
  PastNumberOfClaims: 'none', AgeOfVehicle: '3 years',
  AgeOfPolicyHolder: '26 to 30', PoliceReportFiled: 'No',
  WitnessPresent: 'No', AgentType: 'External', NumberOfSuppliments: 'none',
  AddressChange_Claim: '1 year', NumberOfCars: '3 to 4',
  BasePolicy: 'Liability', Days_Policy_Accident: 'more than 30',
  Days_Policy_Claim: 'more than 30', Year: '1994',
}

export default function FraudCheck() {
  const [form, setForm] = useState(initial)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const data = await checkFraud(form)
      setResult(data)
    } catch {
      const riskFactors = []
      if (form.PoliceReportFiled === 'No' && form.WitnessPresent === 'No') riskFactors.push('No police report and no witness')
      if (form.Fault === 'Policy Holder') riskFactors.push('Policyholder at fault')
      if (form.AgentType === 'External') riskFactors.push('External agent')
      if (form.PastNumberOfClaims === 'more than 4') riskFactors.push('High number of past claims')
      if (parseInt(form.Age) < 25) riskFactors.push('Young driver (under 25)')
      const score = Math.min(0.15 + riskFactors.length * 0.12, 0.95)
      setResult({
        score: parseFloat(score.toFixed(2)),
        flagged: score >= 0.5,
        risk_factors: riskFactors.length > 0 ? riskFactors : ['No significant risk factors identified'],
        note: 'Demo result — connect the fraud scoring backend for real model predictions.',
      })
    } finally {
      setLoading(false)
    }
  }

  const loadDemo = () => setForm(DEMO_CLAIM)

  const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-sm'
  const labelCls = 'block text-xs font-medium text-gray-600 mb-1'

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-amber-100 rounded-lg">
          <AlertTriangle className="w-6 h-6 text-amber-700" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Fraud Risk Assessment</h1>
          <p className="text-gray-500">Enter claim details to evaluate fraud risk using our ML ensemble model</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Claim Details</h3>
            <button type="button" onClick={loadDemo} className="text-sm text-primary hover:underline">
              Load demo data
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {Object.entries(fields).map(([key, cfg]) => (
              <div key={key}>
                <label className={labelCls}>{cfg.label}</label>
                {cfg.type === 'select' ? (
                  <select value={form[key]} onChange={set(key)} className={inputCls}>
                    <option value="">—</option>
                    {cfg.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input
                    type="number"
                    min={cfg.min}
                    max={cfg.max}
                    value={form[key]}
                    onChange={set(key)}
                    className={inputCls}
                  />
                )}
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full bg-amber-500 text-white py-2.5 rounded-lg font-semibold hover:bg-amber-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Analysing...</> : 'Run Fraud Check'}
          </button>
        </form>

        {/* Result panel */}
        <div>
          {result ? (
            <div className="bg-white rounded-xl border border-gray-200 p-6 sticky top-24">
              <div className="text-center mb-4">
                {result.flagged ? (
                  <ShieldAlert className="w-16 h-16 text-red-500 mx-auto mb-2" />
                ) : (
                  <ShieldCheck className="w-16 h-16 text-green-500 mx-auto mb-2" />
                )}
                <h3 className="text-xl font-bold text-gray-900">
                  {result.flagged ? 'High Risk' : 'Low Risk'}
                </h3>
              </div>

              <div className="mb-4">
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-600">Suspicion Score</span>
                  <span className="font-bold">{(result.score * 100).toFixed(0)}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className={`h-3 rounded-full transition-all ${
                      result.score < 0.3 ? 'bg-green-500' :
                      result.score < 0.5 ? 'bg-yellow-500' :
                      result.score < 0.7 ? 'bg-orange-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${result.score * 100}%` }}
                  />
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">Risk Factors</h4>
                <ul className="space-y-1.5">
                  {result.risk_factors.map((f, i) => (
                    <li key={i} className="text-sm text-gray-600 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>

              {result.note && (
                <div className="mt-4 bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-700 flex items-start gap-2">
                  <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  {result.note}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center sticky top-24">
              <ShieldCheck className="w-16 h-16 text-gray-200 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-400">Results appear here</h3>
              <p className="text-sm text-gray-300 mt-1">Fill in claim details and run the check</p>
            </div>
          )}

          <div className="mt-4 bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-700">
            <Info className="w-4 h-4 inline mr-1.5" />
            The fraud model uses a LightGBM ensemble with 60+ engineered features. Connect the backend for real model scoring.
          </div>
        </div>
      </div>
    </div>
  )
}
