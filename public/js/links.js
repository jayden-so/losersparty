// ============ LINKS PAGE ============

if (!requireAuth()) throw new Error('Not authenticated');

const user = getCurrentUser();
let profileData = {};

document.getElementById('sidebarUsername').textContent = user.username;
document.getElementById('sidebarUid').textContent = `UID ${user.id ? user.id.slice(0,6) : '000000'}`;

const socialPlatforms = [
  { id: 'discord', name: 'Discord', icon: 'fab fa-discord', placeholder: 'Discord invite or username#0000' },
  { id: 'twitter', name: 'Twitter/X', icon: 'fab fa-twitter', placeholder: 'https://twitter.com/username' },
  { id: 'instagram', name: 'Instagram', icon: 'fab fa-instagram', placeholder: 'https://instagram.com/username' },
  { id: 'youtube', name: 'YouTube', icon: 'fab fa-youtube', placeholder: 'https://youtube.com/@channel' },
  { id: 'tiktok', name: 'TikTok', icon: 'fab fa-tiktok', placeholder: 'https://tiktok.com/@username' },
  { id: 'spotify', name: 'Spotify', icon: 'fab fa-spotify', placeholder: 'https://open.spotify.com/user/...' },
  { id: 'github', name: 'GitHub', icon: 'fab fa-github', placeholder: 'https://github.com/username' },
  { id: 'twitch', name: 'Twitch', icon: 'fab fa-twitch', placeholder: 'https://twitch.tv/username' },
  { id: 'steam', name: 'Steam', icon: 'fab fa-steam', placeholder: 'https://steamcommunity.com/id/...' },
  { id: 'snapchat', name: 'Snapchat', icon: 'fab fa-snapchat', placeholder: 'Snapchat username' },
  { id: 'telegram', name: 'Telegram', icon: 'fab fa-telegram', placeholder: 'https://t.me/username' },
  { id: 'reddit', name: 'Reddit', icon: 'fab fa-reddit', placeholder: 'https://reddit.com/u/username' },
  { id: 'linkedin', name: 'LinkedIn', icon: 'fab fa-linkedin', placeholder: 'https://linkedin.com/in/...' },
  { id: 'soundcloud', name: 'SoundCloud', icon: 'fab fa-soundcloud', placeholder: 'https://soundcloud.com/...' },
  { id: 'kick', name: 'Kick', icon: 'fas fa-play-circle', placeholder: 'https://kick.com/username' },
  { id: 'website', name: 'Website', icon: 'fas fa-globe', placeholder: 'https://yourwebsite.com' },
  { id: 'email', name: 'Email', icon: 'fas fa-envelope', placeholder: 'your@email.com' }
];

// Load
async function loadLinks() {
  try {
    const res = await apiRequest('/api/profile/me');
    if (!res) return;
    const data = await res.json();
    if (res.ok) {
      profileData = data;
      renderSocialLinks(data.socialLinks || []);
      renderCustomLinks(data.customLinks || []);
    }
  } catch (err) {
    showToast('Failed to load links', 'error');
  }
}

function renderSocialLinks(links) {
  const container = document.getElementById('socialLinksContainer');
  container.innerHTML = '';
  links.forEach(link => addSocialLink(link.platform, link.url));
}

function renderCustomLinks(links) {
  const container = document.getElementById('customLinksContainer');
  container.innerHTML = '';
  links.forEach(link => addCustomLink(link.title, link.url, link.icon));
}

function addSocialLink(platform = '', url = '') {
  const container = document.getElementById('socialLinksContainer');
  const item = document.createElement('div');
  item.className = 'link-editor-item';
  
  let options = '<option value="">Select platform...</option>';
  socialPlatforms.forEach(p => {
    options += `<option value="${p.id}" ${platform === p.id ? 'selected' : ''}>${p.name}</option>`;
  });
  
  const selected = socialPlatforms.find(p => p.id === platform);
  const ph = selected ? selected.placeholder : 'Enter URL or username';
  
  item.innerHTML = `
    <div class="link-item-header">
      <select class="input-field social-select" onchange="updatePlaceholder(this)">${options}</select>
      <button class="btn-icon remove" onclick="this.closest('.link-editor-item').remove()">
        <i class="fas fa-trash"></i>
      </button>
    </div>
    <input type="text" class="input-field social-url" value="${url}" placeholder="${ph}">
  `;
  container.appendChild(item);
}

function addCustomLink(title = '', url = '', icon = 'fas fa-link') {
  const container = document.getElementById('customLinksContainer');
  const item = document.createElement('div');
  item.className = 'link-editor-item';
  
  item.innerHTML = `
    <div class="link-item-header">
      <input type="text" class="input-field custom-title" value="${title}" placeholder="Link title (e.g. My Portfolio)">
      <button class="btn-icon remove" onclick="this.closest('.link-editor-item').remove()">
        <i class="fas fa-trash"></i>
      </button>
    </div>
    <input type="text" class="input-field custom-url" value="${url}" placeholder="https://example.com">
    <input type="text" class="input-field custom-icon" value="${icon}" placeholder="Icon class (e.g. fas fa-star)">
  `;
  container.appendChild(item);
}

function updatePlaceholder(select) {
  const platform = socialPlatforms.find(p => p.id === select.value);
  const input = select.closest('.link-editor-item').querySelector('.social-url');
  input.placeholder = platform ? platform.placeholder : 'Enter URL or username';
}

async function saveLinks() {
  const socialLinks = [];
  document.querySelectorAll('#socialLinksContainer .link-editor-item').forEach(item => {
    const platform = item.querySelector('.social-select').value;
    const url = item.querySelector('.social-url').value;
    if (platform && url) socialLinks.push({ platform, url });
  });
  
  const customLinks = [];
  document.querySelectorAll('#customLinksContainer .link-editor-item').forEach(item => {
    const title = item.querySelector('.custom-title').value;
    const url = item.querySelector('.custom-url').value;
    const icon = item.querySelector('.custom-icon').value || 'fas fa-link';
    if (title && url) customLinks.push({ title, url, icon });
  });
  
  try {
    const res = await apiRequest('/api/profile/me', {
      method: 'PUT',
      body: JSON.stringify({ socialLinks, customLinks })
    });
    
    if (res && res.ok) {
      showToast('Links saved!', 'success');
    } else {
      showToast('Failed to save', 'error');
    }
  } catch (err) {
    showToast('Connection error', 'error');
  }
}

// Init
loadLinks();
