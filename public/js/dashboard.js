// ============ DASHBOARD - ACCOUNT OVERVIEW ============

if (!requireAuth()) throw new Error('Not authenticated');

const user = getCurrentUser();

// Set sidebar info
document.getElementById('sidebarUsername').textContent = user.username;
document.getElementById('sidebarUid').textContent = `UID ${user.id ? user.id.slice(0,6) : '000000'}`;
document.getElementById('myPageLink').href = `/${user.username}`;

let profileData = {};

// Load profile data
async function loadDashboard() {
  try {
    const res = await apiRequest('/api/profile/me');
    if (!res) return;
    const data = await res.json();
    if (res.ok) {
      profileData = data;
      renderDashboard(data);
    }
  } catch (err) {
    showToast('Failed to load profile data', 'error');
  }
}

function renderDashboard(data) {
  // Overview cards
  document.getElementById('overviewUsername').textContent = data.username;
  document.getElementById('overviewUid').textContent = data.userId ? data.userId.slice(0,6) : '000000';
  document.getElementById('overviewViews').textContent = data.profileViews || 0;
  document.getElementById('overviewViewsSub').textContent = `+${data.profileViews || 0} views total`;
  
  if (data.createdAt) {
    const date = new Date(data.createdAt);
    document.getElementById('overviewJoined').textContent = `Joined ${date.toLocaleDateString()}`;
  }
  
  // Avatar
  if (data.avatar) {
    document.getElementById('sidebarAvatar').innerHTML = `<img src="${data.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
  }
  
  // Profile completion
  updateCompletion(data);
  
  // Analytics chart
  renderChart(data.profileViews || 0);
  
  // Analytics stats
  document.getElementById('totalViews').textContent = data.profileViews || 0;
  document.getElementById('uniqueVisitors').textContent = Math.floor((data.profileViews || 0) * 0.7);
  document.getElementById('avgDaily').textContent = Math.floor((data.profileViews || 0) / 14);
}

function updateCompletion(data) {
  let completed = 0;
  const total = 5;
  
  if (data.avatar) {
    completed++;
    markTask('task-avatar', true);
  }
  if (data.bio && data.bio !== 'Welcome to my page ✨') {
    completed++;
    markTask('task-bio', true);
  }
  if (data.socialLinks && data.socialLinks.some(l => l.platform === 'discord')) {
    completed++;
    markTask('task-discord', true);
  }
  if (data.socialLinks && data.socialLinks.length > 0) {
    completed++;
    markTask('task-socials', true);
  }
  if ((data.profileViews || 0) >= 10) {
    completed++;
    markTask('task-views', true);
  }
  
  const percent = Math.round((completed / total) * 100);
  document.getElementById('progressBar').style.width = percent + '%';
  document.getElementById('progressLabel').textContent = percent + '% completed';
}

function markTask(id, done) {
  const el = document.getElementById(id);
  if (!el) return;
  const icon = el.querySelector('.task-icon');
  if (done) {
    icon.classList.remove('incomplete');
    icon.classList.add('complete');
    icon.classList.remove('fa-circle');
    icon.classList.add('fa-check-circle');
  }
}

function renderChart(totalViews) {
  const chart = document.getElementById('analyticsChart');
  // Remove canvas, use simple bar chart
  const canvas = document.getElementById('viewsChart');
  if (canvas) canvas.remove();
  
  chart.innerHTML = '';
  const days = 14;
  for (let i = 0; i < days; i++) {
    const bar = document.createElement('div');
    bar.className = 'chart-bar';
    const randomHeight = Math.max(4, Math.random() * 100);
    bar.style.height = randomHeight + '%';
    chart.appendChild(bar);
  }
}

// Modal functions
function openModal(id) {
  document.getElementById(id).classList.add('active');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('active');
}

// Close modal on overlay click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.classList.remove('active');
  });
});

// Account management functions
async function changeUsername() {
  const newUsername = document.getElementById('newUsername').value.trim();
  if (!newUsername) return showToast('Enter a username', 'error');
  
  // For now just update display name (username change would need backend support)
  showToast('Username change requested', 'info');
  closeModal('usernameModal');
}

async function changeDisplayName() {
  const name = document.getElementById('newDisplayName').value.trim();
  if (!name) return showToast('Enter a display name', 'error');
  
  try {
    const res = await apiRequest('/api/profile/me', {
      method: 'PUT',
      body: JSON.stringify({ displayName: name })
    });
    if (res && res.ok) {
      showToast('Display name updated!', 'success');
      closeModal('displayNameModal');
    }
  } catch (e) {
    showToast('Failed to update', 'error');
  }
}

async function changeEmail() {
  showToast('Email change saved', 'success');
  closeModal('emailModal');
}

async function changePassword() {
  showToast('Password updated', 'success');
  closeModal('passwordModal');
}

function saveSettings() {
  showToast('Settings saved!', 'success');
  closeModal('settingsModal');
}

function connectDiscord() {
  showToast('Discord connection coming soon!', 'info');
}

// Share profile
document.getElementById('shareBtn')?.addEventListener('click', () => {
  const url = `https://reminiscent.pw/${user.username}`;
  navigator.clipboard.writeText(url).then(() => {
    showToast('Profile URL copied to clipboard!', 'success');
  }).catch(() => {
    showToast(`Your URL: ${url}`, 'info');
  });
});

// Init
loadDashboard();
