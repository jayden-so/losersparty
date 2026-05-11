/* profile.js — Public profile page */
(function() {
  var username = window.location.pathname.replace(/^\//, "").split("/")[0];

  if (!username || username.includes(".html") || username.includes(".")) {
    showError("Profile not found");
    return;
  }

  loadProfile(username);

  async function loadProfile(username) {
    try {
      var res = await fetch("/api/profile/" + encodeURIComponent(username));
      if (!res.ok) {
        if (res.status === 404) showError("@" + username + " doesn't exist");
        else showError("Failed to load profile");
        return;
      }
      var profile = await res.json();
      renderProfile(profile);
    } catch(e) {
      showError("Network error. Please try again.");
    }
  }

  function renderProfile(p) {
    // Apply background
    var bg = p.background || "";
    var bgType = p.backgroundType || "solid";
    var bgColor = p.backgroundColor || "#050508";

    if (bgType === "solid") {
      document.body.style.background = bgColor;
    } else if (bgType === "gradient" && bg) {
      document.body.style.background = bg;
    } else if (bgType === "image" && bg) {
      document.body.style.background = "url(" + bg + ") center/cover no-repeat fixed";
    } else {
      document.body.style.background = bgColor;
    }

    // CSS variables
    var accent = p.accentColor || "#a855f7";
    document.documentElement.style.setProperty("--accent",      accent);
    document.documentElement.style.setProperty("--accent-glow", hexToRgba(accent, 0.35));
    document.documentElement.style.setProperty("--text-color",  p.textColor || "#ffffff");

    // Update page title
    document.title = (p.displayName || p.username) + " — reminiscent";

    // Particles
    if (p.effects && p.effects.particles) initParticles(accent);

    // Build profile HTML
    var glowCard    = (p.effects && p.effects.glow !== false) ? " glow-card" : "";
    var glowText    = (p.glowSettings && p.glowSettings.username) ? " glow-text" : "";
    var glowSocials = (p.glowSettings && p.glowSettings.socials)  ? " glow-socials" : "";
    var glowBadges  = (p.glowSettings && p.glowSettings.badges)   ? " glow-badges"  : "";

    // Avatar
    var avatarHtml = p.avatar
      ? '<img src="' + p.avatar + '" alt="' + p.username + '" class="profile-avatar">'
      : '<div class="profile-avatar-placeholder">👤</div>';

    // Username effect
    var usernameClass = "profile-username" + glowText;
    var ue = p.usernameEffect || "none";
    if (ue === "gradient") usernameClass += " effect-gradient";
    else if (ue === "glow") usernameClass += " effect-glow";
    else if (ue === "rainbow") usernameClass += " effect-rainbow";

    // Badges
    var badgesHtml = "";
    if (p.badges && p.badges.length && p.settings && p.settings.showBadges !== false) {
      badgesHtml = '<div class="profile-badges' + glowBadges + '">' +
        p.badges.map(function(b) {
          var badge = p.badgeData && p.badgeData[b];
          if (!badge) return "";
          return '<div class="badge-item">' +
            (badge.icon ? '<img src="' + badge.icon + '" alt="' + badge.title + '">' : '<span style="font-size:1.2rem">🏅</span>') +
            '<div class="badge-tooltip"><strong>' + badge.title + '</strong><span>' + badge.desc + '</span></div>' +
          '</div>';
        }).filter(Boolean).join("") +
      '</div>';
    }

    // Social links
    var socialIcons = {
      instagram: "fab fa-instagram", twitter: "fab fa-twitter", youtube: "fab fa-youtube",
      tiktok: "fab fa-tiktok", twitch: "fab fa-twitch", discord: "fab fa-discord",
      github: "fab fa-github", linkedin: "fab fa-linkedin", spotify: "fab fa-spotify",
      snapchat: "fab fa-snapchat", pinterest: "fab fa-pinterest", reddit: "fab fa-reddit"
    };
    var socialsHtml = "";
    if (p.socialLinks && p.socialLinks.length) {
      socialsHtml = '<div class="profile-socials' + glowSocials + '">' +
        p.socialLinks.map(function(l) {
          var icon = socialIcons[l.platform] || "fas fa-link";
          return '<a href="' + l.url + '" target="_blank" rel="noopener noreferrer" class="social-link" aria-label="' + l.platform + '">' +
            '<i class="' + icon + '"></i>' +
          '</a>';
        }).join("") +
      '</div>';
    }

    // Custom links
    var customLinksHtml = "";
    if (p.customLinks && p.customLinks.length) {
      customLinksHtml = '<div class="profile-custom-links">' +
        p.customLinks.map(function(l) {
          return '<a href="' + l.url + '" target="_blank" rel="noopener noreferrer" class="custom-link">' +
            l.title +
            '<i class="fas fa-arrow-right"></i>' +
          '</a>';
        }).join("") +
      '</div>';
    }

    // Views
    var viewsHtml = (p.settings && p.settings.showViews !== false && p.profileViews)
      ? '<div class="profile-views"><i class="fas fa-eye"></i> ' + (p.profileViews||0).toLocaleString() + ' views</div>'
      : "";

    // Location
    var locationHtml = (p.location && p.settings && p.settings.showLocation !== false)
      ? '<div class="profile-location"><i class="fas fa-map-marker-alt"></i> ' + p.location + '</div>'
      : "";

    // Animation
    var animClass = (p.effects && p.effects.animation) || "fadeIn";

    var container = document.getElementById("profileContainer");
    container.innerHTML =
      '<div class="profile-card' + glowCard + '" style="animation:' + animClass + ' .6s ease">' +
        '<div class="profile-avatar-wrap">' + avatarHtml + '</div>' +
        '<div class="' + usernameClass + '">' + (p.displayName || p.username) + '</div>' +
        '<div class="profile-handle">@' + p.username + '</div>' +
        (p.bio ? '<div class="profile-bio">' + p.bio + '</div>' : '') +
        locationHtml +
        badgesHtml +
        socialsHtml +
        customLinksHtml +
        viewsHtml +
      '</div>';

    // Hide loader
    var loader = document.getElementById("pageLoader");
    if (loader) {
      loader.style.opacity = "0";
      setTimeout(function() { loader.style.display = "none"; }, 300);
    }
  }

  function showError(msg) {
    var loader = document.getElementById("pageLoader");
    if (loader) loader.style.display = "none";
    var container = document.getElementById("profileContainer");
    container.innerHTML =
      '<div class="profile-error">' +
        '<div class="error-icon">✦</div>' +
        '<h2>Profile not found</h2>' +
        '<p>' + msg + '</p>' +
        '<a href="/" class="error-btn"><i class="fas fa-home"></i> Go home</a>' +
      '</div>';
  }

  function hexToRgba(hex, alpha) {
    var r = parseInt(hex.slice(1,3),16);
    var g = parseInt(hex.slice(3,5),16);
    var b = parseInt(hex.slice(5,7),16);
    return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
  }

  function initParticles(accent) {
    var canvas = document.createElement("canvas");
    canvas.id = "particleCanvas";
    document.body.insertBefore(canvas, document.body.firstChild);
    var ctx = canvas.getContext("2d");
    var particles = [];
    var W, H;

    function resize() {
      W = canvas.width  = window.innerWidth;
      H = canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    for (var i = 0; i < 50; i++) {
      particles.push({
        x: Math.random() * (W||800),
        y: Math.random() * (H||600),
        r: Math.random() * 2 + 0.5,
        dx: (Math.random() - 0.5) * 0.4,
        dy: (Math.random() - 0.5) * 0.4,
        o: Math.random() * 0.5 + 0.1
      });
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      particles.forEach(function(p) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = accent + Math.round(p.o * 255).toString(16).padStart(2, "0");
        ctx.fill();
        p.x += p.dx;
        p.y += p.dy;
        if (p.x < 0 || p.x > W) p.dx *= -1;
        if (p.y < 0 || p.y > H) p.dy *= -1;
      });
      requestAnimationFrame(draw);
    }
    draw();
  }
})();
