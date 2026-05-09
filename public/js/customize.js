// public/js/customize.js

requireAuth();

let profileData = {};

async function loadProfile() {
  try {
    const response = await apiRequest('/api/profile/me');
    if (!response || !response.ok) return;
    const data = await response.json();
    profileData = data;

    document.getElementById('profileDescription').value = data.bio || '';
    document.getElementById('profileLocation').value = data.location || '';
    document.getElementById('songTitle').value = data.songTitle || '';
    document.getElementById('usernameEffect').value = data.usernameEffect || 'none';
    document.getElementById('accentColor').value = data.accentColor || '#f59e0b';
    document.getElementById('backgroundColor').value = data.backgroundColor || '#0a0a0f';

    if (data.background)  showUploadPreview('bgPreview',     data.background, 'image');
    if (data.avatar)      showUploadPreview('avatarPreview', data.avatar,      'image');
    if (data.songUrl)     showUploadPreview('audioPreview',  data.songUrl,     'audio');
    if (data.cursor)      showUploadPreview('cursorPreview', data.cursor,      'image');
  } catch (err) {
    console.error(err);
    toast('Failed loading profile', 'error');
  }
}

function showUploadPreview(previewId, url, type) {
  const preview = document.getElementById(previewId);
  if (!preview) return;
  if (type === 'image') {
    preview.innerHTML = `<img src="${url}" style="width:100%;height:140px;object-fit:cover;border-radius:12px;">`;
  } else if (type === 'audio') {
    preview.innerHTML = `<audio controls style="width:100%;"><source src="${url}"></audio>`;
  } else if (type === 'video') {
    preview.innerHTML = `<video controls style="width:100%;border-radius:12px;"><source src="${url}"></video>`;
  }
}

// Promisified FileReader — cleaner and avoids nested callback issues
function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

async function uploadFile(event, previewId, field) {
  const file = event.target.files[0];
  if (!file) return;

  const MAX_SIZE = 8 * 1024 * 1024; // 8MB
  if (file.size > MAX_SIZE) {
    toast('8MB max file size', 'error');
    event.target.value = ''; // reset input
    return;
  }

  toast('Uploading...', 'info');

  try {
    const base64 = await readFileAsDataURL(file);

    const response = await fetch('/api/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${getToken()}`
      },
      body: JSON.stringify({ file: base64, name: file.name })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Upload failed');
    }

    // Update profileData so Save picks it up
    profileData[field] = data.url;

    // Only update DOM if the element still exists (user might have navigated)
    const previewEl = document.getElementById(previewId);
    if (previewEl) {
      const type = file.type.startsWith('audio') ? 'audio'
                 : file.type.startsWith('video') ? 'video'
                 : 'image';
      showUploadPreview(previewId, data.url, type);
    }

    toast('Upload successful', 'success');
  } catch (err) {
    console.error(err);
    toast(err.message || 'Upload failed', 'error');
  } finally {
    // Always reset the file input so the same file can be re-uploaded if needed
    event.target.value = '';
  }
}

async function saveAllCustomization() {
  try {
    profileData.bio             = document.getElementById('profileDescription').value;
    profileData.location        = document.getElementById('profileLocation').value;
    profileData.songTitle       = document.getElementById('songTitle').value;
    profileData.usernameEffect  = document.getElementById('usernameEffect').value;
    profileData.accentColor     = document.getElementById('accentColor').value;
    profileData.backgroundColor = document.getElementById('backgroundColor').value;

    const response = await apiRequest('/api/profile/me', {
      method: 'PUT',
      body: JSON.stringify(profileData)
    });

    if (!response) return;
    const data = await response.json();

    if (!response.ok) throw new Error(data.error || 'Save failed');

    toast('Saved successfully', 'success');
  } catch (err) {
    console.error(err);
    toast(err.message || 'Failed saving profile', 'error');
  }
}

// Glow toggle helper
function toggleGlow(part) {
  const btn = document.getElementById('glow' + part.charAt(0).toUpperCase() + part.slice(1));
  if (!btn) return;
  btn.classList.toggle('active');
  if (!profileData.glowSettings) profileData.glowSettings = {};
  profileData.glowSettings[part] = btn.classList.contains('active');
}

// Wire up file inputs
document.getElementById('bgFileInput').addEventListener('change',     e => uploadFile(e, 'bgPreview',     'background'));
document.getElementById('avatarFileInput').addEventListener('change', e => uploadFile(e, 'avatarPreview', 'avatar'));
document.getElementById('audioFileInput').addEventListener('change',  e => uploadFile(e, 'audioPreview',  'songUrl'));
document.getElementById('cursorFileInput').addEventListener('change', e => uploadFile(e, 'cursorPreview', 'cursor'));

loadProfile();
