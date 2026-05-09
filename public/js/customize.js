```js
// public/js/customize.js

if (!requireAuth()) {
  throw new Error('Not authenticated');
}

const user = getCurrentUser();

let profileData = {};

// Sidebar
document.getElementById('sidebarUsername').textContent =
  user.username;

document.getElementById('sidebarUid').textContent =
  `UID ${user.id ? user.id.slice(0, 6) : '000000'}`;

// Upload listeners
['bg', 'audio', 'avatar', 'cursor'].forEach(type => {

  const input = document.getElementById(type + 'FileInput');

  if (!input) return;

  const fieldMap = {
    bg: 'backgroundImage',
    audio: 'musicUrl',
    avatar: 'avatar',
    cursor: 'customCursor'
  };

  input.addEventListener('change', e => {
    uploadFile(
      e,
      type + 'Preview',
      fieldMap[type]
    );
  });

});

// Upload file
async function uploadFile(event, previewId, field) {

  const file = event.target.files[0];

  if (!file) return;

  // 25MB
  const MAX_SIZE = 25 * 1024 * 1024;

  if (file.size > MAX_SIZE) {
    showToast('File too large (25MB max)', 'error');
    return;
  }

  try {

    showToast('Uploading...', 'info');

    const formData = new FormData();

    formData.append('file', file);

    const res = await fetch('/api/upload', {
      method: 'POST',

      headers: {
        Authorization: `Bearer ${getToken()}`
      },

      body: formData
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Upload failed');
    }

    profileData[field] = data.url;

    let type = 'image';

    if (file.type.startsWith('video')) {
      type = 'video';
    }

    if (file.type.startsWith('audio')) {
      type = 'audio';
    }

    showUploadPreview(
      previewId,
      data.url,
      type
    );

    showToast('Upload complete!', 'success');

  } catch (err) {

    console.error(err);

    showToast(
      err.message || 'Upload failed',
      'error'
    );
  }
}

// Preview
function showUploadPreview(previewId, url, type) {

  const preview =
    document.getElementById(previewId);

  if (!preview) return;

  if (type === 'image') {

    preview.innerHTML = `
      <img
        src="${url}"
        style="
          width:100%;
          height:100%;
          object-fit:cover;
          border-radius:10px;
        "
      >
    `;
  }

  else if (type === 'video') {

    preview.innerHTML = `
      <video
        src="${url}"
        autoplay
        muted
        loop
        playsinline
        style="
          width:100%;
          height:100%;
          object-fit:cover;
          border-radius:10px;
        "
      ></video>
    `;
  }

  else if (type === 'audio') {

    preview.innerHTML = `
      <div style="
        display:flex;
        align-items:center;
        justify-content:center;
        flex-direction:column;
        gap:8px;
        height:100%;
      ">
        <i class="fas fa-music"></i>
        <span>Audio Uploaded</span>
      </div>
    `;
  }

  preview.classList.add('active');
}

// Save all
async function saveAllCustomization() {

  try {

    const updateData = {
      backgroundImage:
        profileData.backgroundImage || '',

      avatar:
        profileData.avatar || '',

      musicUrl:
        profileData.musicUrl || '',

      customCursor:
        profileData.customCursor || ''
    };

    const res = await apiRequest('/api/profile/me', {
      method: 'PUT',
      body: JSON.stringify(updateData)
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Save failed');
    }

    showToast('Saved!', 'success');

  } catch (err) {

    console.error(err);

    showToast(
      err.message || 'Save failed',
      'error'
    );
  }
}
```
