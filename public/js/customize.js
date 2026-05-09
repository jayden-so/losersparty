// public/js/customize.js

requireAuth();

let profileData = {};

async function loadProfile() {

  try {

    const response = await apiRequest(
      '/api/profile/me'
    );

    if (!response) return;

    const data = await response.json();

    profileData = data;

    document.getElementById(
      'profileDescription'
    ).value = data.bio || '';

    document.getElementById(
      'profileLocation'
    ).value = data.location || '';

    document.getElementById(
      'songTitle'
    ).value = data.songTitle || '';

    document.getElementById(
      'usernameEffect'
    ).value = data.usernameEffect || 'none';

    document.getElementById(
      'accentColor'
    ).value = data.accentColor || '#a855f7';

    document.getElementById(
      'backgroundColor'
    ).value = data.backgroundColor || '#0a0a0f';

    if (data.background) {
      showUploadPreview(
        'bgPreview',
        data.background,
        'image'
      );
    }

    if (data.avatar) {
      showUploadPreview(
        'avatarPreview',
        data.avatar,
        'image'
      );
    }

    if (data.songUrl) {
      showUploadPreview(
        'audioPreview',
        data.songUrl,
        'audio'
      );
    }

    if (data.cursor) {
      showUploadPreview(
        'cursorPreview',
        data.cursor,
        'image'
      );
    }

  } catch (err) {

    console.error(err);

    showToast(
      'Failed loading profile',
      'error'
    );
  }
}

function showUploadPreview(
  previewId,
  url,
  type
) {

  const preview =
    document.getElementById(previewId);

  if (!preview) return;

  if (type === 'image') {

    preview.innerHTML = `
      <img
      src="${url}"
      style="
        width:100%;
        height:140px;
        object-fit:cover;
        border-radius:12px;
      ">
    `;
  }

  if (type === 'audio') {

    preview.innerHTML = `
      <audio
      controls
      style="width:100%;">
        <source src="${url}">
      </audio>
    `;
  }

  if (type === 'video') {

    preview.innerHTML = `
      <video
      controls
      style="
        width:100%;
        border-radius:12px;
      ">
        <source src="${url}">
      </video>
    `;
  }
}

async function uploadFile(
  event,
  previewId,
  field
) {

  const file = event.target.files[0];

  if (!file) return;

  const MAX_SIZE =
    8 * 1024 * 1024;

  if (file.size > MAX_SIZE) {

    showToast(
      '8MB max file size',
      'error'
    );

    return;
  }

  try {

    showToast(
      'Uploading...',
      'info'
    );

    const reader =
      new FileReader();

    reader.onload = async () => {

      try {

        const response =
          await fetch(
            '/api/upload',
            {
              method: 'POST',

              headers: {
                'Content-Type':
                  'application/json',

                'Authorization':
                  `Bearer ${getToken()}`
              },

              body: JSON.stringify({
                file: reader.result,
                name: file.name
              })
            }
          );

        const data =
          await response.json();

        if (!response.ok) {

          throw new Error(
            data.error ||
            'Upload failed'
          );
        }

        profileData[field] =
          data.url;

        let type = 'image';

        if (
          file.type.startsWith('audio')
        ) {
          type = 'audio';
        }

        if (
          file.type.startsWith('video')
        ) {
          type = 'video';
        }

        showUploadPreview(
          previewId,
          data.url,
          type
        );

        showToast(
          'Upload successful',
          'success'
        );

      } catch (err) {

        console.error(err);

        showToast(
          'Upload failed',
          'error'
        );
      }
    };

    reader.readAsDataURL(file);

  } catch (err) {

    console.error(err);

    showToast(
      'Upload failed',
      'error'
    );
  }
}

async function saveAllCustomization() {

  try {

    profileData.bio =
      document.getElementById(
        'profileDescription'
      ).value;

    profileData.location =
      document.getElementById(
        'profileLocation'
      ).value;

    profileData.songTitle =
      document.getElementById(
        'songTitle'
      ).value;

    profileData.usernameEffect =
      document.getElementById(
        'usernameEffect'
      ).value;

    profileData.accentColor =
      document.getElementById(
        'accentColor'
      ).value;

    profileData.backgroundColor =
      document.getElementById(
        'backgroundColor'
      ).value;

    const response =
      await apiRequest(
        '/api/profile/me',
        {
          method: 'PUT',

          body: JSON.stringify(
            profileData
          )
        }
      );

    if (!response) return;

    const data =
      await response.json();

    if (!response.ok) {

      throw new Error(
        data.error ||
        'Save failed'
      );
    }

    showToast(
      'Saved successfully',
      'success'
    );

  } catch (err) {

    console.error(err);

    showToast(
      'Failed saving profile',
      'error'
    );
  }
}

document
.getElementById('bgFileInput')
.addEventListener(
  'change',
  e => uploadFile(
    e,
    'bgPreview',
    'background'
  )
);

document
.getElementById('avatarFileInput')
.addEventListener(
  'change',
  e => uploadFile(
    e,
    'avatarPreview',
    'avatar'
  )
);

document
.getElementById('audioFileInput')
.addEventListener(
  'change',
  e => uploadFile(
    e,
    'audioPreview',
    'songUrl'
  )
);

document
.getElementById('cursorFileInput')
.addEventListener(
  'change',
  e => uploadFile(
    e,
    'cursorPreview',
    'cursor'
  )
);

loadProfile();
