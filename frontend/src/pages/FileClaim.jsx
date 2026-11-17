import { useState } from 'react'
import { FileText, Upload, CheckCircle2, AlertCircle } from 'lucide-react'
import { submitClaim } from '../api'

const MAKES = ['Honda', 'Toyota', 'Ford', 'Mazda', 'Chevrolet', 'Pontiac', 'Accura', 'Dodge', 'Mercury', 'Jaguar', 'Nisson', 'Porche', 'Saturn', 'VW', 'Saab', 'BMW', 'Mercedes', 'Ferrari', 'Lexus']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const VEHICLE_CATEGORIES = ['Sport', 'Utility', 'Sedan']
const BASE_POLICIES = ['Liability', 'Collision', 'All Perils']
const ACCIDENT_AREAS = ['Urban', 'Rural']
const FAULT_OPTIONS = ['Policy Holder', 'Third Party']

const initialForm = {
  fullName: '',
  email: '',
  phone: '',
  policyNumber: '',
  make: '',
  vehicleCategory: '',
  basePolicy: '',
  accidentDate: '',
  accidentArea: '',
  fault: '',
  description: '',
  policeReport: 'No',
  witnessPresent: 'No',
}

export default function FileClaim() {
  const [form, setForm] = useState(initialForm)
  const [photos, setPhotos] = useState([])
  const [step, setStep] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const handlePhotos = (e) => {
    setPhotos([...e.target.files])
  }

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
      setError('Backend not connected. In production, this would submit your claim for processing.')
      setSubmitted(true)
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Claim Submitted</h2>
        <p className="text-gray-600 mb-2">
          Your claim for policy <span className="font-semibold">{form.policyNumber || 'N/A'}</span> has been recorded.
        </p>
        {error && (
          <div className="mt-4 bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-800">
            <AlertCircle className="w-4 h-4 inline mr-2" />
            {error}
          </div>
        )}
        <button
          onClick={() => { setSubmitted(false); setForm(initialForm); setPhotos([]); setStep(1) }}
          className="mt-6 bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark transition-colors"
        >
          File Another Claim
        </button>
      </div>
    )
  }

  const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none'
  const labelCls = 'block text-sm font-medium text-gray-700 mb-1'

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="flex items-center gap-3 mb-8">
        <div className="p-3 bg-green-100 rounded-lg">
          <FileText className="w-6 h-6 text-green-700" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">File a Claim</h1>
          <p className="text-gray-500">Fill in your details and upload accident photos</p>
        </div>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
        {['Personal Info', 'Accident Details', 'Photos & Submit'].map((label, i) => (
          <div key={label} className="flex-1">
            <div className={`h-2 rounded-full ${i + 1 <= step ? 'bg-primary' : 'bg-gray-200'}`} />
            <span className={`text-xs mt-1 block ${i + 1 <= step ? 'text-primary font-medium' : 'text-gray-400'}`}>
              {label}
            </span>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Personal Information</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Full Name *</label>
                <input type="text" required value={form.fullName} onChange={set('fullName')} className={inputCls} placeholder="Enter your full name" />
              </div>
              <div>
                <label className={labelCls}>Email *</label>
                <input type="email" required value={form.email} onChange={set('email')} className={inputCls} placeholder="you@example.com" />
              </div>
              <div>
                <label className={labelCls}>Phone</label>
                <input type="tel" value={form.phone} onChange={set('phone')} className={inputCls} placeholder="+91 XXXXX XXXXX" />
              </div>
              <div>
                <label className={labelCls}>Policy Number *</label>
                <input type="text" required value={form.policyNumber} onChange={set('policyNumber')} className={inputCls} placeholder="e.g. POL-2024-12345" />
              </div>
            </div>
            <div className="flex justify-end mt-6">
              <button type="button" onClick={() => setStep(2)} className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark transition-colors">
                Next
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Accident Details</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Vehicle Make *</label>
                <select required value={form.make} onChange={set('make')} className={inputCls}>
                  <option value="">Select make</option>
                  {MAKES.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Vehicle Category *</label>
                <select required value={form.vehicleCategory} onChange={set('vehicleCategory')} className={inputCls}>
                  <option value="">Select category</option>
                  {VEHICLE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Base Policy *</label>
                <select required value={form.basePolicy} onChange={set('basePolicy')} className={inputCls}>
                  <option value="">Select policy type</option>
                  {BASE_POLICIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Accident Date *</label>
                <input type="date" required value={form.accidentDate} onChange={set('accidentDate')} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Accident Area *</label>
                <select required value={form.accidentArea} onChange={set('accidentArea')} className={inputCls}>
                  <option value="">Select area</option>
                  {ACCIDENT_AREAS.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Fault *</label>
                <select required value={form.fault} onChange={set('fault')} className={inputCls}>
                  <option value="">Who is at fault?</option>
                  {FAULT_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Police Report Filed</label>
                <select value={form.policeReport} onChange={set('policeReport')} className={inputCls}>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Witness Present</label>
                <select value={form.witnessPresent} onChange={set('witnessPresent')} className={inputCls}>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelCls}>Description of Accident</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={set('description')}
                className={inputCls}
                placeholder="Describe what happened..."
              />
            </div>
            <div className="flex justify-between mt-6">
              <button type="button" onClick={() => setStep(1)} className="text-gray-600 px-6 py-2 rounded-lg border hover:bg-gray-50 transition-colors">
                Back
              </button>
              <button type="button" onClick={() => setStep(3)} className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark transition-colors">
                Next
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Upload Photos & Submit</h3>
            <div className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center hover:border-primary transition-colors">
              <Upload className="w-10 h-10 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600 mb-2">Upload accident photos</p>
              <p className="text-sm text-gray-400 mb-4">JPG, PNG up to 10MB each</p>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotos}
                className="block mx-auto text-sm"
              />
            </div>
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-4">
                {photos.map((p, i) => (
                  <span key={i} className="bg-blue-50 text-blue-700 text-sm px-3 py-1 rounded-full">
                    {p.name}
                  </span>
                ))}
              </div>
            )}

            {/* Summary */}
            <div className="bg-gray-50 rounded-lg p-4 mt-4">
              <h4 className="text-sm font-semibold text-gray-700 mb-2">Claim Summary</h4>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <span className="text-gray-500">Name:</span><span className="text-gray-900">{form.fullName || '—'}</span>
                <span className="text-gray-500">Policy:</span><span className="text-gray-900">{form.policyNumber || '—'}</span>
                <span className="text-gray-500">Vehicle:</span><span className="text-gray-900">{form.make} {form.vehicleCategory}</span>
                <span className="text-gray-500">Accident Area:</span><span className="text-gray-900">{form.accidentArea || '—'}</span>
                <span className="text-gray-500">Fault:</span><span className="text-gray-900">{form.fault || '—'}</span>
                <span className="text-gray-500">Photos:</span><span className="text-gray-900">{photos.length} uploaded</span>
              </div>
            </div>

            <div className="flex justify-between mt-6">
              <button type="button" onClick={() => setStep(2)} className="text-gray-600 px-6 py-2 rounded-lg border hover:bg-gray-50 transition-colors">
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="bg-green-600 text-white px-8 py-2 rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Claim'}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  )
}
