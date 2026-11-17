const API_BASE = 'http://localhost:8000';

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const timeout = options.timeout || 10000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function askRAG(question) {
  return request('/api/rag/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });
}

export async function analyseImage(imageUri) {
  const formData = new FormData();
  formData.append('file', {
    uri: imageUri,
    name: 'damage.jpg',
    type: 'image/jpeg',
  });
  return request('/api/vision/analyse', {
    method: 'POST',
    body: formData,
    timeout: 30000,
  });
}

export async function scoreFraud(claimData) {
  return request('/api/fraud/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(claimData),
  });
}

export async function submitClaim(claimData) {
  const params = new URLSearchParams(claimData);
  return request(`/api/claims/submit?${params.toString()}`, {
    method: 'POST',
  });
}

export async function healthCheck() {
  return request('/api/health');
}
