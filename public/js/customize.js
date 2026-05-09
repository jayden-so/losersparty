// ============ CUSTOMIZE PAGE ============

if (!requireAuth()) throw new Error('Not authenticated');

const user = getCurrentUser();
let profileData = {};

// Set sidebar info
document.getElementById('sidebarUsername').textContent = user.username;
document.getElementById('sidebarUid').textContent = `UID ${user.id ? user.id.slice(0,6) : '000000'}`;
document.getElementById('myPageLink').href = `/${user.username}`;

// Load profile
async function loadCustomize() {
  try {
    const res = await apiRequest('/api/profile/me');
    if (!res) return;
    const data = await res.json();
    if (res.ok) {
      profileData = data;
      populateCustomize(data);
    }
  } catch (err) {
    showToast('Failed to load profile', 'error');
  }
}

function populateCustomize(data) {
  // General
  document.getElementById('profileDescription').value = data.bio || '';
  document.getElementById('profileLocation').value = data.location || '';
  document.getElementById('songTitle').value = data.musicTitle || '';
  if (data.profileStyle) document.getElementById('profileStyle').value = data.profileStyle;
  
  // Opacity & Blur
  if (data.profileOpacity !== undefined) document.getElementById('profileOpacity').value = data.profileOpacity;
  if (data.profileBlur !== undefined) document.getElementById('profileBlur').value = data.profileBlur;
  if (data.audioVolume !== undefined) document.getElementById('audioVolume').value = data.audioVolume;
  
  // Effects
  if (data.bgEffect) document.getElementById('bgEffect').value = data.bgEffect;
  if (data.usernameEffect) document.getElementById('usernameEffect').value = data.usernameEffect;
  if (data.discordPresence) document.getElementById('discordPresence').value = data.discordPresence;
  
  // Colors
  const colors = ['accentColor', 'primaryColor', 'textColor', 'secondaryColor', 'backgroundColor', 'iconColor'];
  colors.forEach(c => {
    if (data[c]) {
      const el = document.getElementById(c);
      const hex = document.getElementById(c + 'Hex');
      if (el) el.value = data[c];
      if (hex) hex.value = data[c];
    }
  });
  
  // Toggles
  if (data.settings) {
    const toggles = [
      'monochromeIcons', 'animatedTitle', 'swapColors', 'volumeControl', 
      'useDiscordAvatar', 'discordDecoration', 'showBadges', 
      ['showViewsToggle', 'showViews'], 'showLocation', 'autoplayMusic', 
      'cursorTrail', 'profileBorder'
    ];
    toggles.forEach(t => {
      const id = Array.isArray(t) ? t[0] : t;
      const key = Array.isArray(t) ? t[1] : t;
      const el = document.getElementById(id);
      if (el && data.settings[key] !== undefined) el.checked = data.settings[key];
    });
  }
  
  // Glow settings
  if (data.glowSettings) {
    ['username', 'socials', 'badges'].forEach(g => {
      const btn = document.getElementById('glow' + g.charAt(0).toUpperCase() + g.slice(1));
      if (btn) {
        if (data.glowSettings[g]) btn.classList.add('active');
        else btn.classList.remove('active');
      }
    });
  }
  
  // Show uploaded assets previews
  if (data.backgroundImage) {
    const isVideo = data.backgroundImage.endsWith('.mp4') || data.backgroundImage.endsWith('.webm') || data.backgroundImage.includes('video');
    showUploadPreview('bgPreview', data.backgroundImage, isVideo ? 'video' : 'image');
  }
  if (data.avatar) showUploadPreview('avatarPreview', data.avatar, 'image');
  if (data.musicUrl) showUploadPreview('audioPreview', data.musicUrl, 'audio');
  if (data.customCursor) showUploadPreview('cursorPreview', data.customCursor, 'image');
}

// ============ FILE UPLOADS ============
['bg', 'audio', 'avatar', 'cursor'].forEach(type => {
  const input = document.getElementById(type + 'FileInput');
  if (input) {
    const fieldMap = { bg: 'backgroundImage', audio: 'musicUrl', avatar: 'avatar', cursor: 'customCursor' };
    input.addEventListener('change', (e) => uploadFile(e, type + 'Preview', fieldMap[type]));
  }
});

async function uploadFile(event, previewId, field) {
  const file = event.target.files[0];
  if (!file) return;
  
  // Max size check (5MB for safety)
  if (file.size > 5 * 1024 * 1024) {
    showToast('File too large (Max 5MB)', 'error');
    return;
  }

  try {
    showToast('Uploading...', 'info');
    
    // We'll use Base64 upload as it's more reliable across different server environments
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 
            'Authorization': `Bearer ${getToken()}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            file: reader.result,
            name: file.name,
            type: file.type
          })
        });
        
        const data = await res.json();
        if (res.ok) {
          profileData[field] = data.url;
          let type = 'image';
          if (file.type.startsWith('audio')) type = 'audio';
          else if (file.type.startsWith('video')) type = 'video';
          
          showUploadPreview(previewId, data.url, type);
          showToast('File uploaded!', 'success');
        } else {
          showToast(data.error || 'Upload failed', 'error');
        }
      } catch (err) {
        showToast('Connection error', 'error');
      }
    };
    reader.onerror = () => showToast('File read error', 'error');
    reader.readAsDataURL(file);
    
  } catch (err) {
    showToast('Upload failed', 'error');
  }
}

function showUploadPreview(previewId, url, type) {
  const preview = document.getElementById(previewId);
  if (!preview) return;
  
  if (type === 'image') {
    preview.innerHTML = `<img src="${url}" style="width:100%; height:100%; object-fit:cover; border-radius:8px;">`;
  } else if (type === 'video') {
    preview.innerHTML = `<video src="${url}" muted autoplay loop style="width:100%; height:100%; object-fit:cover; border-radius:8px;"></video>`;
  } else if (type === 'audio') {
    preview.innerHTML = `<div class="audio-indicator" style="height:100%; display:flex; align-items:center; justify-content:center; flex-direction:column; gap:5px; font-size:12px;"><i class="fas fa-music"></i> Audio OK</div>`;
  }
  preview.classList.add('active');
}

// ============ COLOR SYNC ============
['accentColor', 'primaryColor', 'textColor', 'secondaryColor', 'backgroundColor', 'iconColor'].forEach(id => {
  const p = document.getElementById(id);
  const h = document.getElementById(id + 'Hex');
  if (p && h) {
    p.addEventListener('input', (e) => { h.value = e.target.value; });
    h.addEventListener('input', (e) => {
      const val = e.target.value;
      if (/^#[0-9A-Fa-f]{6}$/.test(val)) p.value = val;
    });
  }
});

function toggleGlow(btn) {
  btn.classList.toggle('active');
}

let gradientEnabled = true;
function toggleProfileGradient() {
  gradientEnabled = !gradientEnabled;
  const btn = document.getElementById('disableGradientBtn');
  if (btn) {
    btn.textContent = gradientEnabled ? 'Disable Profile Gradient' : 'Enable Profile Gradient';
    btn.classList.toggle('btn-primary');
    btn.classList.toggle('btn-secondary');
  }
}

// ============ SAVE ALL ============
async function saveAllCustomization() {
  const updateData = {
    profileStyle: document.getElementById('profileStyle').value,
    bio: document.getElementById('profileDescription').value,
    location: document.getElementById('profileLocation').value,
    musicTitle: document.getElementById('songTitle').value,
    profileOpacity: parseInt(document.getElementById('profileOpacity').value),
    profileBlur: parseInt(document.getElementById('profileBlur').value),
    audioVolume: parseInt(document.getElementById('audioVolume').value),
    bgEffect: document.getElementById('bgEffect').value,
    usernameEffect: document.getElementById('usernameEffect').value,
    discordPresence: document.getElementById('discordPresence').value,
    accentColor: document.getElementById('accentColor').value,
    textColor: document.getElementById('textColor').value,
    backgroundColor: document.getElementById('backgroundColor').value,
    primaryColor: document.getElementById('primaryColor').value,
    secondaryColor: document.getElementById('secondaryColor').value,
    iconColor: document.getElementById('iconColor').value,
    backgroundImage: profileData.backgroundImage || '',
    avatar: profileData.avatar || '',
    musicUrl: profileData.musicUrl || '',
    customCursor: profileData.customCursor || '',
    gradientEnabled: gradientEnabled,
    glowSettings: {
      username: document.getElementById('glowUsername').classList.contains('active'),
      socials: document.getElementById('glowSocials').classList.contains('active'),
      badges: document.getElementById('glowBadges').classList.contains('active')
    },
    settings: {
      monochromeIcons: document.getElementById('monochromeIcons').checked,
      animatedTitle: document.getElementById('animatedTitle').checked,
      swapColors: document.getElementById('swapColors').checked,
      volumeControl: document.getElementById('volumeControl').checked,
      useDiscordAvatar: document.getElementById('useDiscordAvatar').checked,
      discordDecoration: document.getElementById('discordDecoration').checked,
      showBadges: document.getElementById('showBadges').checked,
      showViews: document.getElementById('showViewsToggle').checked,
      showLocation: document.getElementById('showLocation').checked,
      autoplayMusic: document.getElementById('autoplayMusic').checked,
      cursorTrail: document.getElementById('cursorTrail').checked,
      profileBorder: document.getElementById('profileBorder').checked
    }
  };
  
  try {
    const res = await apiRequest('/api/profile/me', {
      method: 'PUT',
      body: JSON.stringify(updateData)
    });
    if (!res) return;
    const data = await res.json();
    if (res.ok) {
      profileData = data.profile;
      showToast('All changes saved!', 'success');
    } else {
      showToast(data.error || 'Save failed', 'error');
    }
  } catch (err) {
    showToast('Connection error', 'error');
  }
}

loadCustomize();
