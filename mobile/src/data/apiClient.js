import { parseImageMetadata } from './claimFindingOverlay';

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

export async function getClaimDocumentImageSource(claimId, documentId) {
  if (!API_BASE) throw new Error('EXPO_PUBLIC_API_URL is not configured.');
  const uri = `${API_BASE}/api/claims/${claimId}/documents/${documentId}/file`;
  const headers = {};
  const token = await tokenProvider();
  if (token) headers.Authorization = `Bearer ${token}`;

  let metadata = null;
  try {
    const response = await fetch(uri, {
      headers: { ...headers, Range: 'bytes=0-131071' },
    });
    console.info('Claim photo HTTP status:', response.status);
    if (response.status === 401) await unauthorizedHandler();
    if (response.ok) {
      metadata = parseImageMetadata(new Uint8Array(await response.arrayBuffer()));
    }
  } catch {
    // Keep the authenticated image source available; the screen falls back to text if metadata fails.
  }
  return { source: { uri, headers }, metadata };
}

export const listNotifications = () => request('/api/notifications');
export const markNotificationRead = (id) => request(`/api/notifications/${id}/read`, { method: 'POST' });

function readLocalFileAsBlob(uri, mimeType) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', uri, true);
    xhr.responseType = 'blob';
    xhr.onload = () => {
      if (xhr.status !== 0 && (xhr.status < 200 || xhr.status >= 300)) {
        reject(new Error(`Unable to read selected file (${xhr.status}).`));
        return;
      }
      if (!(xhr.response instanceof Blob)) {
        reject(new Error('Unable to read selected file as a Blob.'));
        return;
      }
      resolve(new Blob([xhr.response], { type: mimeType }));
    };
    xhr.onerror = () => reject(new Error('Unable to read selected file.'));
    xhr.ontimeout = () => reject(new Error('Reading the selected file timed out.'));
    xhr.timeout = 60000;
    xhr.send();
  });
}

export async function uploadPhoto(claimId, asset) {
  const name = asset.fileName || `damage-${Date.now()}.jpg`;
  const type = asset.mimeType || asset.type || 'image/jpeg';
  const formData = new FormData();
  formData.append('file', await readLocalFileAsBlob(asset.uri, type), name);
  return request(`/api/claims/${claimId}/photos`, {
    method: 'POST', body: formData, timeout: 120000,
  });
}

export async function uploadDocument(claimId, docType, asset) {
  const name = asset.name || asset.fileName || `${docType}.bin`;
  const type = asset.mimeType || asset.type || 'application/octet-stream';
  const formData = new FormData();
  formData.append('doc_type', docType);
  formData.append('file', await readLocalFileAsBlob(asset.uri, type), name);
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
