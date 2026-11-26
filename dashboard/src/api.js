const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '');
let csrfToken = null;

export function configureCsrfToken(value) { csrfToken = value; }

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function apiFetch(path, token, options = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes((options.method || 'GET').toUpperCase());
  if (mutating && !token && csrfToken) headers.set('X-CSRF-Token', csrfToken);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers, credentials: 'include' });
  if (response.status === 401 && !path.endsWith('/logout')) window.dispatchEvent(new Event('insureai-auth-expired'));
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (typeof body.detail === 'string') message = body.detail;
    } catch {
      // Keep the status based message when the response is not JSON.
    }
    throw new ApiError(response.status, message);
  }
  return response;
}

export async function apiRequest(path, token, options = {}) {
  const response = await apiFetch(path, token, options);
  return response.json();
}

export async function apiBlobRequest(path, token) {
  const response = await apiFetch(path, token);
  return response.blob();
}

