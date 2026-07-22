(function () {
  const user = Api.requireAuth('staff');
  if (!user) return;

  document.getElementById('who-label').textContent = `${user.name} · ${user.employeeId || user.email}`;
  document.getElementById('logout-btn').addEventListener('click', Api.logout);

  const els = {
    statusPill: document.getElementById('status-pill'),
    statusText: document.getElementById('status-text'),
    clock: document.getElementById('live-clock'),
    date: document.getElementById('live-date'),
    checkinValue: document.getElementById('checkin-value'),
    checkoutValue: document.getElementById('checkout-value'),
    checkinThumb: document.getElementById('checkin-thumb'),
    checkoutThumb: document.getElementById('checkout-thumb'),
    checkinBtn: document.getElementById('checkin-btn'),
    checkoutBtn: document.getElementById('checkout-btn'),
    video: document.getElementById('camera-preview'),
    canvas: document.getElementById('capture-canvas'),
    captureControls: document.getElementById('capture-controls'),
    snapBtn: document.getElementById('snap-btn'),
    cancelCamBtn: document.getElementById('cancel-cam-btn'),
    msg: document.getElementById('msg'),
    historyBody: document.getElementById('history-body'),
  };

  let stream = null;
  let pendingType = null; // 'checkin' | 'checkout'
  let todayRecord = null;

  // ---- live clock ----------------------------------------------------
  function tick() {
    const now = new Date();
    els.clock.textContent = now.toLocaleTimeString();
    els.date.textContent = now.toLocaleDateString(undefined, {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });
  }
  tick();
  setInterval(tick, 1000);

  // ---- render today's status -----------------------------------------
  function renderStatus() {
    if (!todayRecord) {
      els.statusPill.classList.remove('live');
      els.statusText.textContent = 'Not checked in yet';
      els.checkinValue.textContent = 'Not yet';
      els.checkinValue.classList.add('pending');
      els.checkoutValue.textContent = 'Not yet';
      els.checkoutValue.classList.add('pending');
      els.checkinThumb.classList.add('hidden');
      els.checkoutThumb.classList.add('hidden');
      els.checkinBtn.disabled = false;
      els.checkoutBtn.disabled = true;
      return;
    }

    if (todayRecord.checkIn) {
      els.checkinValue.textContent = new Date(todayRecord.checkIn.time).toLocaleTimeString();
      els.checkinValue.classList.remove('pending');
      els.checkinThumb.src = '/uploads/' + todayRecord.checkIn.image;
      els.checkinThumb.classList.remove('hidden');
    }

    if (todayRecord.status === 'completed') {
      els.statusPill.classList.remove('live');
      els.statusText.textContent = 'Shift complete';
      els.checkoutValue.textContent = new Date(todayRecord.checkOut.time).toLocaleTimeString();
      els.checkoutValue.classList.remove('pending');
      els.checkoutThumb.src = '/uploads/' + todayRecord.checkOut.image;
      els.checkoutThumb.classList.remove('hidden');
      els.checkinBtn.disabled = true;
      els.checkoutBtn.disabled = true;
    } else {
      els.statusPill.classList.add('live');
      els.statusText.textContent = 'On shift';
      els.checkinBtn.disabled = true;
      els.checkoutBtn.disabled = false;
    }
  }

  async function loadToday() {
    try {
      const data = await Api.request('/attendance/today');
      todayRecord = data.record;
      renderStatus();
    } catch (err) {
      showMsg(err.message, 'error');
    }
  }

  async function loadHistory() {
    try {
      const data = await Api.request('/attendance/history');
      if (!data.records.length) {
        els.historyBody.innerHTML = '<tr><td colspan="4" class="empty-state">No shifts recorded yet.</td></tr>';
        return;
      }
      els.historyBody.innerHTML = data.records
        .map((r) => `
          <tr>
            <td>${r.date}</td>
            <td>${r.checkIn ? new Date(r.checkIn.time).toLocaleTimeString() : '—'}</td>
            <td>${r.checkOut ? new Date(r.checkOut.time).toLocaleTimeString() : '—'}</td>
            <td><span class="badge ${r.status}">${r.status === 'completed' ? 'Completed' : 'On shift'}</span></td>
          </tr>`)
        .join('');
    } catch (err) {
      els.historyBody.innerHTML = `<tr><td colspan="4" class="empty-state">${err.message}</td></tr>`;
    }
  }

  function showMsg(text, type) {
    els.msg.innerHTML = `<div class="${type === 'error' ? 'error-msg' : 'success-msg'}">${text}</div>`;
  }

  // ---- camera flow -----------------------------------------------------
  async function openCamera(type) {
    pendingType = type;
    els.msg.innerHTML = '';
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' }, // front camera, for identity confirmation
        audio: false,
      });
      els.video.srcObject = stream;
      els.video.classList.remove('hidden');
      els.captureControls.classList.remove('hidden');
      els.checkinBtn.classList.add('hidden');
      els.checkoutBtn.classList.add('hidden');
    } catch (err) {
      showMsg('Could not access camera: ' + err.message + '. Check your browser camera permission.', 'error');
    }
  }

  function closeCamera() {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    els.video.classList.add('hidden');
    els.captureControls.classList.add('hidden');
    els.checkinBtn.classList.remove('hidden');
    els.checkoutBtn.classList.remove('hidden');
  }

  function getLocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        return reject(new Error('Geolocation is not supported by this browser'));
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve(pos.coords),
        (err) => reject(new Error('Location permission is required: ' + err.message)),
        { enableHighAccuracy: true, timeout: 15000 }
      );
    });
  }

  els.snapBtn.addEventListener('click', async () => {
    els.snapBtn.disabled = true;
    els.snapBtn.textContent = 'Getting location…';
    try {
      const coords = await getLocation();

      const canvas = els.canvas;
      canvas.width = els.video.videoWidth;
      canvas.height = els.video.videoHeight;
      canvas.getContext('2d').drawImage(els.video, 0, 0);

      canvas.toBlob(async (blob) => {
        await submitPunch(pendingType, blob, coords);
      }, 'image/jpeg', 0.85);
    } catch (err) {
      showMsg(err.message, 'error');
      els.snapBtn.disabled = false;
      els.snapBtn.textContent = '📸 Capture photo';
    }
  });

  els.cancelCamBtn.addEventListener('click', () => {
    closeCamera();
    els.snapBtn.disabled = false;
    els.snapBtn.textContent = '📸 Capture photo';
  });

  async function submitPunch(type, blob, coords) {
    const form = new FormData();
    form.append('image', blob, `${type}.jpg`);
    form.append('type', type);
    form.append('latitude', coords.latitude);
    form.append('longitude', coords.longitude);
    if (coords.accuracy) form.append('accuracy', coords.accuracy);

    try {
      const endpoint = type === 'checkin' ? '/attendance/checkin' : '/attendance/checkout';
      const data = await Api.request(endpoint, { method: 'POST', body: form, isForm: true });
      showMsg(data.message, 'success');
      todayRecord = data.record;
      renderStatus();
      loadHistory();
    } catch (err) {
      showMsg(err.message, 'error');
    } finally {
      closeCamera();
      els.snapBtn.disabled = false;
      els.snapBtn.textContent = '📸 Capture photo';
    }
  }

  els.checkinBtn.addEventListener('click', () => openCamera('checkin'));
  els.checkoutBtn.addEventListener('click', () => openCamera('checkout'));

  loadToday();
  loadHistory();
})();
