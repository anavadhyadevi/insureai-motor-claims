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
export const logoutSession = () => request('/api/auth/logout', { method: 'POST' });
export const updateMe = (profile) => request('/api/auth/me', json('PATCH', profile));
export const listUserDocuments = () => request('/api/user-documents');
export const deleteUserDocument = (documentId) => request(`/api/user-documents/${documentId}`, { method: 'DELETE' });

export async function uploadUserDocument(label, asset) {
  const name = asset.fileName || `document-${Date.now()}.jpg`;
  const type = asset.mimeType || asset.type || 'image/jpeg';
  const formData = new FormData();
  formData.append('label', label);
  formData.append('file', await readLocalFileAsBlob(asset.uri, type), name);
  return request('/api/user-documents', { method: 'POST', body: formData, timeout: 60000 });
}

export async function getUserDocumentImageSource(documentId) {
  if (!API_BASE) throw new Error('EXPO_PUBLIC_API_URL is not configured.');
  const uri = `${API_BASE}/api/user-documents/${documentId}/file`;
  const headers = {};
  const token = await tokenProvider();
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(uri, { headers });
  if (response.status === 401) await unauthorizedHandler();
  if (!response.ok) throw new ApiError(response.status, `HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const contentType = response.headers.get('Content-Type')?.split(';')[0].trim() || 'image/jpeg';
  return { uri: `data:${contentType};base64,${bytesToBase64(bytes)}` };
}

export const listPolicies = () => request('/api/policies');
export function getPolicySourceUrl(filename, pageStart) {
  if (!API_BASE) throw new Error('EXPO_PUBLIC_API_URL is not configured.');
  const safeFilename = encodeURIComponent(filename);
  const pageHint = Number.isInteger(Number(pageStart)) && Number(pageStart) > 0
    ? `#page=${Number(pageStart)}` : '';
  return `${API_BASE}/api/policies/source/${safeFilename}${pageHint}`;
}
export const createPolicy = (policy) => request('/api/policies', json('POST', policy));
export const createClaim = (claim) => request('/api/claims', json('POST', claim));
export const getClaim = (claimId) => request(`/api/claims/${claimId}`);
export const updateClaim = (claimId, changes) => request(`/api/claims/${claimId}`, json('PATCH', changes));
export const resubmitClaim = (claimId) => request(`/api/claims/${claimId}/resubmit`, { method: 'POST' });
export const listClaims = () => request('/api/claims');
export const submitClaim = (claimId) => request(`/api/claims/${claimId}/submit`, { method: 'POST' });
export const getClaimExplanation = (claimId) => request(`/api/claims/${claimId}/explanation`);
export const getClaimTimeline = (claimId) => request(`/api/claims/${claimId}/timeline`);

function bytesToBase64(bytes) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const encoded = [];
  for (let start = 0; start < bytes.length; start += 12288) {
    const end = Math.min(start + 12288, bytes.length);
    const chunk = [];
    for (let index = start; index < end; index += 3) {
      const first = bytes[index];
      const hasSecond = index + 1 < bytes.length;
      const hasThird = index + 2 < bytes.length;
      const second = hasSecond ? bytes[index + 1] : 0;
      const third = hasThird ? bytes[index + 2] : 0;
      const value = (first << 16) | (second << 8) | third;
      chunk.push(
        alphabet[(value >> 18) & 63],
        alphabet[(value >> 12) & 63],
        hasSecond ? alphabet[(value >> 6) & 63] : '=',
        hasThird ? alphabet[value & 63] : '=',
      );
    }
    encoded.push(chunk.join(''));
  }
  return encoded.join('');
}

export async function getClaimDocumentImageSource(claimId, documentId) {
  if (!API_BASE) throw new Error('EXPO_PUBLIC_API_URL is not configured.');
  const uri = `${API_BASE}/api/claims/${claimId}/documents/${documentId}/file`;
  const headers = {};
  const token = await tokenProvider();
  if (token) headers.Authorization = `Bearer ${token}`;

  let metadata = null;
  try {
    const response = await fetch(uri, { headers });
    if (response.status === 401) await unauthorizedHandler();
    if (!response.ok) return { source: null, metadata: null };

    const bytes = new Uint8Array(await response.arrayBuffer());
    metadata = parseImageMetadata(bytes);
    const contentType = response.headers.get('Content-Type')?.split(';')[0].trim() || 'image/jpeg';
    const uriData = `data:${contentType};base64,${bytesToBase64(bytes)}`;
    return { source: { uri: uriData }, metadata };
  } catch {
    // A failed authenticated fetch leaves the screen's visible fallback in place.
  }
  return { source: null, metadata };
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
