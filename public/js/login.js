(function () {
  // already logged in? skip straight to the right dashboard
  const existing = Api.getUser();
  if (existing && Api.getToken()) {
    window.location.href = existing.role === 'admin' ? '/admin-dashboard.html' : '/user-dashboard.html';
    return;
  }

  const form = document.getElementById('login-form');
  const msg = document.getElementById('msg');
  const btn = document.getElementById('login-btn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.innerHTML = '';
    btn.disabled = true;
    btn.textContent = 'Signing in…';

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    try {
      const data = await Api.request('/auth/login', { method: 'POST', body: { email, password } });
      Api.setSession(data.token, data.user);
      window.location.href = data.user.role === 'admin' ? '/admin-dashboard.html' : '/user-dashboard.html';
    } catch (err) {
      msg.innerHTML = `<div class="error-msg">${err.message}</div>`;
      btn.disabled = false;
      btn.textContent = 'Sign in';
    }
  });
})();
