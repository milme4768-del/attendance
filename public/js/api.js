// Small shared helper used by every page. Keeps token handling in one place.
const Api = {
  base: '/api',

  getToken() { return localStorage.getItem('token'); },
  getUser() {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  },
  setSession(token, user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  },
  clearSession() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },
  logout() {
    Api.clearSession();
    window.location.href = '/login.html';
  },

  // requireAuth(role) redirects to login if not authenticated,
  // or to the correct dashboard if the wrong role landed on a page.
  requireAuth(role) {
    const token = Api.getToken();
    const user = Api.getUser();
    if (!token || !user) {
      window.location.href = '/login.html';
      return null;
    }
    if (role && user.role !== role) {
      window.location.href = user.role === 'admin' ? '/admin-dashboard.html' : '/user-dashboard.html';
      return null;
    }
    return user;
  },

  async request(path, { method = 'GET', body, isForm = false } = {}) {
    const headers = {};
    const token = Api.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (!isForm && body) headers['Content-Type'] = 'application/json';

    const res = await fetch(Api.base + path, {
      method,
      headers,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });

    let data = null;
    try { data = await res.json(); } catch (_) { /* non-json (e.g. CSV) */ }

    if (!res.ok) {
      const err = new Error((data && data.message) || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  },
};
