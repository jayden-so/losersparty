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

// ============ UTILS ============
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
    if (avatarWrap) {
      if (p.avatar) {
        avatarWrap.innerHTML = `<img src="${p.avatar}" alt="${p.displayName || p.username}">`;
      }
      avatarWrap.style.borderColor = accent;
      avatarWrap.style.boxShadow = `0 0 20px ${accent}4d`;
    }
    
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
      // Custom badge system
      let badgeMap = {};
      try {
        const badgeRes = await fetch('/api/admin/badges');
        if (badgeRes.ok) badgeMap = await badgeRes.json();
      } catch (e) {
        // Fallback if API fails
        badgeMap = {
          'owner': { icon: '👑', title: 'Owner', desc: 'Founder & Owner of Reminiscent', class: 'badge-owner' },
          'admin': { icon: '🛡️', title: 'Admin', desc: 'Platform Administrator', class: 'badge-admin' },
          'verified': { icon: '✅', title: 'Verified', desc: 'Verified User', class: 'badge-verified' },
          'premium': { icon: '💎', title: 'Premium', desc: 'Premium Subscriber', class: 'badge-premium' },
          'developer': { icon: '👨‍💻', title: 'Developer', desc: 'Platform Developer', class: 'badge-dev' },
          'booster': { icon: '🚀', title: 'Server Booster', desc: 'Server Booster', class: 'badge-booster' },
          'member': { icon: '👤', title: 'Member', desc: 'Community Member', class: 'badge-member' },
          'popular': { icon: '🔥', title: 'Popular', desc: 'Highly Viewed Profile', class: 'badge-popular' },
          'og': { icon: '🌟', title: 'OG', desc: 'Original Member', class: 'badge-og' },
          'artist': { icon: '🎨', title: 'Artist', desc: 'Community Artist', class: 'badge-artist' },
          'donator': { icon: '💰', title: 'Donator', desc: 'Platform Supporter', class: 'badge-donator' }
        };
      }

      // Add badges from profile data
      if (p.badges && Array.isArray(p.badges)) {
        p.badges.forEach(badgeKey => {
          const badge = badgeMap[badgeKey.toLowerCase()];
          if (badge) {
            badgesEl.innerHTML += `<span class="badge-icon ${badge.class}" title="${badge.title}: ${badge.desc}">${badge.icon}</span>`;
          }
        });
      }

      // Auto-badges
      if (!p.badges || !p.badges.includes('member')) {
         badgesEl.innerHTML += `<span class="badge-icon badge-member" title="Member">👤</span>`;
      }
      if ((p.profileViews || 0) >= 100 && (!p.badges || !p.badges.includes('popular'))) {
        badgesEl.innerHTML += `<span class="badge-icon badge-popular" title="Popular">🔥</span>`;
      }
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

    // FINALLY HIDE LOADER
    document.getElementById('pageLoader').classList.add('hidden');
    document.getElementById('profileWrapper').style.display = 'flex';
  } catch (err) {
    console.error("Render error:", err);
    showNotFound();
  }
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

// Init
loadProfile();
