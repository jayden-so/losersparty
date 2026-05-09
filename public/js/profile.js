document.addEventListener("DOMContentLoaded", async () => {
  const username = window.location.pathname.split("/").filter(Boolean).pop();
  if (!username) { window.location.href = "/"; return; }

  const res = await fetch(`/api/profile/${username}`);
  if (!res.ok) { document.getElementById("profileContent").innerHTML = `<div class="not-found"><h1>404</h1><p style="color:var(--text-2)">Profile not found.</p><a href="/" class="btn btn-secondary" style="margin-top:12px">Go Home</a></div>`; return; }
  const p = await res.json();

  document.title = `${p.displayName || p.username} — reminiscent`;

  if (p.background) {
    document.getElementById("profileBg").style.backgroundImage = `url('${p.background}')`;
    document.getElementById("profileOverlay").style.display = "block";
  }
  if (p.accentColor) document.documentElement.style.setProperty("--accent", p.accentColor);
  if (p.backgroundColor) document.body.style.background = p.backgroundColor;

  const avatar = document.getElementById("profileAvatar");
  if (p.avatar) avatar.innerHTML = `<img src="${p.avatar}" alt="${p.username}">`;
  else avatar.innerHTML = `<div class="profile-avatar-placeholder">👤</div>`;

  const name = document.getElementById("profileName");
  name.textContent = p.displayName || p.username;
  const effect = p.usernameEffect || "none";
  if (effect !== "none") name.className = `profile-displayname effect-${effect}`;

  document.getElementById("profileBio").textContent = p.bio || "";

  const linksEl = document.getElementById("profileLinks");
  linksEl.innerHTML = "";
  const ICONS = { youtube:"fab fa-youtube", twitter:"fab fa-twitter", instagram:"fab fa-instagram", discord:"fab fa-discord", github:"fab fa-github", twitch:"fab fa-twitch", tiktok:"fab fa-tiktok", spotify:"fab fa-spotify", website:"fas fa-globe", snapchat:"fab fa-snapchat", telegram:"fab fa-telegram", reddit:"fab fa-reddit", linkedin:"fab fa-linkedin", paypal:"fab fa-paypal", steam:"fab fa-steam", facebook:"fab fa-facebook", patreon:"fab fa-patreon" };
  for (const link of (p.socialLinks || [])) {
    const a = document.createElement("a");
    a.href = link.url; a.target = "_blank"; a.rel = "noopener"; a.className = "profile-link-btn";
    const icon = ICONS[link.platform] || "fas fa-link";
    a.innerHTML = `<i class="${icon}"></i> ${link.platform.charAt(0).toUpperCase()+link.platform.slice(1)}`;
    linksEl.appendChild(a);
  }
  for (const link of (p.customLinks || [])) {
    const a = document.createElement("a");
    a.href = link.url; a.target = "_blank"; a.rel = "noopener"; a.className = "profile-link-btn";
    a.innerHTML = `<i class="${link.icon||"fas fa-link"}"></i> ${link.title||"Link"}`;
    linksEl.appendChild(a);
  }

  if (p.songUrl || p.musicUrl) {
    const bar = document.getElementById("musicBar");
    if (bar) {
      bar.style.display = "flex";
      document.getElementById("songTitle").textContent = p.songTitle || "Now Playing";
      const audio = new Audio(p.songUrl || p.musicUrl);
      const btn = document.getElementById("playBtn");
      if (btn) btn.onclick = () => { audio.paused ? audio.play() : audio.pause(); btn.innerHTML = audio.paused ? '<i class="fas fa-play"></i>' : '<i class="fas fa-pause"></i>'; };
    }
  }
});
