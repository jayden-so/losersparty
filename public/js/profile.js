// ============ PROFILE PAGE - FULL RENDER ============

const platformIcons = {
  discord: 'fab fa-discord', twitter: 'fab fa-twitter', instagram: 'fab fa-instagram',
  youtube: 'fab fa-youtube', tiktok: 'fab fa-tiktok', spotify: 'fab fa-spotify',
  github: 'fab fa-github', twitch: 'fab fa-twitch', steam: 'fab fa-steam',
  snapchat: 'fab fa-snapchat', telegram: 'fab fa-telegram', reddit: 'fab fa-reddit',
  linkedin: 'fab fa-linkedin', soundcloud: 'fab fa-soundcloud', kick: 'fas fa-play-circle',
  website: 'fas fa-globe', email: 'fas fa-envelope'
};

const pathParts = window.location.pathname.split('/');
const username = pathParts[pathParts.length - 1] || pathParts[pathParts.length - 2];

let isPlaying = false;
let audio = document.getElementById('bgMusic');

function showNotFound() {
  const loader = document.getElementById('pageLoader');
  if (loader) loader.classList.add('hidden');
  const notFound = document.getElementById('notFound');
  if (notFound) notFound.style.display = 'flex';
}

function escapeHtml(text) {
  if (!text) return '';
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

async function loadProfile() {
  try {
    const res = await fetch(`/api/profile/${username}`);
    if (res.status === 404) return showNotFound();
    const profile = await res.json();
    if (res.ok) await renderProfile(profile);
    else showNotFound();
  } catch (err) {
    console.error("Load error:", err);
    showNotFound();
  }
}

async function renderProfile(p) {
  try {
    document.title = `${p.displayName || p.username} - Reminiscent`;
    
    // Apply colors
    const accent = p.accentColor || '#a855f7';
    const textCol = p.textColor || '#ffffff';
    const secondaryCol = p.secondaryColor || '#a0a0b0';
    const iconCol = p.iconColor || accent;
    
    document.documentElement.style.setProperty('--accent', accent);
    document.documentElement.style.setProperty('--accent-glow', accent + '4d');
    document.documentElement.style.setProperty('--accent-subtle', accent + '1a');
    document.documentElement.style.setProperty('--text-primary', textCol);
    document.documentElement.style.setProperty('--text-secondary', secondaryCol);
    
    // Background
    const bgLayer = document.getElementById('bgLayer');
    if (p.backgroundImage) {
      const isVideo = p.backgroundImage.endsWith('.mp4') || p.backgroundImage.endsWith('.webm');
      if (isVideo) {
        bgLayer.innerHTML = `<video src="${p.backgroundImage}" autoplay loop muted playsinline style="width:100%; height:100%; object-fit:cover;"></video>`;
        bgLayer.style.background = 'none';
      } else {
        bgLayer.style.backgroundImage = `url(${p.backgroundImage})`;
        bgLayer.style.backgroundColor = p.backgroundColor || '#000';
        bgLayer.innerHTML = '';
      }
    } else {
      bgLayer.style.background = p.backgroundColor || '#000';
      bgLayer.innerHTML = '';
    }
    
    // Overlay with blur & opacity
    const overlay = document.getElementById('bgOverlay');
    const blur = p.profileBlur || 0;
    const opacity = p.profileOpacity !== undefined ? p.profileOpacity / 100 : 1;
    if (blur > 0) {
      overlay.style.backdropFilter = `blur(${blur}px)`;
      overlay.style.background = `rgba(0,0,0,${1 - opacity})`;
    }
    
    // Style - Box vs Transparent
    const profileContent = document.getElementById('profileContent');
    if (p.profileStyle === 'transparent') {
      profileContent.style.background = 'transparent';
      profileContent.style.border = 'none';
      profileContent.style.boxShadow = 'none';
      profileContent.style.backdropFilter = 'none';
    } else {
      profileContent.style.background = `rgba(0, 0, 0, ${opacity * 0.4})`;
      profileContent.style.backdropFilter = `blur(${blur}px)`;
    }
    
    // Avatar
    const avatarWrap = document.getElementById('avatarWrap');
    if (avatarWrap) {
      if (p.avatar) {
        avatarWrap.innerHTML = `<img src="${p.avatar}" alt="${p.displayName || p.username}">`;
      }
      avatarWrap.style.borderColor = accent;
      avatarWrap.style.boxShadow = `0 0 20px ${accent}4d`;
    }
    
    // Display name
    const nameEl = document.getElementById('displayName');
    nameEl.textContent = p.displayName || p.username;
    nameEl.style.color = textCol;
    if (p.usernameEffect && p.usernameEffect !== 'none') nameEl.classList.add(`effect-${p.usernameEffect}`);
    if (p.glowSettings && p.glowSettings.username) nameEl.style.textShadow = `0 0 10px ${accent}, 0 0 20px ${accent}`;
    
    // Badges
    const badgesEl = document.getElementById('badges');
    badgesEl.innerHTML = '';
    if (p.settings && p.settings.showBadges !== false) {
      let badgeMap = {};
      try {
        const badgeRes = await fetch('/api/admin/badges');
        if (badgeRes.ok) badgeMap = await badgeRes.json();
      } catch (e) {}

      if (p.badges && Array.isArray(p.badges)) {
        p.badges.forEach(badgeKey => {
          const b = badgeMap[badgeKey];
          if (b) {
            const iconHtml = (b.icon.startsWith('/') || b.icon.startsWith('http')) 
              ? `<img src="${b.icon}" style="width:100%; height:100%; object-fit:contain;">` 
              : b.icon;
            badgesEl.innerHTML += `<span class="badge-icon ${b.class || ''}" title="${b.title}: ${b.desc}">${iconHtml}</span>`;
          }
        });
      }
    }
    
    // Bio
    const bioEl = document.getElementById('profileBio');
    bioEl.textContent = p.bio || '';
    bioEl.style.color = secondaryCol;
    
    // Social Icons
    const socialsEl = document.getElementById('socialIcons');
    socialsEl.innerHTML = '';
    if (p.socialLinks && p.socialLinks.length > 0) {
      p.socialLinks.forEach(link => {
        const icon = platformIcons[link.platform] || 'fas fa-link';
        let url = link.url;
        if (link.platform === 'email' && !url.startsWith('mailto:')) url = `mailto:${url}`;
        else if (!url.startsWith('http') && !url.startsWith('mailto:')) url = `https://${url}`;
        
        const a = document.createElement('a');
        a.className = 'social-icon-btn';
        a.href = url;
        a.target = '_blank';
        a.innerHTML = `<i class="${icon}"></i>`;
        if (p.settings && p.settings.monochromeIcons) a.style.color = iconCol;
        if (p.glowSettings && p.glowSettings.socials) a.style.boxShadow = `0 0 8px ${accent}4d`;
        socialsEl.appendChild(a);
      });
    }
    
    // Meta
    if (p.settings && p.settings.showViews === false) document.getElementById('viewsItem').style.display = 'none';
    else document.getElementById('viewCount').textContent = p.profileViews || 0;
    
    if (p.location && (p.settings ? p.settings.showLocation !== false : true)) {
      document.getElementById('locationItem').style.display = 'flex';
      document.getElementById('locationText').textContent = p.location;
    }
    
    // Custom Links
    const linksEl = document.getElementById('customLinks');
    linksEl.innerHTML = '';
    if (p.customLinks && p.customLinks.length > 0) {
      p.customLinks.forEach(link => {
        let url = link.url;
        if (!url.startsWith('http')) url = `https://${url}`;
        const a = document.createElement('a');
        a.className = 'profile-link-btn';
        a.href = url;
        a.target = '_blank';
        a.innerHTML = `<i class="${link.icon || 'fas fa-link'}"></i> ${escapeHtml(link.title)}`;
        linksEl.appendChild(a);
      });
    }
    
    if (p.bgEffect && p.bgEffect !== 'none') renderEffect(p.bgEffect);
    if (p.customCursor) document.body.style.cursor = `url(${p.customCursor}), auto`;
    if (p.settings && p.settings.cursorTrail) enableCursorTrail(accent);
    if (p.musicUrl) setupMusic(p.musicUrl, p.musicTitle, p.audioVolume || 50, p.settings ? p.settings.autoplayMusic : true);
    
    document.getElementById('pageLoader').classList.add('hidden');
    document.getElementById('profileWrapper').style.display = 'flex';
  } catch (err) {
    console.error("Render error:", err);
    showNotFound();
  }
}

function renderEffect(type) {
  const layer = document.getElementById('effectsLayer');
  layer.innerHTML = '';
  if (type === 'particles') {
    for (let i = 0; i < 30; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.style.left = Math.random() * 100 + '%';
      p.style.animationDuration = (Math.random() * 20 + 10) + 's';
      p.style.width = (Math.random() * 3 + 1) + 'px';
      p.style.height = p.style.width;
      layer.appendChild(p);
    }
  }
}

function enableCursorTrail(color) {
  document.addEventListener('mousemove', (e) => {
    const trail = document.createElement('div');
    trail.style.position = 'fixed';
    trail.style.left = e.clientX + 'px';
    trail.style.top = e.clientY + 'px';
    trail.style.width = '6px';
    trail.style.height = '6px';
    trail.style.background = color;
    trail.style.borderRadius = '50%';
    trail.style.pointerEvents = 'none';
    trail.style.zIndex = '99999';
    trail.style.transition = 'all 0.5s ease';
    document.body.appendChild(trail);
    setTimeout(() => {
      trail.style.opacity = '0';
      trail.style.transform = 'scale(0)';
      setTimeout(() => trail.remove(), 500);
    }, 100);
  });
}

function setupMusic(url, title, volume, autoplay) {
  const player = document.getElementById('musicPlayer');
  audio.src = url;
  audio.volume = volume / 100;
  document.getElementById('musicTitle').textContent = title || 'Background Music';
  document.getElementById('musicVolume').value = volume;
  player.style.display = 'flex';
  if (autoplay !== false) {
    audio.play().then(() => { isPlaying = true; updateMusicUI(); }).catch(() => { isPlaying = false; updateMusicUI(); });
  }
}

function toggleMusic() {
  if (isPlaying) { audio.pause(); isPlaying = false; }
  else { audio.play(); isPlaying = true; }
  updateMusicUI();
}

function setVolume(val) { audio.volume = val / 100; }

function updateMusicUI() {
  document.getElementById('musicIcon').className = isPlaying ? 'fas fa-pause' : 'fas fa-play';
  document.getElementById('musicStatus').textContent = isPlaying ? 'Now playing' : 'Click to play';
}

loadProfile();
