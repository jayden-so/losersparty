/* links.js */
var SOCIAL_PLATFORMS = [
  { key: "instagram",  label: "Instagram",  icon: "fa-instagram",  placeholder: "https://instagram.com/username" },
  { key: "twitter",    label: "Twitter / X", icon: "fa-twitter",   placeholder: "https://twitter.com/username" },
  { key: "youtube",    label: "YouTube",    icon: "fa-youtube",    placeholder: "https://youtube.com/@channel" },
  { key: "tiktok",     label: "TikTok",     icon: "fa-tiktok",     placeholder: "https://tiktok.com/@username" },
  { key: "twitch",     label: "Twitch",     icon: "fa-twitch",     placeholder: "https://twitch.tv/username" },
  { key: "discord",    label: "Discord",    icon: "fa-discord",    placeholder: "https://discord.gg/invite" },
  { key: "github",     label: "GitHub",     icon: "fa-github",     placeholder: "https://github.com/username" },
  { key: "linkedin",   label: "LinkedIn",   icon: "fa-linkedin",   placeholder: "https://linkedin.com/in/username" },
  { key: "spotify",    label: "Spotify",    icon: "fa-spotify",    placeholder: "https://open.spotify.com/user/..." },
  { key: "snapchat",   label: "Snapchat",   icon: "fa-snapchat",   placeholder: "https://snapchat.com/add/username" },
  { key: "pinterest",  label: "Pinterest",  icon: "fa-pinterest",  placeholder: "https://pinterest.com/username" },
  { key: "reddit",     label: "Reddit",     icon: "fa-reddit",     placeholder: "https://reddit.com/u/username" },
];

var _socialLinks  = {};
var _customLinks  = [];
var _nextId       = 0;

document.addEventListener("DOMContentLoaded", async function() {
  if (!requireAuth()) return;
  document.getElementById("app").innerHTML = buildSidebar("links");
  await loadLinks();
});

async function loadLinks() {
  var res = await apiRequest("/api/profile/me");
  if (!res || !res.ok) { toast("Failed to load links", "error"); return; }
  var profile = await res.json();

  // Build social links map
  _socialLinks = {};
  (profile.socialLinks || []).forEach(function(l) {
    _socialLinks[l.platform] = l.url;
  });

  _customLinks = (profile.customLinks || []).map(function(l, i) {
    return { id: _nextId++, title: l.title || "", url: l.url || "" };
  });

  renderSocialLinks();
  renderCustomLinks();
}

function renderSocialLinks() {
  var container = document.getElementById("socialLinksContainer");
  if (!container) return;
  container.innerHTML = SOCIAL_PLATFORMS.map(function(p) {
    var val = _socialLinks[p.key] || "";
    return '<div class="link-row" role="listitem">' +
      '<div class="link-row-icon"><i class="fab ' + p.icon + '"></i></div>' +
      '<div class="link-row-content">' +
        '<div class="link-row-label">' + p.label + '</div>' +
        '<input type="url" class="link-input" id="social_' + p.key + '" value="' + val + '" placeholder="' + p.placeholder + '" aria-label="' + p.label + ' URL">' +
      '</div>' +
      (val ? '<a href="' + val + '" target="_blank" rel="noopener" class="link-row-visit" aria-label="Visit ' + p.label + '"><i class="fas fa-external-link-alt"></i></a>' : '') +
    '</div>';
  }).join("");
}

function renderCustomLinks() {
  var container = document.getElementById("customLinksContainer");
  if (!container) return;
  if (!_customLinks.length) {
    container.innerHTML = '<div class="empty-state"><i class="fas fa-link"></i><p>No custom links yet. Add one above!</p></div>';
    return;
  }
  container.innerHTML = _customLinks.map(function(link) {
    return '<div class="custom-link-row" id="custom_' + link.id + '" role="listitem">' +
      '<div class="custom-link-drag" aria-hidden="true"><i class="fas fa-grip-vertical"></i></div>' +
      '<div class="custom-link-fields">' +
        '<input type="text" class="link-input" placeholder="Button label" value="' + link.title + '" aria-label="Link title" oninput="updateCustomLink(' + link.id + ', \'title\', this.value)">' +
        '<input type="url" class="link-input" placeholder="https://…" value="' + link.url + '" aria-label="Link URL" oninput="updateCustomLink(' + link.id + ', \'url\', this.value)">' +
      '</div>' +
      '<div class="custom-link-actions">' +
        '<button class="link-action-btn danger" onclick="removeCustomLink(' + link.id + ')" aria-label="Remove link"><i class="fas fa-trash"></i></button>' +
      '</div>' +
    '</div>';
  }).join("");
}

function addCustomLink() {
  _customLinks.push({ id: _nextId++, title: "", url: "" });
  renderCustomLinks();
  // Focus the new title input
  var last = _customLinks[_customLinks.length - 1];
  var row  = document.getElementById("custom_" + last.id);
  if (row) {
    var input = row.querySelector("input");
    if (input) input.focus();
  }
}

function removeCustomLink(id) {
  _customLinks = _customLinks.filter(function(l) { return l.id !== id; });
  renderCustomLinks();
}

function updateCustomLink(id, field, val) {
  var link = _customLinks.find(function(l) { return l.id === id; });
  if (link) link[field] = val;
}

async function saveLinks() {
  var btn = document.getElementById("saveBtn");
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving…'; }

  // Collect social links
  var socialLinks = SOCIAL_PLATFORMS.map(function(p) {
    var input = document.getElementById("social_" + p.key);
    var url   = input ? input.value.trim() : "";
    return url ? { platform: p.key, url: url } : null;
  }).filter(Boolean);

  // Collect custom links
  var customLinks = _customLinks.filter(function(l) {
    return l.title.trim() && l.url.trim();
  }).map(function(l) {
    return { title: l.title.trim(), url: l.url.trim() };
  });

  var res = await apiRequest("/api/profile/me", {
    method: "PUT",
    body: JSON.stringify({ socialLinks: socialLinks, customLinks: customLinks })
  });

  if (res && res.ok) {
    toast("Links saved!", "success");
  } else {
    toast("Failed to save links", "error");
  }

  if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Save All Links'; }
}
