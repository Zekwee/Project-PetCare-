export const retryAfterSeconds = (error, now = Date.now()) => {
  if (error?.response?.status !== 429) return 0;
  const headers = error.response.headers;
  const raw = headers?.get?.('retry-after') ?? headers?.['retry-after'];
  const seconds = Number(raw);
  if (raw != null && String(raw).trim() && Number.isFinite(seconds) && seconds >= 0) return Math.max(1, Math.ceil(seconds));
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(1, Math.ceil((date - now) / 1000)) : 60;
};

export const fieldErrors = (error) => error?.response?.status === 422 ? (error.response.data?.errors ?? {}) : {};

export const errorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  const status = error?.response?.status;
  if (status === 429) return 'Too many attempts. Please wait before trying again.';
  if (status >= 500) return fallback;
  if (!error?.response && (error?.code === 'ERR_NETWORK' || error?.code === 'ECONNABORTED')) {
    return "Can't reach PetCare+ right now. Check your connection and try again.";
  }
  const first = Object.values(fieldErrors(error)).flat()[0];
  return first ?? (status >= 400 && status < 500 ? error.response.data?.message : null) ?? fallback;
};
