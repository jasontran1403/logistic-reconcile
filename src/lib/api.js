// Lop goi API toi backend.
// - DEV (ko set VITE_API_URL): BASE = '/api' -> Vite proxy /api -> backend.
// - DEPLOY / ngrok: set VITE_API_URL = URL backend (vd https://xxxx.ngrok-free.app) trong .env
//   -> goi thang backend. Backend phai cho phep origin cua FE qua app.cors.allowed-origins.
const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const BASE = API_ORIGIN + '/api';
const TKEY = 'ddc_token';

const CONN_MSG = 'Mất kết nối tới server (backend chưa chạy?)';

export const getToken = () => localStorage.getItem(TKEY);

function friendly(status, body) {
  if (body && body.message) return body.message;        // loi nghiep vu tu backend
  if (status === 0) return CONN_MSG;
  if (status >= 502 && status <= 504) return 'Mất kết nối tới server';
  if (status === 500) return 'Máy chủ gặp lỗi (500)';
  return `Lỗi ${status}`;
}

function handle401(url) {
  // Khong redirect khi dang dang nhap/dang ky (de hien loi)
  if (url.includes('/auth/')) return;
  localStorage.removeItem(TKEY);
  localStorage.removeItem('ddc_user');
  if (!location.pathname.startsWith('/login')) location.href = '/login';
}

async function req(url, opts = {}) {
  const token = getToken();
  const headers = { ...(opts.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  // ngrok-free chen trang canh bao neu thieu header nay -> API tra ve HTML. Luon gui de bo qua.
  headers['ngrok-skip-browser-warning'] = 'true';
  let res;
  try {
    res = await fetch(url, { ...opts, headers });
  } catch {
    throw new Error(CONN_MSG);
  }
  if (res.status === 401) { handle401(url); throw new Error('Phiên đăng nhập đã hết hạn'); }
  let body = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    try { body = await res.json(); } catch { /* ignore */ }
  }
  if (!res.ok || (body && body.success === false)) {
    throw new Error(friendly(res.status, body));
  }
  return body ? body.data : null;
}

function post(url, data) {
  return req(url, {
    method: 'POST',
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
}

// Them token vao URL file (cho <a>/fetch preview, khong gan header duoc)
function withTok(url) {
  const t = getToken();
  return t ? `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(t)}` : url;
}

export const api = {
  // ---- Folder ----
  folderRoot: (flow, ownerId = null) =>
    req(`${BASE}/folders/root?flow=${flow}${ownerId != null ? `&ownerId=${ownerId}` : ''}`),
  folderChildren: (flow, parentId) =>
    req(`${BASE}/folders/children?flow=${flow}${parentId != null ? `&parentId=${parentId}` : ''}`),
  createFolder: (flow, parentId, name) => post(`${BASE}/folders`, { flow, parentId, name }),
  deleteFolder: (id) => req(`${BASE}/folders/${id}`, { method: 'DELETE' }),

  // ---- Upload ----
  uploadInit: (flow, files) => post(`${BASE}/uploads/init`, { flow, files }),
  uploadComplete: (batchId, uploadId) => post(`${BASE}/uploads/${batchId}/files/${uploadId}/complete`),
  uploadCommit: (batchId) => post(`${BASE}/uploads/${batchId}/commit`),
  uploadAbort: (batchId) =>
    fetch(`${BASE}/uploads/${batchId}/abort`, {
      method: 'POST', keepalive: true,
      headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : undefined,
    }).catch(() => {}),

  // ---- Browse ----
  tree: (flow, ownerId = null) =>
    req(`${BASE}/browse/tree?flow=${flow}${ownerId != null ? `&ownerId=${ownerId}` : ''}`),
  folderContent: (folderId) => req(`${BASE}/browse/content?folderId=${folderId}`),
  browseSearch: (flow, q, ownerId = null) =>
    req(`${BASE}/browse/search?flow=${flow}&q=${encodeURIComponent(q)}${ownerId != null ? `&ownerId=${ownerId}` : ''}`),
  deleteFile: (relativePath) =>
    req(`${BASE}/browse/file?path=${encodeURIComponent(relativePath)}`, { method: 'DELETE' }),
  fileUrl: (relativePath, download = false) =>
    withTok(`${BASE}/browse/file?path=${encodeURIComponent(relativePath)}${download ? '&download=true' : ''}`),
  // Excel/Word -> PDF (convert bang LibreOffice o backend) de preview giong Excel
  filePdfUrl: (relativePath) =>
    withTok(`${BASE}/browse/file-pdf?path=${encodeURIComponent(relativePath)}`),
  // Anh render tung trang (fallback khi pdf.js trang trang)
  filePageImageUrl: (relativePath, page) =>
    withTok(`${BASE}/browse/file-page-image?path=${encodeURIComponent(relativePath)}&page=${page}`),

  // ---- Declaration ----
  declarations: (flow, q = '') =>
    req(`${BASE}/declarations?flow=${flow}&q=${encodeURIComponent(q)}`),

  // ---- Xu ly data (extract) ----
  extractStart: (scope, folderIds) => post(`${BASE}/extract/start`, { scope, folderIds }),
  extractStatus: () => req(`${BASE}/extract/status`),
  // Xoa data da xu ly (giu file goc)
  extractResetFile: (relativePath) =>
    req(`${BASE}/extract/reset/file?path=${encodeURIComponent(relativePath)}`, { method: 'DELETE' }),
  extractResetFolder: (folderId) =>
    req(`${BASE}/extract/reset/folder?folderId=${folderId}`, { method: 'DELETE' }),

  // ---- Auth ----
  authLogin: (username, password) => post(`${BASE}/auth/login`, { username, password }),
  authRegister: (payload) => post(`${BASE}/auth/register`, payload),
  authMe: () => req(`${BASE}/auth/me`),

  // ---- Admin ----
  adminOverview: () => req(`${BASE}/admin/overview`),
  adminUsage: (userId) => req(`${BASE}/admin/usage?userId=${userId}`),
  adminFund: (amount, note) => post(`${BASE}/admin/fund`, { amount, note }),
  adminReportUrl: (userIds = null) =>
    withTok(`${BASE}/admin/report${userIds && userIds.length ? `?userIds=${userIds.join(',')}` : ''}`),
  // Tai bao cao duoi dang blob (de hien loading trong khi server tao PDF)
  adminReport: async (userIds = null, from = null, to = null, errors = null) => {
    const qp = [];
    if (userIds && userIds.length) qp.push('userIds=' + userIds.join(','));
    if (from) qp.push('from=' + from);
    if (to) qp.push('to=' + to);
    if (errors && errors.length) qp.push('errors=' + errors.join(','));
    const url = `${BASE}/admin/report${qp.length ? '?' + qp.join('&') : ''}`;
    const res = await fetch(url, { headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {} });
    if (!res.ok) throw new Error('Tạo báo cáo thất bại (' + res.status + ')');
    return res.blob();
  },
  // Admin: thong ke THEO JOB (token in/out, model, chi phi, so lan, lan gan nhat)
  adminJobUsage: () => req(`${BASE}/admin/job-usage`),
  // Admin: log file PHANG -> gom Batch -> JOB -> File (kem thoi luong xu ly)
  adminFileLogs: () => req(`${BASE}/admin/file-logs`),
  // User tu xuat bao cao cua CHINH minh (chi file/JOB cua user do)
  myReport: async (from = null, to = null, errors = null) => {
    const qp = [];
    if (from) qp.push('from=' + from);
    if (to) qp.push('to=' + to);
    if (errors && errors.length) qp.push('errors=' + errors.join(','));
    const url = `${BASE}/reports/my${qp.length ? '?' + qp.join('&') : ''}`;
    const res = await fetch(url, { headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {} });
    if (!res.ok) throw new Error('Tạo báo cáo thất bại (' + res.status + ')');
    return res.blob();
  },

  // ---- Doi chieu ----
  reconcile: (folderId) => req(`${BASE}/reconcile?folderId=${folderId}`),
  // Dam bao co ket qua: co san -> tra ngay (computed=false); chua -> goi AI sync (computed=true)
  reconcileEnsure: (folderId) => post(`${BASE}/reconcile/ensure?folderId=${folderId}`),
  reconcileRun: (folderId) => post(`${BASE}/reconcile/run?folderId=${folderId}`),
  reconcileProgress: (folderId) => req(`${BASE}/reconcile/progress?folderId=${folderId}`),
  reconcileSourceFields: (folderId) => req(`${BASE}/reconcile/source-fields?folderId=${folderId}`),
  reconcileDeclFields: (folderId) => req(`${BASE}/reconcile/decl-fields?folderId=${folderId}`),
  reconcileRunAll: () => post(`${BASE}/reconcile/run-all`),
  reconcileRedo: (folderId) => post(`${BASE}/reconcile/redo?folderId=${folderId}`),

  // Master data (bang tra cuu HS/mo ta theo Part) - nap lai tu 2 file o cap flow
  masterCount: () => req(`${BASE}/masterdata/count`),
  masterReimport: () => post(`${BASE}/masterdata/reimport`),
};

// Upload 1 chunk (XHR de doc tien do + toc do, va huy duoc).
export function uploadChunk({ batchId, uploadId, chunkIndex, blob, signal, onProgress }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append('chunkIndex', String(chunkIndex));
    form.append('chunk', blob);

    xhr.open('POST', `${BASE}/uploads/${batchId}/files/${uploadId}/chunk?chunkIndex=${chunkIndex}`);
    const tok = getToken();
    if (tok) xhr.setRequestHeader('Authorization', `Bearer ${tok}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Chunk lỗi ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error('Mất kết nối khi gửi chunk'));
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'));

    if (signal) {
      if (signal.aborted) { xhr.abort(); return; }
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    xhr.send(form);
  });
}
