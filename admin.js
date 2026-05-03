const TOKEN_KEY = 'losers_party_admin';
const tokenInput = document.getElementById('admin-token');
const statusEl = document.getElementById('admin-status');
const form = document.getElementById('admin-form');
const loginForm = document.getElementById('admin-login');

function setStatus(message, ok = false) {
  statusEl.textContent = message;
  statusEl.className = ok ? 'ok' : 'err';
}

function currentToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = currentToken();
  if (token) headers.set('x-admin-token', token);
  return fetch(url, { ...options, headers });
}

function toggleUnlocked() {
  const unlocked = !!currentToken();
  form.style.display = unlocked ? 'grid' : 'none';
  loginForm.style.display = unlocked ? 'none' : 'grid';
}

document.getElementById('admin-token-save').onclick = async () => {
  localStorage.setItem(TOKEN_KEY, tokenInput.value.trim());
  toggleUnlocked();
  setStatus('unlocked', true);
};

form.addEventListener('submit', async e => {
  e.preventDefault();
  const data = new FormData(form);
  const res = await apiFetch('/api/admin/members', { method: 'POST', body: data });
  if (!res.ok) {
    setStatus('failed to add member');
    return;
  }
  form.reset();
  setStatus('member added', true);
});

toggleUnlocked();