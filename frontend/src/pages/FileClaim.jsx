import { useState } from 'react'
import { Upload, CheckCircle2, AlertCircle, ChevronLeft } from 'lucide-react'
import { submitClaim } from '../api'

const MAKES = ['Honda', 'Toyota', 'Ford', 'Mazda', 'Chevrolet', 'Pontiac', 'Accura', 'Dodge', 'Mercury', 'Jaguar', 'Nisson', 'Porche', 'Saturn', 'VW', 'Saab', 'BMW', 'Mercedes', 'Ferrari', 'Lexus']
const VEHICLE_CATEGORIES = ['Sport', 'Utility', 'Sedan']
const BASE_POLICIES = ['Liability', 'Collision', 'All Perils']
const ACCIDENT_AREAS = ['Urban', 'Rural']
const FAULT_OPTIONS = ['Policy Holder', 'Third Party']

const initialForm = {
  fullName: '', email: '', phone: '', policyNumber: '',
  make: '', vehicleCategory: '', basePolicy: '',
  accidentDate: '', accidentArea: '', fault: '',
  description: '', policeReport: 'No', witnessPresent: 'No',
}

export default function FileClaim() {
  const [form, setForm] = useState(initialForm)
  const [photos, setPhotos] = useState([])
  const [step, setStep] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const fd = new FormData()
      Object.entries(form).forEach(([k, v]) => fd.append(k, v))
      photos.forEach((p) => fd.append('photos', p))
      await submitClaim(fd)
      setSubmitted(true)
    } catch {
      setError('Backend not connected. In production, this would submit your claim.')
      setSubmitted(true)
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="px-5 py-12 text-center">
        <CheckCircle2 className="w-14 h-14 text-green-500 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">Claim Submitted</h2>
        <p className="text-sm text-gray-600 mb-2">
          Policy <span className="font-semibold">{form.policyNumber || 'N/A'}</span> recorded.
        </p>
        {error && (
          <div className="mt-4 bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            {error}
          </div>
        )}
        <button
          onClick={() => { setSubmitted(false); setForm(initialForm); setPhotos([]); setStep(1) }}
          className="mt-6 bg-primary text-white px-6 py-2.5 rounded-xl text-sm font-semibold"
        >
          File Another
        </button>
      </div>
    )
  }

  const inputCls = 'w-full px-3 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm bg-white'
  const labelCls = 'block text-xs font-medium text-gray-500 mb-1'

  return (
    <div className="px-5 py-4">
      <h1 className="text-lg font-bold text-gray-900 mb-1">File a Claim</h1>

      {/* Steps */}
      <div className="flex gap-2 mb-5">
        {['Details', 'Accident', 'Submit'].map((label, i) => (
          <div key={label} className="flex-1">
            <div className={`h-1 rounded-full ${i + 1 <= step ? 'bg-primary' : 'bg-gray-200'}`} />
            <span className={`text-[10px] mt-1 block ${i + 1 <= step ? 'text-primary font-medium' : 'text-gray-400'}`}>{label}</span>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit}>
        {step === 1 && (
          <div className="space-y-3">
            <div><label className={labelCls}>Full Name</label><input type="text" required value={form.fullName} onChange={set('fullName')} className={inputCls} placeholder="Your name" /></div>
            <div><label className={labelCls}>Email</label><input type="email" required value={form.email} onChange={set('email')} className={inputCls} placeholder="you@email.com" /></div>
            <div><label className={labelCls}>Phone</label><input type="tel" value={form.phone} onChange={set('phone')} className={inputCls} placeholder="+91 XXXXX XXXXX" /></div>
            <div><label className={labelCls}>Policy Number</label><input type="text" required value={form.policyNumber} onChange={set('policyNumber')} className={inputCls} placeholder="POL-2024-12345" /></div>
            <button type="button" onClick={() => setStep(2)} className="w-full bg-primary text-white py-2.5 rounded-xl text-sm font-semibold mt-2">Next</button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Vehicle Make</label>
                <select required value={form.make} onChange={set('make')} className={inputCls}><option value="">Select</option>{MAKES.map(m => <option key={m}>{m}</option>)}</select>
              </div>
              <div><label className={labelCls}>Category</label>
                <select required value={form.vehicleCategory} onChange={set('vehicleCategory')} className={inputCls}><option value="">Select</option>{VEHICLE_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
              </div>
            </div>
            <div><label className={labelCls}>Base Policy</label>
              <select required value={form.basePolicy} onChange={set('basePolicy')} className={inputCls}><option value="">Select</option>{BASE_POLICIES.map(p => <option key={p}>{p}</option>)}</select>
            </div>
            <div><label className={labelCls}>Accident Date</label><input type="date" required value={form.accidentDate} onChange={set('accidentDate')} className={inputCls} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Area</label>
                <select required value={form.accidentArea} onChange={set('accidentArea')} className={inputCls}><option value="">Select</option>{ACCIDENT_AREAS.map(a => <option key={a}>{a}</option>)}</select>
              </div>
              <div><label className={labelCls}>Fault</label>
                <select required value={form.fault} onChange={set('fault')} className={inputCls}><option value="">Select</option>{FAULT_OPTIONS.map(f => <option key={f}>{f}</option>)}</select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls}>Police Report</label>
                <select value={form.policeReport} onChange={set('policeReport')} className={inputCls}><option>Yes</option><option>No</option></select>
              </div>
              <div><label className={labelCls}>Witness</label>
                <select value={form.witnessPresent} onChange={set('witnessPresent')} className={inputCls}><option>Yes</option><option>No</option></select>
              </div>
            </div>
            <div><label className={labelCls}>Description</label><textarea rows={2} value={form.description} onChange={set('description')} className={inputCls} placeholder="What happened?" /></div>
            <div className="flex gap-3 mt-2">
              <button type="button" onClick={() => setStep(1)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600">Back</button>
              <button type="button" onClick={() => setStep(3)} className="flex-1 bg-primary text-white py-2.5 rounded-xl text-sm font-semibold">Next</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="border-2 border-dashed border-gray-200 rounded-2xl p-6 text-center">
              <Upload className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm text-gray-500 mb-1">Upload accident photos</p>
              <input type="file" accept="image/*" multiple onChange={(e) => setPhotos([...e.target.files])} className="text-xs mx-auto block" />
            </div>
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {photos.map((p, i) => <span key={i} className="bg-blue-50 text-blue-700 text-xs px-2.5 py-1 rounded-full">{p.name}</span>)}
              </div>
            )}
            <div className="bg-gray-50 rounded-xl p-3 text-xs space-y-1">
              <div className="font-semibold text-gray-700 mb-1">Summary</div>
              <div className="flex justify-between"><span className="text-gray-500">Name</span><span className="text-gray-900">{form.fullName || '—'}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Policy</span><span className="text-gray-900">{form.policyNumber || '—'}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Vehicle</span><span className="text-gray-900">{form.make} {form.vehicleCategory}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Fault</span><span className="text-gray-900">{form.fault || '—'}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Photos</span><span className="text-gray-900">{photos.length}</span></div>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => setStep(2)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600">Back</button>
              <button type="submit" disabled={submitting} className="flex-1 bg-green-600 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50">
                {submitting ? 'Submitting...' : 'Submit Claim'}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  )
}
