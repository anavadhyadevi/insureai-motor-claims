import { useState, useRef } from 'react'
import { Camera, Upload, Loader2, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { analysePhoto } from '../api'

const SEVERITY_COLOR = {
  minor: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  moderate: 'bg-orange-100 text-orange-800 border-orange-300',
  severe: 'bg-red-100 text-red-800 border-red-300',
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

  const handleDrop = (e) => {
    e.preventDefault()
    const f = e.dataTransfer.files[0]
    if (f && f.type.startsWith('image/')) {
      setFile(f)
      setPreview(URL.createObjectURL(f))
      setResult(null)
      setError('')
    }
  }

  const analyse = async () => {
    if (!file) return
    setLoading(true)
    setError('')
    try {
      const data = await analysePhoto(file)
      setResult(data)
    } catch {
      setError('Could not connect to the vision service. Make sure the backend is running on port 8000.')
    } finally {
      setLoading(false)
    }
  }

  const reset = () => {
    setFile(null)
    setPreview(null)
    setResult(null)
    setError('')
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="flex items-center gap-3 mb-8">
        <div className="p-3 bg-blue-100 rounded-lg">
          <Camera className="w-6 h-6 text-blue-700" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AI Damage Assessment</h1>
          <p className="text-gray-500">Upload an accident photo for instant damage analysis</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Upload area */}
        <div>
          <div
            className="bg-white rounded-xl border-2 border-dashed border-gray-300 p-8 text-center hover:border-primary transition-colors cursor-pointer"
            onClick={() => inputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
          >
            {preview ? (
              <img src={preview} alt="Uploaded" className="max-h-64 mx-auto rounded-lg" />
            ) : (
              <>
                <Upload className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">Drop an accident photo here</p>
                <p className="text-sm text-gray-400 mt-1">or click to browse</p>
              </>
            )}
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              onChange={handleFile}
              className="hidden"
            />
          </div>

          <div className="flex gap-3 mt-4">
            <button
              onClick={analyse}
              disabled={!file || loading}
              className="flex-1 bg-primary text-white py-2.5 rounded-lg font-semibold hover:bg-primary-dark transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Analysing...</> : 'Analyse Photo'}
            </button>
            {file && (
              <button
                onClick={reset}
                className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                Clear
              </button>
            )}
          </div>

          {error && (
            <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <div className="mt-4 bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-700 flex items-start gap-2">
            <Info className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              This uses the CarDD YOLO model to detect scratches, dents, cracks, glass shatters,
              broken lamps, and flat tyres. Start the vision service with{' '}
              <code className="bg-blue-100 px-1 rounded text-xs">uvicorn vision_service:app --port 8000</code>
            </span>
          </div>
        </div>

        {/* Results */}
        <div>
          {result ? (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              {/* Annotated image */}
              {result.annotated_image && (
                <img src={result.annotated_image} alt="Annotated" className="w-full" />
              )}

              {/* Summary */}
              <div className="p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900">Results</h3>
                  {result.summary.needs_human_review && (
                    <span className="text-xs bg-amber-100 text-amber-700 px-2 py-1 rounded-full font-medium">
                      Needs Human Review
                    </span>
                  )}
                </div>

                {result.summary.overall_severity_score !== null ? (
                  <div className="mb-4">
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-gray-900">{result.summary.overall_severity_score}</span>
                      <span className="text-gray-500">/100 severity</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                      <div
                        className={`h-2 rounded-full ${
                          result.summary.overall_severity_score < 40 ? 'bg-yellow-400' :
                          result.summary.overall_severity_score < 70 ? 'bg-orange-400' : 'bg-red-500'
                        }`}
                        style={{ width: `${result.summary.overall_severity_score}%` }}
                      />
                    </div>
                    <span className={`inline-block mt-2 text-xs font-medium px-2 py-0.5 rounded-full border ${
                      SEVERITY_COLOR[result.summary.worst_severity] || ''
                    }`}>
                      {result.summary.worst_severity}
                    </span>
                  </div>
                ) : (
                  <p className="text-gray-500 mb-4">No damage detected</p>
                )}

                {/* Findings */}
                <h4 className="text-sm font-semibold text-gray-700 mb-2">
                  {result.summary.finding_count} finding(s)
                </h4>
                <div className="space-y-2">
                  {result.damages.map((d, i) => (
                    <div key={i} className="bg-gray-50 rounded-lg p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-gray-900">
                          {d.damage} on {d.part}
                        </span>
                        <span className="text-gray-500">{Math.round(d.confidence * 100)}% conf</span>
                      </div>
                      {d.severity && (
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`text-xs px-1.5 py-0.5 rounded border ${SEVERITY_COLOR[d.severity] || ''}`}>
                            {d.severity}
                          </span>
                          <span className="text-xs text-gray-500">Score: {d.severity_score}/100</span>
                          {d.needs_review && (
                            <span className="text-xs text-amber-600 font-medium">Review needed</span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
              <Camera className="w-16 h-16 text-gray-200 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-400">Analysis results will appear here</h3>
              <p className="text-sm text-gray-300 mt-1">Upload a photo and click Analyse</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
