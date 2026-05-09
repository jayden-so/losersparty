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

async function loadProfile() {
  try {
    const res = await fetch(`/api/profile/${username}`);
    if (res.status === 404) return showNotFound();
    const profile = await res.json();
    if (res.ok) renderProfile(profile);
    else showNotFound();
  } catch (err) {
    showNotFound();
  }
}

function renderProfile(p) {
  document.getElementById('pageLoader').classList.add('hidden');
  document.getElementById('profileWrapper').style.display = 'flex';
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
    bgLayer.style.backgroundImage = `url(${p.backgroundImage})`;
    bgLayer.style.backgroundColor = p.backgroundColor || '#000';
  } else {
    bgLayer.style.background = p.backgroundColor || '#000';
  }
  
  // Overlay with blur & opacity
  const overlay = document.getElementById('bgOverlay');
  const blur = p.profileBlur || 0;
  const opacity = p.profileOpacity !== undefined ? p.profileOpacity / 100 : 1;
  if (blur > 0) {
    overlay.style.backdropFilter = `blur(${blur}px)`;
    overlay.style.background = `rgba(0,0,0,${1 - opacity})`;
  }
  
  // Avatar
  const avatarWrap = document.getElementById('avatarWrap');
  if (p.avatar) {
    avatarWrap.innerHTML = `<img src="${p.avatar}" alt="${p.displayName}">`;
  }
  avatarWrap.style.borderColor = accent;
  avatarWrap.style.boxShadow = `0 0 20px ${accent}4d`;
  
  // Display name with effects
  const nameEl = document.getElementById('displayName');
  nameEl.textContent = p.displayName || p.username;
  nameEl.style.color = textCol;
  
  if (p.usernameEffect && p.usernameEffect !== 'none') {
    nameEl.classList.add(`effect-${p.usernameEffect}`);
  }
  
  // Glow on username
  if (p.glowSettings && p.glowSettings.username) {
    nameEl.style.textShadow = `0 0 10px ${accent}, 0 0 20px ${accent}`;
  }
  
  // Badges
  const badgesEl = document.getElementById('badges');
  badgesEl.innerHTML = '';
  if (p.settings && p.settings.showBadges !== false) {
    const badges = p.badges || [];
    const isMonochrome = p.settings && p.settings.monochromeBadges;
    const badgeColor = p.settings && p.settings.badgeColor || '#ffffff';

    badges.forEach(badge => {
      const img = document.createElement('img');
      img.src = badge.icon;
      img.alt = badge.name;
      img.title = badge.name;
      img.className = 'badge-icon';
      
      if (isMonochrome) {
        img.style.filter = 'brightness(0) invert(1)';
        img.style.backgroundColor = badgeColor;
        img.style.webkitMaskImage = `url(${badge.icon})`;
        img.style.webkitMaskSize = 'contain';
        img.style.webkitMaskRepeat = 'no-repeat';
        img.style.maskImage = `url(${badge.icon})`;
        img.style.maskSize = 'contain';
        img.style.maskRepeat = 'no-repeat';
      }
      
      badgesEl.appendChild(img);
    });
  }
  
  // Bio
  const bioEl = document.getElementById('profileBio');
  bioEl.textContent = p.bio || '';
  bioEl.style.color = secondaryCol;
  
  // Discord Presence
  if (p.discordPresence === 'enabled') {
    const presenceEl = document.getElementById('discordPresence');
    presenceEl.style.display = 'flex';
    document.getElementById('discordName').textContent = p.username;
    document.getElementById('discordStatus').textContent = 'last seen unknown';
    document.getElementById('discordName').style.color = accent;
    document.getElementById('discordStatus').style.color = secondaryCol;
  }
  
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
      a.rel = 'noopener noreferrer';
      a.title = link.platform;
      a.innerHTML = `<i class="${icon}"></i>`;
      
      // Apply icon color
      if (p.settings && p.settings.monochromeIcons) {
        a.style.color = iconCol;
      }
      
      // Glow on socials
      if (p.glowSettings && p.glowSettings.socials) {
        a.style.boxShadow = `0 0 8px ${accent}4d`;
      }
      
      socialsEl.appendChild(a);
    });
  }
  
  // Meta - Views
  if (p.settings && p.settings.showViews === false) {
    document.getElementById('viewsItem').style.display = 'none';
  } else {
    document.getElementById('viewCount').textContent = p.profileViews || 0;
  }
  document.getElementById('profileMeta').style.color = secondaryCol;
  
  // Meta - Location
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
      a.rel = 'noopener noreferrer';
      a.innerHTML = `<i class="${link.icon || 'fas fa-link'}"></i> ${escapeHtml(link.title)}`;
      linksEl.appendChild(a);
    });
  }
  
  // Background Effects
  if (p.bgEffect && p.bgEffect !== 'none') {
    renderEffect(p.bgEffect);
  }
  
  // Custom cursor
  if (p.customCursor) {
    document.body.style.cursor = `url(${p.customCursor}), auto`;
  }
  
  // Cursor trail
  if (p.settings && p.settings.cursorTrail) {
    enableCursorTrail(accent);
  }
  
  // Music
  if (p.musicUrl) {
    setupMusic(p.musicUrl, p.musicTitle, p.audioVolume || 50, p.settings ? p.settings.autoplayMusic : true);
  }
  
  // Profile border
  if (p.settings && p.settings.profileBorder) {
    document.getElementById('profileContent').style.border = `1px solid ${accent}33`;
    document.getElementById('profileContent').style.borderRadius = '16px';
    document.getElementById('profileContent').style.padding = '24px';
    document.getElementById('profileContent').style.background = 'rgba(0,0,0,0.3)';
  }

  // PREMIUM: Profile Animation
  if (p.settings && p.settings.profileAnimation) {
    const wrapper = document.getElementById('profileWrapper');
    wrapper.style.animation = `${p.settings.profileAnimation} 1s ease-out forwards`;
  }

  // PREMIUM: Cursor Effects
  if (p.settings && p.settings.cursorEffect && p.settings.cursorEffect !== 'none') {
    enableCursorEffect(p.settings.cursorEffect, p.settings.cursorEffectColor || '#d13333');
  }

  // PREMIUM: Page Enter Text
  if (p.settings && p.settings.enterText) {
    showEnterText(p.settings.enterText);
  }

  // PREMIUM: Parallax
  if (p.settings && p.settings.parallaxEnabled) {
    enableParallax();
  }
}

function showEnterText(text) {
  const el = document.createElement('div');
  el.className = 'enter-text-overlay';
  el.innerHTML = `<div class="enter-text-content">${text}</div>`;
  document.body.appendChild(el);
  setTimeout(() => {
    el.classList.add('fade-out');
    setTimeout(() => el.remove(), 2000);
  }, 3000);
}

function enableCursorEffect(type, color) {
  // Simple cursor effect implementation
  document.addEventListener('mousemove', (e) => {
    const spark = document.createElement('div');
    spark.className = `cursor-spark ${type}`;
    spark.style.left = e.pageX + 'px';
    spark.style.top = e.pageY + 'px';
    spark.style.backgroundColor = color;
    document.body.appendChild(spark);
    setTimeout(() => spark.remove(), 1000);
  });
}

function enableParallax() {
  document.addEventListener('mousemove', (e) => {
    const moveX = (e.clientX - window.innerWidth / 2) * 0.01;
    const moveY = (e.clientY - window.innerHeight / 2) * 0.01;
    const bg = document.getElementById('bgLayer');
    if (bg) bg.style.transform = `translate(${moveX}px, ${moveY}px) scale(1.1)`;
  });
}

// ============ EFFECTS ============
function renderEffect(type) {
  const layer = document.getElementById('effectsLayer');
  
  switch(type) {
    case 'particles':
      for (let i = 0; i < 30; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        p.style.left = Math.random() * 100 + '%';
        p.style.animationDuration = (Math.random() * 20 + 10) + 's';
        p.style.animationDelay = (Math.random() * 10) + 's';
        p.style.width = (Math.random() * 3 + 1) + 'px';
        p.style.height = p.style.width;
        layer.appendChild(p);
      }
      break;
      
    case 'snow':
      for (let i = 0; i < 50; i++) {
        const s = document.createElement('div');
        s.className = 'effect-snow';
        s.style.left = Math.random() * 100 + '%';
        s.style.width = (Math.random() * 4 + 2) + 'px';
        s.style.height = s.style.width;
        s.style.animationDuration = (Math.random() * 5 + 5) + 's';
        s.style.animationDelay = (Math.random() * 5) + 's';
        layer.appendChild(s);
      }
      break;
      
    case 'rain':
      for (let i = 0; i < 80; i++) {
        const r = document.createElement('div');
        r.className = 'effect-rain';
        r.style.left = Math.random() * 100 + '%';
        r.style.height = (Math.random() * 20 + 10) + 'px';
        r.style.animationDuration = (Math.random() * 0.5 + 0.3) + 's';
        r.style.animationDelay = (Math.random() * 2) + 's';
        layer.appendChild(r);
      }
      break;
      
    case 'stars':
      for (let i = 0; i < 60; i++) {
        const star = document.createElement('div');
        star.style.position = 'absolute';
        star.style.left = Math.random() * 100 + '%';
        star.style.top = Math.random() * 100 + '%';
        star.style.width = (Math.random() * 2 + 1) + 'px';
        star.style.height = star.style.width;
        star.style.background = 'white';
        star.style.borderRadius = '50%';
        star.style.animation = `pulse ${Math.random() * 3 + 1}s ease-in-out infinite`;
        star.style.animationDelay = (Math.random() * 3) + 's';
        layer.appendChild(star);
      }
      break;
      
    case 'fireflies':
      for (let i = 0; i < 20; i++) {
        const f = document.createElement('div');
        f.style.position = 'absolute';
        f.style.left = Math.random() * 100 + '%';
        f.style.top = Math.random() * 100 + '%';
        f.style.width = '4px';
        f.style.height = '4px';
        f.style.background = '#ffff00';
        f.style.borderRadius = '50%';
        f.style.boxShadow = '0 0 6px #ffff00, 0 0 12px #ffff00';
        f.style.animation = `float ${Math.random() * 4 + 3}s ease-in-out infinite, pulse ${Math.random() * 2 + 1}s ease-in-out infinite`;
        f.style.animationDelay = (Math.random() * 5) + 's';
        layer.appendChild(f);
      }
      break;
      
    case 'matrix':
      for (let i = 0; i < 30; i++) {
        const col = document.createElement('div');
        col.style.position = 'absolute';
        col.style.left = (i / 30 * 100) + '%';
        col.style.top = '-100px';
        col.style.color = '#00ff00';
        col.style.fontFamily = 'monospace';
        col.style.fontSize = '14px';
        col.style.opacity = '0.4';
        col.style.animation = `snowfall ${Math.random() * 5 + 3}s linear infinite`;
        col.style.animationDelay = (Math.random() * 5) + 's';
        col.textContent = String.fromCharCode(0x30A0 + Math.random() * 96);
        layer.appendChild(col);
      }
      break;
      
    case 'oldtv':
      const scanlines = document.createElement('div');
      scanlines.style.position = 'absolute';
      scanlines.style.top = '0';
      scanlines.style.left = '0';
      scanlines.style.right = '0';
      scanlines.style.bottom = '0';
      scanlines.style.background = 'repeating-linear-gradient(0deg, rgba(0,0,0,0.1) 0px, rgba(0,0,0,0.1) 1px, transparent 1px, transparent 3px)';
      scanlines.style.opacity = '0.3';
      layer.appendChild(scanlines);
      break;
  }
}

// ============ CURSOR TRAIL ============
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

// ============ MUSIC ============
function setupMusic(url, title, volume, autoplay) {
  const player = document.getElementById('musicPlayer');
  audio.src = url;
  audio.volume = volume / 100;
  document.getElementById('musicTitle').textContent = title || 'Background Music';
  document.getElementById('musicVolume').value = volume;
  player.style.display = 'flex';
  
  if (autoplay !== false) {
    audio.play().then(() => {
      isPlaying = true;
      updateMusicUI();
    }).catch(() => {
      isPlaying = false;
      updateMusicUI();
    });
  }
}

function toggleMusic() {
  if (isPlaying) { audio.pause(); isPlaying = false; }
  else { audio.play(); isPlaying = true; }
  updateMusicUI();
}

function setVolume(val) {
  audio.volume = val / 100;
}

function updateMusicUI() {
  document.getElementById('musicIcon').className = isPlaying ? 'fas fa-pause' : 'fas fa-play';
  document.getElementById('musicStatus').textContent = isPlaying ? 'Now playing' : 'Click to play';
}

// ============ UTILS ============
function showNotFound() {
  document.getElementById('pageLoader').classList.add('hidden');
  document.getElementById('notFound').style.display = 'flex';
}

function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

// Init
loadProfile();
