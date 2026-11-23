import { useState, useRef } from 'react'
import { Camera, Upload, Loader2, AlertTriangle, Info } from 'lucide-react'
import { analysePhoto } from '../api'

const SEVERITY_COLOR = {
  minor: 'bg-yellow-100 text-yellow-800',
  moderate: 'bg-orange-100 text-orange-800',
  severe: 'bg-red-100 text-red-800',
}

export default function DamageCheck() {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef()

  const handleFile = (e) => {
    const f = e.target.files[0]
    if (!f) return
    setFile(f)
    setPreview(URL.createObjectURL(f))
    setResult(null)
    setError('')
  }

  const analyse = async () => {
    if (!file) return
    setLoading(true)
    setError('')
    try {
      const data = await analysePhoto(file)
      setResult(data)
    } catch {
      setError('Could not connect to vision service. Make sure the backend is running on port 8000.')
    } finally {
      setLoading(false)
    }
  }

  const reset = () => { setFile(null); setPreview(null); setResult(null); setError('') }

  return (
    <div className="px-5 py-4">
      <h1 className="text-lg font-bold text-gray-900 mb-1">Damage Assessment</h1>
      <p className="text-xs text-gray-500 mb-4">Upload a photo for AI damage analysis</p>

      <div
        className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-6 text-center mb-4"
        onClick={() => inputRef.current?.click()}
      >
        {preview ? (
          <img src={preview} alt="Uploaded" className="max-h-44 mx-auto rounded-xl" />
        ) : (
          <>
            <Upload className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500 font-medium">Tap to upload a photo</p>
            <p className="text-xs text-gray-400 mt-1">JPG, PNG up to 10MB</p>
          </>
        )}
        <input ref={inputRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
      </div>

      <div className="flex gap-3 mb-4">
        <button
          onClick={analyse}
          disabled={!file || loading}
          className="flex-1 bg-primary text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Analysing...</> : 'Analyse Photo'}
        </button>
        {file && (
          <button onClick={reset} className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600">Clear</button>
        )}
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />{error}
        </div>
      )}

      {result ? (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {result.annotated_image && (
            <img src={result.annotated_image} alt="Annotated" className="w-full" />
          )}
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-gray-900">Results</h3>
              {result.summary.needs_human_review && (
                <span className="text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-medium">Needs Review</span>
              )}
            </div>

            {result.summary.overall_severity_score !== null ? (
              <div className="mb-4">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-gray-900">{result.summary.overall_severity_score}</span>
                  <span className="text-xs text-gray-500">/100 severity</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-1.5 mt-2">
                  <div
                    className={`h-1.5 rounded-full ${
                      result.summary.overall_severity_score < 40 ? 'bg-yellow-400' :
                      result.summary.overall_severity_score < 70 ? 'bg-orange-400' : 'bg-red-500'
                    }`}
                    style={{ width: `${result.summary.overall_severity_score}%` }}
                  />
                </div>
                <span className={`inline-block mt-2 text-[10px] font-medium px-2 py-0.5 rounded-full ${
                  SEVERITY_COLOR[result.summary.worst_severity] || ''
                }`}>
                  {result.summary.worst_severity}
                </span>
              </div>
            ) : (
              <p className="text-sm text-gray-500 mb-4">No damage detected</p>
            )}

            <h4 className="text-xs font-semibold text-gray-700 mb-2">{result.summary.finding_count} finding(s)</h4>
            <div className="space-y-2">
              {result.damages.map((d, i) => (
                <div key={i} className="bg-gray-50 rounded-xl p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-gray-900">{d.damage} on {d.part}</span>
                    <span className="text-gray-400">{Math.round(d.confidence * 100)}%</span>
                  </div>
                  {d.severity && (
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${SEVERITY_COLOR[d.severity] || ''}`}>{d.severity}</span>
                      <span className="text-[10px] text-gray-400">Score: {d.severity_score}/100</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : !loading && (
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
          <Camera className="w-12 h-12 text-gray-200 mx-auto mb-3" />
          <p className="text-sm text-gray-400 font-medium">Results will appear here</p>
          <p className="text-xs text-gray-300 mt-1">Upload a photo and tap Analyse</p>
        </div>
      )}

      <div className="mt-4 bg-blue-50 border border-blue-100 rounded-xl p-3 text-[11px] text-blue-700 flex items-start gap-2">
        <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        Uses CarDD YOLO model to detect scratches, dents, cracks, glass shatters, broken lamps, and flat tyres.
      </div>
    </div>
  )
}
