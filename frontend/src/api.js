const API_BASE = '/api'

export async function analysePhoto(file) {
  const fd = new FormData()
  fd.append('file', file)
  const res = await fetch(`${API_BASE}/vision/preview`, { method: 'POST', body: fd })
  if (!res.ok) throw new Error(`Analysis failed: ${res.status}`)
  return res.json()
}

export async function checkFraud(claimData) {
  const res = await fetch(`${API_BASE}/fraud/score`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(claimData),
  })
  if (!res.ok) throw new Error(`Fraud check failed: ${res.status}`)
  return res.json()
}

export async function askQuestion(question) {
  const res = await fetch(`${API_BASE}/rag/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  })
  if (!res.ok) throw new Error(`QA failed: ${res.status}`)
  return res.json()
}

export async function submitClaim(formData) {
  const res = await fetch(`${API_BASE}/claims/submit`, {
    method: 'POST',
    body: formData,
  })
  if (!res.ok) throw new Error(`Claim submission failed: ${res.status}`)
  return res.json()
}
