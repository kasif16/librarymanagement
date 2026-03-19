const API_URL = 'http://localhost:5000/api';

function switchTab(role, btn) {
  document.getElementById('admin-form').style.display   = role === 'admin'   ? '' : 'none';
  document.getElementById('student-form').style.display = role === 'student' ? '' : 'none';
  document.querySelectorAll('.tab-group button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  // clear any visible errors when switching tabs
  ['admin-error', 'student-error'].forEach(id => {
    const el = document.getElementById(id);
    el.style.display = 'none';
    el.className = 'alert error';
  });
}

async function handleLogin(e, role) {
  e.preventDefault();
  const userId   = document.getElementById(`${role}-user`).value.trim();
  const password = document.getElementById(`${role}-pass`).value.trim();
  const errorEl  = document.getElementById(`${role}-error`);
  errorEl.style.display = 'none';

  try {
    const res  = await fetch(`${API_URL}/auth/login`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ userId, password }),
    });
    const data = await res.json();

    if (!res.ok) {
      errorEl.textContent      = data.message || 'Invalid credentials.';
      errorEl.style.display    = 'block';
      errorEl.className        = 'alert error show';
      return;
    }

    if (data.user.role !== role) {
      errorEl.textContent      = `This account is not a ${role}. Please use the correct login tab.`;
      errorEl.style.display    = 'block';
      errorEl.className        = 'alert error show';
      return;
    }

    sessionStorage.setItem('token', data.token);
    sessionStorage.setItem('role',  data.user.role);
    sessionStorage.setItem('user',  data.user.userId);
    sessionStorage.setItem('name',  data.user.name);
    sessionStorage.setItem('mongoId', data.user.id);

    window.location.href = role === 'admin' ? 'admin-dashboard.html' : 'student-dashboard.html';

  } catch {
    errorEl.textContent   = 'Cannot connect to server. Make sure the backend is running.';
    errorEl.style.display = 'block';
    errorEl.className     = 'alert error show';
  }
}
