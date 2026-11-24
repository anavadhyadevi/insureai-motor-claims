const API_BASE = process.env.EXPO_PUBLIC_API_URL;

let tokenProvider = async () => null;
let unauthorizedHandler = () => {};

export function configureApiAuth({ getToken, onUnauthorized }) {
  tokenProvider = getToken || tokenProvider;
  unauthorizedHandler = onUnauthorized || unauthorizedHandler;
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message || `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, options = {}) {
  if (!API_BASE) throw new Error('EXPO_PUBLIC_API_URL is not configured.');
  const { timeout = 15000, authenticated = true, ...fetchOptions } = options;
  const headers = { ...(fetchOptions.headers || {}) };
  if (authenticated) {
    const token = await tokenProvider();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });
    if (!response.ok) {
      let detail;
      try {
        const body = await response.json();
        detail = body.detail || body.message;
      } catch {
        detail = undefined;
      }
      if (response.status === 401 && authenticated) await unauthorizedHandler();
      throw new ApiError(response.status, detail || `HTTP ${response.status}`);
    }
    if (response.status === 204) return null;
    return response.json();
  } finally {
    clearTimeout(timer);
  }
}

const json = (method, value, authenticated = true) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
  authenticated,
});

export const register = (user) => request('/api/auth/register', json('POST', user, false));
export const login = (credentials) => request('/api/auth/login', json('POST', credentials, false));
export const getMe = () => request('/api/auth/me');
export const listPolicies = () => request('/api/policies');
export const createPolicy = (policy) => request('/api/policies', json('POST', policy));
export const createClaim = (claim) => request('/api/claims', json('POST', claim));
export const listClaims = () => request('/api/claims');
export const submitClaim = (claimId) => request(`/api/claims/${claimId}/submit`, { method: 'POST' });
export const getClaimExplanation = (claimId) => request(`/api/claims/${claimId}/explanation`);
export const getClaimTimeline = (claimId) => request(`/api/claims/${claimId}/timeline`);
export const listNotifications = () => request('/api/notifications');
export const markNotificationRead = (id) => request(`/api/notifications/${id}/read`, { method: 'POST' });

export async function uploadPhoto(claimId, asset) {
  const formData = new FormData();
  formData.append('file', {
    uri: asset.uri,
    name: asset.fileName || `damage-${Date.now()}.jpg`,
    type: asset.mimeType || asset.type || 'image/jpeg',
  });
  return request(`/api/claims/${claimId}/photos`, {
    method: 'POST', body: formData, timeout: 120000,
  });
}

export async function uploadDocument(claimId, docType, asset) {
  const formData = new FormData();
  formData.append('doc_type', docType);
  formData.append('file', {
    uri: asset.uri,
    name: asset.name || asset.fileName || `${docType}.bin`,
    type: asset.mimeType || asset.type || 'application/octet-stream',
  });
  return request(`/api/claims/${claimId}/documents`, {
    method: 'POST', body: formData, timeout: 60000,
  });
}

export async function analyseImage(imageUri) {
  const formData = new FormData();
  formData.append('file', { uri: imageUri, name: 'damage.jpg', type: 'image/jpeg' });
  return request('/api/vision/analyse', { method: 'POST', body: formData, timeout: 60000 });
}

export function askRAG(question) {
  return request('/api/rag/ask', json('POST', { question }));
}

export function healthCheck() {
  return request('/api/health', { authenticated: false });
}
