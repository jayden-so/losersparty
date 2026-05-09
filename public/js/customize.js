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
  
  // Opacity & Blur
  if (data.profileOpacity !== undefined) document.getElementById('profileOpacity').value = data.profileOpacity;
  if (data.profileBlur !== undefined) document.getElementById('profileBlur').value = data.profileBlur;
  if (data.audioVolume !== undefined) document.getElementById('audioVolume').value = data.audioVolume;
  
  // Effects
  if (data.bgEffect) document.getElementById('bgEffect').value = data.bgEffect;
  if (data.usernameEffect) document.getElementById('usernameEffect').value = data.usernameEffect;
  if (data.discordPresence) document.getElementById('discordPresence').value = data.discordPresence;
  
  // Colors
  if (data.accentColor) {
    document.getElementById('accentColor').value = data.accentColor;
    document.getElementById('accentColorHex').value = data.accentColor;
  }
  if (data.textColor) {
    document.getElementById('textColor').value = data.textColor;
    document.getElementById('textColorHex').value = data.textColor;
  }
  if (data.backgroundColor) {
    document.getElementById('backgroundColor').value = data.backgroundColor;
    document.getElementById('backgroundColorHex').value = data.backgroundColor;
  }
  if (data.primaryColor) {
    document.getElementById('primaryColor').value = data.primaryColor;
    document.getElementById('primaryColorHex').value = data.primaryColor;
  }
  if (data.secondaryColor) {
    document.getElementById('secondaryColor').value = data.secondaryColor;
    document.getElementById('secondaryColorHex').value = data.secondaryColor;
  }
  if (data.iconColor) {
    document.getElementById('iconColor').value = data.iconColor;
    document.getElementById('iconColorHex').value = data.iconColor;
  }
  
  // Toggles
  if (data.settings) {
    if (data.settings.monochromeIcons !== undefined) document.getElementById('monochromeIcons').checked = data.settings.monochromeIcons;
    if (data.settings.animatedTitle !== undefined) document.getElementById('animatedTitle').checked = data.settings.animatedTitle;
    if (data.settings.swapColors !== undefined) document.getElementById('swapColors').checked = data.settings.swapColors;
    if (data.settings.volumeControl !== undefined) document.getElementById('volumeControl').checked = data.settings.volumeControl;
    if (data.settings.useDiscordAvatar !== undefined) document.getElementById('useDiscordAvatar').checked = data.settings.useDiscordAvatar;
    if (data.settings.discordDecoration !== undefined) document.getElementById('discordDecoration').checked = data.settings.discordDecoration;
    if (data.settings.showBadges !== undefined) document.getElementById('showBadges').checked = data.settings.showBadges;
    if (data.settings.showViews !== undefined) document.getElementById('showViewsToggle').checked = data.settings.showViews;
    if (data.settings.showLocation !== undefined) document.getElementById('showLocation').checked = data.settings.showLocation;
    if (data.settings.autoplayMusic !== undefined) document.getElementById('autoplayMusic').checked = data.settings.autoplayMusic;
    if (data.settings.cursorTrail !== undefined) document.getElementById('cursorTrail').checked = data.settings.cursorTrail;
    if (data.settings.profileBorder !== undefined) document.getElementById('profileBorder').checked = data.settings.profileBorder;
  }
  
  // Glow settings
  if (data.glowSettings) {
    if (data.glowSettings.username) document.getElementById('glowUsername').classList.add('active');
    else document.getElementById('glowUsername').classList.remove('active');
    
    if (data.glowSettings.socials) document.getElementById('glowSocials').classList.add('active');
    else document.getElementById('glowSocials').classList.remove('active');
    
    if (data.glowSettings.badges) document.getElementById('glowBadges').classList.add('active');
    else document.getElementById('glowBadges').classList.remove('active');
  }
  
  // Show uploaded assets previews
  if (data.backgroundImage) {
    const isVideo = data.backgroundImage.endsWith('.mp4') || data.backgroundImage.endsWith('.webm');
    showUploadPreview('bgPreview', data.backgroundImage, isVideo ? 'video' : 'image');
  }
  if (data.avatar) {
    showUploadPreview('avatarPreview', data.avatar, 'image');
  }
  if (data.musicUrl) {
    showUploadPreview('audioPreview', data.musicUrl, 'audio');
  }
}

// ============ FILE UPLOADS ============
document.getElementById('bgFileInput').addEventListener('change', (e) => uploadFile(e, 'bgPreview', 'backgroundImage'));
document.getElementById('audioFileInput').addEventListener('change', (e) => uploadFile(e, 'audioPreview', 'musicUrl'));
document.getElementById('avatarFileInput').addEventListener('change', (e) => uploadFile(e, 'avatarPreview', 'avatar'));
document.getElementById('cursorFileInput').addEventListener('change', (e) => uploadFile(e, 'cursorPreview', 'customCursor'));

async function uploadFile(event, previewId, field) {
  const file = event.target.files[0];
  if (!file) return;
  
  const formData = new FormData();
  formData.append('file', file);
  
  try {
    showToast('Uploading...', 'info');
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${getToken()}` },
      body: formData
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
    console.error(err);
    showToast('Upload failed', 'error');
  }
}

function showUploadPreview(previewId, url, type) {
  const preview = document.getElementById(previewId);
  if (!preview) return;
  
  if (type === 'image') {
    preview.innerHTML = `<img src="${url}" alt="Preview">`;
  } else if (type === 'video') {
    preview.innerHTML = `<video src="${url}" muted autoplay loop style="width:100%; height:100%; object-fit:cover; border-radius:8px;"></video>`;
  } else if (type === 'audio') {
    preview.innerHTML = `<div class="audio-indicator"><i class="fas fa-music"></i> Audio uploaded</div>`;
  }
  preview.classList.add('active');
}

// ============ COLOR SYNC ============
const colorPairs = [
  ['accentColor', 'accentColorHex'],
  ['primaryColor', 'primaryColorHex'],
  ['textColor', 'textColorHex'],
  ['secondaryColor', 'secondaryColorHex'],
  ['backgroundColor', 'backgroundColorHex'],
  ['iconColor', 'iconColorHex']
];

colorPairs.forEach(([picker, hex]) => {
  const p = document.getElementById(picker);
  const h = document.getElementById(hex);
  if (p && h) {
    p.addEventListener('input', (e) => { h.value = e.target.value; });
    h.addEventListener('input', (e) => {
      const val = e.target.value;
      if (/^#[0-9A-Fa-f]{6}$/.test(val)) { p.value = val; }
    });
  }
});

// ============ GLOW TOGGLES ============
function toggleGlow(btn) {
  btn.classList.toggle('active');
}

// ============ GRADIENT TOGGLE ============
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

// Init
loadCustomize();
