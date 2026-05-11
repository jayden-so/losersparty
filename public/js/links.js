// links.js — loaded after auth.js + sidebar inline script in links.html
// (links.html handles requireAuth + buildSidebar before this file runs)

const SOCIALS = [
  {id:"snapchat", icon:"fab fa-snapchat",  color:"#FFFC00"},
  {id:"youtube",  icon:"fab fa-youtube",   color:"#FF0000"},
  {id:"discord",  icon:"fab fa-discord",   color:"#5865F2"},
  {id:"spotify",  icon:"fab fa-spotify",   color:"#1DB954"},
  {id:"instagram",icon:"fab fa-instagram", color:"#E1306C"},
  {id:"twitter",  icon:"fab fa-twitter",   color:"#1DA1F2"},
  {id:"tiktok",   icon:"fab fa-tiktok",    color:"#fff"},
  {id:"telegram", icon:"fab fa-telegram",  color:"#2CA5E0"},
  {id:"soundcloud",icon:"fab fa-soundcloud",color:"#FF5500"},
  {id:"paypal",   icon:"fab fa-paypal",    color:"#003087"},
  {id:"github",   icon:"fab fa-github",    color:"#fff"},
  {id:"roblox",   icon:"fas fa-gamepad",   color:"#E2231A"},
  {id:"twitch",   icon:"fab fa-twitch",    color:"#9146FF"},
  {id:"reddit",   icon:"fab fa-reddit",    color:"#FF4500"},
  {id:"linkedin", icon:"fab fa-linkedin",  color:"#0A66C2"},
  {id:"steam",    icon:"fab fa-steam",     color:"#1b2838"},
  {id:"pinterest",icon:"fab fa-pinterest", color:"#BD081C"},
  {id:"facebook", icon:"fab fa-facebook",  color:"#1877F2"},
  {id:"patreon",  icon:"fab fa-patreon",   color:"#F96854"},
  {id:"threads",  icon:"fas fa-at",        color:"#fff"},
  {id:"website",  icon:"fas fa-globe",     color:"#aaa"},
  {id:"email",    icon:"fas fa-envelope",  color:"#aaa"},
];

let socials = {}, customLinks = [], selected = null;

async function load() {
  const res = await apiRequest("/api/profile/me");
  if (!res || !res.ok) { toast("Failed to load links", "error"); return; }
  const p = await res.json();
  if (p.avatar) { const a = document.getElementById("sidebarAvatar"); if (a) a.innerHTML = `<img src="${p.avatar}" alt="">`; }
  (p.socialLinks  || []).forEach(l => { socials[l.platform] = l.url; });
  customLinks = p.customLinks || [];
  renderGrid();
  renderCustom();
}

function renderGrid() {
  const el = document.getElementById("socialGrid");
  if (!el) return;
  el.innerHTML = SOCIALS.map(s =>
    `<button class="social-icon-btn ${selected === s.id ? "selected" : ""}" title="${s.id}" onclick="selectSocial('${s.id}')">
       <i class="${s.icon}" style="color:${s.color}"></i>
     </button>`
  ).join("");
}

function selectSocial(id) {
  selected = selected === id ? null : id;
  renderGrid();
  const row = document.getElementById("urlInputRow");
  const lbl = document.getElementById("urlLabel");
  const inp = document.getElementById("urlInput");
  if (!row || !lbl || !inp) return;
  if (selected) {
    row.style.display = "block";
    lbl.textContent   = selected.charAt(0).toUpperCase() + selected.slice(1);
    inp.value         = socials[selected] || "";
    inp.oninput       = () => { socials[selected] = inp.value.trim(); };
    inp.focus();
  } else {
    row.style.display = "none";
  }
}

function addCustomLink() {
  customLinks.push({ title: "Custom URL", url: "", icon: "fas fa-link" });
  renderCustom();
  // Auto-focus the new title input
  const cards = document.querySelectorAll(".custom-link-card");
  const last  = cards[cards.length - 1];
  if (last) { const inp = last.querySelector("input"); if (inp) inp.focus(); }
}

function renderCustom() {
  const el = document.getElementById("customLinks");
  if (!el) return;
  if (customLinks.length === 0) {
    el.innerHTML = `<div style="padding:14px 16px;font-size:.78rem;color:var(--text-3)">No custom links yet. Click "Add Custom URL" above.</div>`;
    return;
  }
  el.innerHTML = customLinks.map((l, i) => `
    <div class="custom-link-card">
      <div class="custom-link-header">
        <i class="fas fa-grip-vertical" style="color:var(--text-3);cursor:grab"></i>
        <span class="custom-link-header-title">
          <input value="${l.title || ""}" oninput="customLinks[${i}].title=this.value"
            style="background:transparent;border:none;outline:none;color:var(--text);font-size:.83rem;font-weight:600;width:100%"
            placeholder="Link title">
        </span>
        <div class="custom-link-header-actions">
          <button title="Open" onclick="customLinks[${i}].url&&window.open(customLinks[${i}].url,'_blank')"><i class="fas fa-eye"></i></button>
          <button class="del" title="Delete" onclick="customLinks.splice(${i},1);renderCustom()"><i class="fas fa-trash"></i></button>
        </div>
      </div>
      <div class="custom-link-url">
        <input value="${l.url || ""}" oninput="customLinks[${i}].url=this.value" placeholder="https://…"
          style="background:transparent;border:none;outline:none;color:var(--text-3);font-size:.79rem;width:100%">
      </div>
    </div>`
  ).join("");
}

async function save() {
  const btn = document.querySelector("[onclick='save()']");
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>'; }
  try {
    const socialLinks = Object.entries(socials).filter(([, v]) => v).map(([k, v]) => ({ platform: k, url: v }));
    const filtered    = customLinks.filter(l => l.title && l.url);
    const res = await apiRequest("/api/profile/me", {
      method: "PUT",
      body:   JSON.stringify({ socialLinks, customLinks: filtered })
    });
    if (res && res.ok) toast("Links saved!", "success");
    else toast("Failed to save links", "error");
  } catch (err) {
    toast("Save failed", "error");
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Save'; }
  }
}

load();
