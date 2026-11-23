import { useState } from 'react'
import { AlertTriangle, Loader2, ShieldCheck, ShieldAlert, Info, ChevronDown, ChevronUp } from 'lucide-react'
import { checkFraud } from '../api'

const MAKES = ['Honda', 'Toyota', 'Ford', 'Mazda', 'Chevrolet', 'Pontiac', 'Accura', 'Dodge', 'Mercury', 'Jaguar', 'Nisson', 'Porche', 'Saturn', 'VW', 'Saab', 'BMW', 'Mercedes', 'Ferrari', 'Lexus']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const fieldGroups = [
  {
    title: 'Accident Info',
    fields: {
      Month: { type: 'select', options: MONTHS, label: 'Month' },
      WeekOfMonth: { type: 'number', min: 1, max: 5, label: 'Week' },
      DayOfWeek: { type: 'select', options: DAYS, label: 'Day' },
      AccidentArea: { type: 'select', options: ['Urban', 'Rural'], label: 'Area' },
    },
  },
  {
    title: 'Vehicle',
    fields: {
      Make: { type: 'select', options: MAKES, label: 'Make' },
      VehicleCategory: { type: 'select', options: ['Sport', 'Utility', 'Sedan'], label: 'Category' },
      VehiclePrice: { type: 'select', options: ['less than 20000', '20000 to 29000', '30000 to 39000', '40000 to 59000', '60000 to 69000', 'more than 69000'], label: 'Price Range' },
      AgeOfVehicle: { type: 'select', options: ['new', '2 years', '3 years', '4 years', '5 years', '6 years', '7 years', 'more than 7'], label: 'Vehicle Age' },
    },
  },
  {
    title: 'Policyholder',
    fields: {
      Sex: { type: 'select', options: ['Male', 'Female'], label: 'Gender' },
      MaritalStatus: { type: 'select', options: ['Single', 'Married', 'Divorced', 'Widow'], label: 'Status' },
      Age: { type: 'number', min: 16, max: 100, label: 'Age' },
      AgeOfPolicyHolder: { type: 'select', options: ['16 to 17', '18 to 20', '21 to 25', '26 to 30', '31 to 35', '36 to 40', '41 to 50', '51 to 65', 'over 65'], label: 'Age Range' },
    },
  },
  {
    title: 'Claim Details',
    fields: {
      Fault: { type: 'select', options: ['Policy Holder', 'Third Party'], label: 'Fault' },
      MonthClaimed: { type: 'select', options: MONTHS, label: 'Claim Month' },
      WeekOfMonthClaimed: { type: 'number', min: 1, max: 5, label: 'Claim Week' },
      DayOfWeekClaimed: { type: 'select', options: DAYS, label: 'Claim Day' },
      PoliceReportFiled: { type: 'select', options: ['Yes', 'No'], label: 'Police Report' },
      WitnessPresent: { type: 'select', options: ['Yes', 'No'], label: 'Witness' },
    },
  },
  {
    title: 'Policy & History',
    fields: {
      BasePolicy: { type: 'select', options: ['Liability', 'Collision', 'All Perils'], label: 'Base Policy' },
      Deductible: { type: 'number', min: 0, max: 1000, label: 'Deductible' },
      DriverRating: { type: 'number', min: 1, max: 4, label: 'Rating' },
      PastNumberOfClaims: { type: 'select', options: ['none', '1', '2 to 4', 'more than 4'], label: 'Past Claims' },
      AgentType: { type: 'select', options: ['Internal', 'External'], label: 'Agent' },
      NumberOfSuppliments: { type: 'select', options: ['none', '1 to 2', '3 to 5', 'more than 5'], label: 'Supplements' },
      AddressChange_Claim: { type: 'select', options: ['no change', 'under 6 months', '1 year', '2 to 3 years', '4 to 8 years'], label: 'Addr Change' },
      NumberOfCars: { type: 'select', options: ['1 vehicle', '2 vehicles', '3 to 4', '5 to 8', 'more than 8'], label: 'Cars' },
      Days_Policy_Accident: { type: 'select', options: ['none', '1 to 7', '8 to 15', '15 to 30', 'more than 30'], label: 'Policy→Accident' },
      Days_Policy_Claim: { type: 'select', options: ['none', '8 to 15', '15 to 30', 'more than 30'], label: 'Policy→Claim' },
      Year: { type: 'select', options: ['1994', '1995', '1996'], label: 'Year' },
    },
  },
]

const allFields = {}
fieldGroups.forEach(g => Object.assign(allFields, g.fields))
const initial = Object.fromEntries(Object.keys(allFields).map(k => [k, '']))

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
  const [openGroup, setOpenGroup] = useState('Accident Info')

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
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
        note: 'Demo result — connect the backend for real model predictions.',
      })
    } finally {
      setLoading(false)
    }
  }

  const inputCls = 'w-full px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400'
  const labelCls = 'block text-[10px] font-medium text-gray-500 mb-0.5'

  return (
    <div className="px-5 py-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-lg font-bold text-gray-900">Fraud Check</h1>
          <p className="text-xs text-gray-500">ML-powered fraud risk assessment</p>
        </div>
        <button onClick={() => setForm(DEMO_CLAIM)} className="text-xs text-primary font-medium">Load demo</button>
      </div>

      {result && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4">
          <div className="flex items-center gap-3 mb-3">
            {result.flagged ? (
              <ShieldAlert className="w-10 h-10 text-red-500" />
            ) : (
              <ShieldCheck className="w-10 h-10 text-green-500" />
            )}
            <div>
              <div className="text-base font-bold text-gray-900">{result.flagged ? 'High Risk' : 'Low Risk'}</div>
              <div className="text-xs text-gray-500">Suspicion: {(result.score * 100).toFixed(0)}%</div>
            </div>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2 mb-3">
            <div
              className={`h-2 rounded-full transition-all ${
                result.score < 0.3 ? 'bg-green-500' :
                result.score < 0.5 ? 'bg-yellow-500' :
                result.score < 0.7 ? 'bg-orange-500' : 'bg-red-500'
              }`}
              style={{ width: `${result.score * 100}%` }}
            />
          </div>
          <div className="text-xs font-semibold text-gray-700 mb-1.5">Risk Factors</div>
          <ul className="space-y-1">
            {result.risk_factors.map((f, i) => (
              <li key={i} className="text-xs text-gray-600 flex items-start gap-1.5">
                <AlertTriangle className="w-3 h-3 text-amber-500 mt-0.5 shrink-0" />{f}
              </li>
            ))}
          </ul>
          {result.note && (
            <div className="mt-3 bg-blue-50 rounded-xl p-2.5 text-[10px] text-blue-700 flex items-start gap-1.5">
              <Info className="w-3 h-3 mt-0.5 shrink-0" />{result.note}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="space-y-2 mb-4">
          {fieldGroups.map(group => {
            const isOpen = openGroup === group.title
            const filled = Object.keys(group.fields).filter(k => form[k]).length
            const total = Object.keys(group.fields).length
            return (
              <div key={group.title} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenGroup(isOpen ? '' : group.title)}
                  className="w-full flex items-center justify-between px-4 py-3 text-left"
                >
                  <span className="text-sm font-semibold text-gray-900">{group.title}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-gray-400">{filled}/{total}</span>
                    {isOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                  </div>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 grid grid-cols-2 gap-2.5">
                    {Object.entries(group.fields).map(([key, cfg]) => (
                      <div key={key}>
                        <label className={labelCls}>{cfg.label}</label>
                        {cfg.type === 'select' ? (
                          <select value={form[key]} onChange={set(key)} className={inputCls}>
                            <option value="">—</option>
                            {cfg.options.map(o => <option key={o} value={o}>{o}</option>)}
                          </select>
                        ) : (
                          <input type="number" min={cfg.min} max={cfg.max} value={form[key]} onChange={set(key)} className={inputCls} />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-amber-500 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Analysing...</> : 'Run Fraud Check'}
        </button>
      </form>
    </div>
  )
}
