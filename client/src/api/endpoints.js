import { api } from './client.js';

const data = (p) => p.then((r) => r.data);

export const authApi = {
  config: () => data(api.get('/auth/config')),
  login: (body) => data(api.post('/auth/login', body)),
  register: (body) => data(api.post('/auth/register', body)),
  me: () => data(api.get('/auth/me')),
  updateProfile: (body) => data(api.put('/auth/me', body)),
  changePassword: (body) => data(api.put('/auth/password', body)),
};

export const applicationsApi = {
  list: (params) => data(api.get('/applications', { params })),
  get: (id) => data(api.get(`/applications/${id}`)),
  create: (body, { force } = {}) => data(api.post('/applications', body, { params: force ? { force: true } : undefined })),
  update: (id, body) => data(api.put(`/applications/${id}`, body)),
  remove: (id) => data(api.delete(`/applications/${id}`)),
  setStatus: (id, status, note) => data(api.patch(`/applications/${id}/status`, { status, note })),
  duplicate: (id) => data(api.post(`/applications/${id}/duplicate`)),
  addNote: (id, message) => data(api.post(`/applications/${id}/notes`, { message })),
  tags: () => data(api.get('/applications/tags')),
  importCsv: (rows, { dryRun } = {}) => data(api.post('/applications/import', { rows, ...(dryRun ? { dryRun: true } : {}) })),
};

const vaultHeaders = (token) => ({ headers: { 'X-Vault-Token': token } });
export const vaultApi = {
  get: () => data(api.get('/vault')),
  unlock: (password) => data(api.post('/vault/unlock', { password })),
  add: (body, token) => data(api.post('/vault/entries', body, vaultHeaders(token))),
  update: (id, body, token) => data(api.put(`/vault/entries/${id}`, body, vaultHeaders(token))),
  remove: (id, token) => data(api.delete(`/vault/entries/${id}`, vaultHeaders(token))),
  copied: (id, token) => data(api.post(`/vault/entries/${id}/copied`, null, vaultHeaders(token))),
};

export const whatsappApi = {
  status: () => data(api.get('/whatsapp')),
  linkCode: () => data(api.post('/whatsapp/link-code')),
  update: (body) => data(api.put('/whatsapp', body)),
  disconnect: () => data(api.delete('/whatsapp')),
};

export const resumeProfileApi = {
  get: () => data(api.get('/resume-profile')),
  save: (body) => data(api.put('/resume-profile', body)),
};

export const resumesApi = {
  list: (params) => data(api.get('/resumes', { params })),
  get: (id) => data(api.get(`/resumes/${id}`)),
  upload: (formData, onUploadProgress) => data(api.post('/resumes', formData, { onUploadProgress })),
  update: (id, body) => data(api.put(`/resumes/${id}`, body)),
  remove: (id) => data(api.delete(`/resumes/${id}`)),
  fileBlob: (id) => api.get(`/resumes/${id}/file`, { responseType: 'blob' }).then((r) => r.data),
  createVersion: (id, formData, onUploadProgress) => data(api.post(`/resumes/${id}/versions`, formData, { onUploadProgress })),
  setSource: (id, formData) => data(api.put(`/resumes/${id}/source`, formData)),
  removeSource: (id) => data(api.delete(`/resumes/${id}/source`)),
};

export const emailAccountsApi = {
  list: (params) => data(api.get('/email-accounts', { params })),
  create: (body) => data(api.post('/email-accounts', body)),
  update: (id, body) => data(api.put(`/email-accounts/${id}`, body)),
  remove: (id) => data(api.delete(`/email-accounts/${id}`)),
};

export const interviewsApi = {
  list: (params) => data(api.get('/interviews', { params })),
  create: (body) => data(api.post('/interviews', body)),
  update: (id, body) => data(api.put(`/interviews/${id}`, body)),
  remove: (id) => data(api.delete(`/interviews/${id}`)),
};

export const remindersApi = {
  list: (params) => data(api.get('/reminders', { params })),
  create: (body) => data(api.post('/reminders', body)),
  update: (id, body) => data(api.put(`/reminders/${id}`, body)),
  remove: (id) => data(api.delete(`/reminders/${id}`)),
};

// Charts group by calendar day in the browser's time zone.
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch { return undefined; } };
export const analyticsApi = {
  overview: () => data(api.get('/analytics/overview', { params: { tz: tz() } })),
  applications: (params) => data(api.get('/analytics/applications', { params: { ...params, tz: tz() } })),
  resumes: (params) => data(api.get('/analytics/resumes', { params: { ...params, tz: tz() } })),
  sources: (params) => data(api.get('/analytics/sources', { params: { ...params, tz: tz() } })),
};

export const notificationsApi = {
  test: () => data(api.post('/notifications/test')),
};

export const sharesApi = {
  create: (applicationId) => data(api.post(`/applications/${applicationId}/share`)),
  get: (token) => data(api.get(`/shares/${encodeURIComponent(token)}`)),
  accept: (token, { force } = {}) => data(api.post(`/shares/${encodeURIComponent(token)}/accept`, null, { params: force ? { force: true } : undefined })),
  decline: (token) => data(api.post(`/shares/${encodeURIComponent(token)}/decline`)),
  inbox: () => data(api.get('/shares/inbox')),
  acceptInbox: (id, { force } = {}) => data(api.post(`/shares/inbox/${id}/accept`, null, { params: force ? { force: true } : undefined })),
  declineInbox: (id) => data(api.post(`/shares/inbox/${id}/decline`)),
  acceptAll: () => data(api.post('/shares/inbox/accept-all')),
  sent: () => data(api.get('/shares/sent')),
  stop: (id) => data(api.post(`/shares/sent/${id}/stop`)),
};

export const friendsApi = {
  list: () => data(api.get('/friends')),
  summary: () => data(api.get('/friends/summary')),
  request: (code) => data(api.post('/friends', { code })),
  regenerateCode: () => data(api.post('/friend-code/regenerate')),
  accept: (id) => data(api.post(`/friends/${id}/accept`)),
  remove: (id) => data(api.delete(`/friends/${id}`)),
  sendJobs: (body) => data(api.post('/friends/send-jobs', body)),
};
