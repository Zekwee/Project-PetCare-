import { create } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const localApiUrl = Platform.select({
  android: 'http://10.0.2.2:8000/api',
  default: 'http://127.0.0.1:8000/api',
});

export const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL ?? localApiUrl;

export const api = create({
  baseURL: apiBaseUrl,
  timeout: 15000,
  headers: { Accept: 'application/json' },
});

const TOKEN_KEY = 'petcare_token';
const BOOT_KEY = 'petcare_boot_v1';
const isWeb = Platform.OS === 'web';

let memToken;

export const tokenStore = {
  get: async () => {
    if (memToken !== undefined) return memToken;
    memToken = isWeb ? (globalThis.localStorage?.getItem(TOKEN_KEY) ?? null) : await SecureStore.getItemAsync(TOKEN_KEY);
    return memToken;
  },
  set: async (token) => {
    memToken = token ?? null;
    return isWeb ? globalThis.localStorage?.setItem(TOKEN_KEY, token) : SecureStore.setItemAsync(TOKEN_KEY, token);
  },
  remove: async () => {
    memToken = null;
    return isWeb ? globalThis.localStorage?.removeItem(TOKEN_KEY) : SecureStore.deleteItemAsync(TOKEN_KEY);
  },
};

export const bootCache = {
  get: async () => {
    try {
      const raw = isWeb ? globalThis.localStorage?.getItem(BOOT_KEY) : await SecureStore.getItemAsync(BOOT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  set: async (payload) => {
    try {
      const raw = JSON.stringify(payload);
      // SecureStore on Android caps values around 2KB; keep only compact boot essentials if large.
      if (!isWeb && raw.length > 1900) return;
      if (isWeb) globalThis.localStorage?.setItem(BOOT_KEY, raw);
      else await SecureStore.setItemAsync(BOOT_KEY, raw);
    } catch {
      // ignore cache write errors
    }
  },
  remove: async () => {
    try {
      if (isWeb) globalThis.localStorage?.removeItem(BOOT_KEY);
      else await SecureStore.deleteItemAsync(BOOT_KEY);
    } catch {
      // ignore
    }
  },
};

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

const deviceTimezone = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
})();

api.interceptors.request.use(async (config) => {
  const token = await tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (deviceTimezone) config.headers['X-Timezone'] = deviceTimezone;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && !error.config?.url?.startsWith('/auth/')) {
      await tokenStore.remove();
      onUnauthorized?.();
    }
    return Promise.reject(error);
  },
);

export const isOffline = (error) => !error?.response && (error?.code === 'ERR_NETWORK' || error?.code === 'ECONNABORTED');

export const errorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  if (isOffline(error)) return `Can't reach PetCare+ right now. Check your connection and try again.${__DEV__ ? ` (${apiBaseUrl})` : ''}`;
  const data = error?.response?.data;
  const firstError = data?.errors && Object.values(data.errors).flat()[0];
  return firstError ?? data?.message ?? fallback;
};

export const fieldErrors = (error) => error?.response?.data?.errors ?? {};

export const filePart = async (asset, fallbackName = 'upload.jpg') => {
  const name = asset.fileName ?? asset.name ?? fallbackName;
  const type = asset.mimeType ?? (name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
  if (isWeb) return new File([await (await fetch(asset.uri)).blob()], name, { type });
  return { uri: asset.uri, name, type };
};

export const downloadPetRecordsPdf = async (petId, petName = 'pet') => {
  const filename = `${(petName || 'pet').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-vet-summary.pdf`;
  const url = `${apiBaseUrl}/pets/${petId}/records/export`;

  if (isWeb) {
    const res = await api.get(url, {}, { responseType: 'blob' });
    if (!res.ok) throw res.originalError ?? new Error('Export failed');
    const objectUrl = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(objectUrl);
    return null;
  }

  const { cacheDirectory, downloadAsync } = await import('expo-file-system/legacy');
  const token = await tokenStore.get();
  const result = await downloadAsync(url, `${cacheDirectory}${filename}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (result.status !== 200) throw new Error('Export failed');

  return result.uri;
};

const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };
const unwrap = (promise) => promise.then((r) => r.data);

export const getBackendHealth = () => unwrap(api.get('/health'));

export const authApi = {
  login: (body) => unwrap(api.post('/auth/login', body)),
  register: (body) => unwrap(api.post('/auth/register', body)),
  google: (idToken) => unwrap(api.post('/auth/google', { id_token: idToken })),
  verifyEmail: (code) => unwrap(api.post('/auth/email/verify', { code })),
  resendVerification: () => unwrap(api.post('/auth/email/resend')),
  forgotPassword: (email) => unwrap(api.post('/auth/password/forgot', { email })),
  resetPassword: (body) => unwrap(api.post('/auth/password/reset', body)),
  deleteAccount: (body) => unwrap(api.delete('/auth/me', { data: body })),
  me: () => unwrap(api.get('/auth/me')),
  update: (form) => {
    if (form instanceof FormData) {
      form.append('_method', 'PUT');
      return unwrap(api.post('/auth/me', form, multipart));
    }
    return unwrap(api.put('/auth/me', form));
  },
  logout: () => unwrap(api.post('/auth/logout')),
};

export const householdApi = {
  list: () => unwrap(api.get('/households')),
  create: (body) => unwrap(api.post('/households', body)),
  switch: (id) => unwrap(api.post(`/households/${id}/switch`)),
  members: () => unwrap(api.get('/members')),
  addMember: (body) => unwrap(api.post('/members', body)),
  removeMember: (id) => unwrap(api.delete(`/members/${id}`)),
  createInvite: (body) => unwrap(api.post('/households/invite', body)),
  previewInvite: (body) =>
    body instanceof FormData
      ? unwrap(api.post('/households/invite/preview', body, { headers: multipart.headers, timeout: 30000 }))
      : unwrap(api.post('/households/invite/preview', body)),
  acceptInvite: (body) => unwrap(api.post('/households/invite/accept', body)),
};

export const petApi = {
  list: () => unwrap(api.get('/pets')),
  get: (id) => unwrap(api.get(`/pets/${id}`)),
  create: (form) => unwrap(api.post('/pets', form, multipart)),
  update: (id, form) => {
    form.append('_method', 'PUT');
    return unwrap(api.post(`/pets/${id}`, form, multipart));
  },
  remove: (id) => unwrap(api.delete(`/pets/${id}`)),
  feed: (id, force = false) => unwrap(api.post(`/pets/${id}/feedings`, { force })),
  feedings: (id) => unwrap(api.get(`/pets/${id}/feedings`)),
  records: (id) => unwrap(api.get(`/pets/${id}/records`)),
  createRecord: (id, form) => unwrap(api.post(`/pets/${id}/records`, form, multipart)),
  removeRecord: (recordId) => unwrap(api.delete(`/records/${recordId}`)),
  ocrRecord: (id, form) => unwrap(api.post(`/pets/${id}/records/ocr`, form, { headers: multipart.headers, timeout: 30000 })),
};

export const taskApi = {
  list: (params) => unwrap(api.get('/tasks', { params })),
  create: (body) => unwrap(api.post('/tasks', body)),
  update: (id, body) => unwrap(api.put(`/tasks/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/tasks/${id}`)),
  complete: (id) => unwrap(api.post(`/tasks/${id}/complete`)),
  check: (body) => unwrap(api.post('/tasks/check', body)),
};

export const careApi = {
  upcoming: (params) => unwrap(api.get('/care/upcoming', { params })),
  recent: (params) => unwrap(api.get('/care/recent', { params })),
};

export const notificationsApi = {
  list: () => unwrap(api.get('/notifications')),
  read: (id) => unwrap(api.post(`/notifications/${id}/read`)),
  readAll: () => unwrap(api.post('/notifications/read-all')),
};

export const dashboardApi = { get: () => unwrap(api.get('/dashboard')) };
export const rewardsApi = { get: () => unwrap(api.get('/rewards')) };

export const prefsApi = {
  get: () => unwrap(api.get('/notification-preferences')),
  update: (body) => unwrap(api.put('/notification-preferences', body)),
  registerDevice: (body) => unwrap(api.post('/device-tokens', body)),
};

export const assistantApi = {
  send: (body) => unwrap(api.post('/assistant/messages', body)),
  conversations: () => unwrap(api.get('/assistant/conversations')),
  conversation: (id) => unwrap(api.get(`/assistant/conversations/${id}`)),
};
