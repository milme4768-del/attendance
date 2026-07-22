(function () {
  const admin = Api.requireAuth('admin');
  if (!admin) return;

  document.getElementById('who-label').textContent = `${admin.name} (admin)`;
  document.getElementById('logout-btn').addEventListener('click', Api.logout);

  let refreshTimer = null;
  let allUsers = [];

  // ---- tabs -------------------------------------------------------------
  const tabs = document.querySelectorAll('.tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      ['logs', 'users', 'reports'].forEach((name) => {
        document.getElementById('tab-' + name).classList.toggle('hidden', name !== tab.dataset.tab);
      });
    });
  });

  // ---- helpers ------------------------------------------------------------
  function todayStr() { return new Date().toISOString().slice(0, 10); }

  function coordLink(lat, lng) {
    if (lat === undefined || lat === null) return '—';
    return `<a class="thumb-link" target="_blank" href="https://www.google.com/maps?q=${lat},${lng}">${lat.toFixed(5)}, ${lng.toFixed(5)}</a>`;
  }

  function photoLink(path) {
    if (!path) return '—';
    return `<a class="thumb-link" target="_blank" href="/uploads/${path}">View photo</a>`;
  }

  // ---- STATS + LOGS ---------------------------------------------------------
  async function loadLogs() {
    const date = document.getElementById('filter-date').value;
    const userId = document.getElementById('filter-user').value;
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (userId) params.set('userId', userId);

    try {
      const data = await Api.request('/admin/logs?' + params.toString());
      renderLogs(data.logs);
      if (!date && !userId) updateStats(data.logs);
    } catch (err) {
      document.getElementById('logs-body').innerHTML = `<tr><td colspan="9" class="empty-state">${err.message}</td></tr>`;
    }
  }

  function renderLogs(logs) {
    const body = document.getElementById('logs-body');
    if (!logs.length) {
      body.innerHTML = '<tr><td colspan="9" class="empty-state">No attendance records match this filter.</td></tr>';
      return;
    }
    body.innerHTML = logs.map((r) => `
      <tr>
        <td>${r.user ? r.user.name : 'Deleted user'} ${r.user?.employeeId ? `<span style="color:var(--text-muted)">(${r.user.employeeId})</span>` : ''}</td>
        <td>${r.date}</td>
        <td>${r.checkIn ? new Date(r.checkIn.time).toLocaleTimeString() : '—'}</td>
        <td>${photoLink(r.checkIn?.image)}</td>
        <td>${r.checkIn ? coordLink(r.checkIn.latitude, r.checkIn.longitude) : '—'}</td>
        <td>${r.checkOut ? new Date(r.checkOut.time).toLocaleTimeString() : '—'}</td>
        <td>${photoLink(r.checkOut?.image)}</td>
        <td>${r.checkOut ? coordLink(r.checkOut.latitude, r.checkOut.longitude) : '—'}</td>
        <td><span class="badge ${r.status}">${r.status === 'completed' ? 'Completed' : 'On shift'}</span></td>
      </tr>`).join('');
  }

  function updateStats(todayLogs) {
    const staffCount = allUsers.filter((u) => u.role === 'staff').length;
    const onShift = todayLogs.filter((l) => l.status === 'checked-in').length;
    const completed = todayLogs.filter((l) => l.status === 'completed').length;
    const noShow = Math.max(staffCount - todayLogs.length, 0);

    document.getElementById('stat-total').textContent = staffCount;
    document.getElementById('stat-onshift').textContent = onShift;
    document.getElementById('stat-completed').textContent = completed;
    document.getElementById('stat-noshow').textContent = noShow;
  }

  document.getElementById('refresh-logs-btn').addEventListener('click', loadLogs);
  document.getElementById('clear-filter-btn').addEventListener('click', () => {
    document.getElementById('filter-date').value = '';
    document.getElementById('filter-user').value = '';
    loadLogs();
  });

  // default the date filter to today for convenience, but still show all-staff stats
  document.getElementById('filter-date').value = '';

  // ---- USERS ------------------------------------------------------------------
  async function loadUsers() {
    try {
      const data = await Api.request('/admin/users');
      allUsers = data.users;
      renderUsers();
      populateUserFilter();
    } catch (err) {
      document.getElementById('users-body').innerHTML = `<tr><td colspan="7" class="empty-state">${err.message}</td></tr>`;
    }
  }

  function renderUsers() {
    const body = document.getElementById('users-body');
    if (!allUsers.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty-state">No staff accounts yet. Add one above.</td></tr>';
      return;
    }
    body.innerHTML = allUsers.map((u) => `
      <tr>
        <td>${u.name}</td>
        <td>${u.email}</td>
        <td>${u.employeeId || '—'}</td>
        <td>${u.department || '—'}</td>
        <td>${u.role}</td>
        <td><span class="badge ${u.isActive ? 'active' : 'disabled'}">${u.isActive ? 'Active' : 'Disabled'}</span></td>
        <td><button class="btn-danger toggle-active" data-id="${u._id}" data-active="${u.isActive}">${u.isActive ? 'Disable' : 'Enable'}</button></td>
      </tr>`).join('');

    document.querySelectorAll('.toggle-active').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const isActive = btn.dataset.active === 'true';
        try {
          await Api.request(`/admin/users/${id}`, { method: 'PATCH', body: { isActive: !isActive } });
          loadUsers();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  }

  function populateUserFilter() {
    const sel = document.getElementById('filter-user');
    const current = sel.value;
    sel.innerHTML = '<option value="">All staff</option>' +
      allUsers.filter((u) => u.role === 'staff')
        .map((u) => `<option value="${u._id}">${u.name}</option>`).join('');
    sel.value = current;
  }

  document.getElementById('create-user-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('create-user-msg');
    msg.innerHTML = '';
    try {
      await Api.request('/admin/users', {
        method: 'POST',
        body: {
          name: document.getElementById('nu-name').value.trim(),
          email: document.getElementById('nu-email').value.trim(),
          password: document.getElementById('nu-password').value,
          employeeId: document.getElementById('nu-empid').value.trim(),
          department: document.getElementById('nu-dept').value.trim(),
        },
      });
      msg.innerHTML = '<div class="success-msg">Staff account created.</div>';
      e.target.reset();
      loadUsers();
    } catch (err) {
      msg.innerHTML = `<div class="error-msg">${err.message}</div>`;
    }
  });

  // ---- REPORTS ------------------------------------------------------------------
  function setupReportForm() {
    const monthSel = document.getElementById('report-month');
    const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    monthSel.innerHTML = months.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('');
    const now = new Date();
    monthSel.value = now.getMonth() + 1;
    document.getElementById('report-year').value = now.getFullYear();
  }
  setupReportForm();

  document.getElementById('download-report-btn').addEventListener('click', async () => {
    const month = document.getElementById('report-month').value;
    const year = document.getElementById('report-year').value;
    const msg = document.getElementById('report-msg');
    msg.innerHTML = '';
    try {
      const res = await fetch(`/api/admin/reports/monthly?month=${month}&year=${year}`, {
        headers: { Authorization: `Bearer ${Api.getToken()}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Could not generate report');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `attendance-report-${year}-${String(month).padStart(2, '0')}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      msg.innerHTML = `<div class="error-msg">${err.message}</div>`;
    }
  });

  // ---- boot -------------------------------------------------------------------
  async function boot() {
    await loadUsers();
    await loadLogs();
    refreshTimer = setInterval(loadLogs, 10000); // live logs, refreshed every 10s
  }
  boot();

  window.addEventListener('beforeunload', () => clearInterval(refreshTimer));
})();
