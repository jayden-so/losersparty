// ============ AUTH UTILITIES ============

// Check if user is logged in
function isAuthenticated() {
  const token = localStorage.getItem('token');
  if (!token) return false;
  
  // Our backend uses a simple base64 token format: username:timestamp
  // It doesn't have an expiration payload like a JWT, so we just check if it exists
  return true;
}

// Get auth token
function getToken() {
  return localStorage.getItem('token');
}

// Get current user
function getCurrentUser() {
  const user = localStorage.getItem('user');
  return user ? JSON.parse(user) : null;
}

// Logout
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/login';
}

// Redirect if not authenticated (for protected pages)
function requireAuth() {
  if (!isAuthenticated()) {
    window.location.href = '/login';
    return false;
  }
  return true;
}

// Redirect if already authenticated (for auth pages)
function redirectIfAuth() {
  if (isAuthenticated()) {
    window.location.href = '/dashboard';
    return true;
  }
  return false;
}

// API request helper
async function apiRequest(url, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  const response = await fetch(url, {
    ...options,
    headers
  });
  
  if (response.status === 401 || response.status === 403) {
    logout();
    return null;
  }
  
  return response;
}

// Toast notification system
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  const icons = {
    success: '<i class="fas fa-check-circle" style="color: var(--success);"></i>',
    error: '<i class="fas fa-exclamation-circle" style="color: var(--error);"></i>',
    warning: '<i class="fas fa-exclamation-triangle" style="color: var(--warning);"></i>',
    info: '<i class="fas fa-info-circle" style="color: var(--accent);"></i>'
  };
  
  toast.innerHTML = `${icons[type] || icons.info} <span>${message}</span>`;
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Check auth on page load for auth pages
if (window.location.pathname === '/login' || window.location.pathname === '/signup') {
  redirectIfAuth();
}
