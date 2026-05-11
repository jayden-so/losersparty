const API = "";

function getToken()  { return (localStorage.getItem("token") || "").trim() || null; }
function getUser()   { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } }
function getCurrentUser() { return getUser(); }
function isAuthed()  { return !!getToken(); }
function logout()    { localStorage.clear(); window.location.href = "/login.html"; }

async function apiRequest(endpoint, opts = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opts.headers || {})
  };

  try {
    const url = endpoint.startsWith("http") ? endpoint : API + endpoint;
    const res = await fetch(url, { ...opts, headers });

    if (res.status === 401) {
      localStorage.clear();
      toast("Session expired — please log in again", "error");
      setTimeout(() => { window.location.href = "/login.html"; }, 1500);
    }

    return res;
  } catch (err) {
    console.error("[apiRequest]", endpoint, err.message);
    toast("Network error — check your connection", "error");
    return null;
  }
}

// ── Toast ─────────────────────────────────────────────────────────────────────
function toast(msg, type = "info") {
  let c = document.getElementById("toastContainer");
  if (!c) {
    c = document.createElement("div");
    c.id = "toastContainer";
    c.className = "toast-container";
    document.body.appendChild(c);
  }

  const t = document.createElement("div");
  t.className = `toast ${type}`;
  const icons = { success: "✓", error: "!", info: "i", warning: "!" };
  t.innerHTML = `<span>${icons[type] || "i"}</span><span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 300); }, 4000);
}

function showToast(msg, type = "info") { toast(msg, type); }

// ── requireAuth ───────────────────────────────────────────────────────────────
function requireAuth() {
  if (!isAuthed()) {
    window.location.href = "/login.html";
    return false;
  }
  return true;
}

// ── Sidebar ───────────────────────────────────────────────────────────────────
function buildSidebar(activePage) {
  const user = getUser();
  const pages = [
    { id: "account",    icon: "fas fa-user",        label: "Account",    href: "/dashboard.html",
      subs: [{ label: "Overview", href: "/dashboard.html" }, { label: "Analytics", href: "/dashboard.html" }, { label: "Badges", href: "/badges.html" }, { label: "Settings", href: "/dashboard.html" }] },
    { id: "customize",  icon: "fas fa-paint-brush", label: "Customize",  href: "/customize.html" },
    { id: "links",      icon: "fas fa-link",        label: "Links",      href: "/links.html" },
    { id: "premium",    icon: "fas fa-gem",         label: "Premium",    href: "/premium.html",
      subs: [{ label: "General", href: "/premium.html" }, { label: "Layout Settings", href: "/premium.html" }, { label: "Profile Metadata", href: "/premium.html" }] },
    { id: "image-host", icon: "fas fa-images",      label: "Image Host", href: "/image-host.html" },
    { id: "templates",  icon: "fas fa-th-large",    label: "Templates",  href: "/templates.html" }
  ];

  let nav = "";
  for (const p of pages) {
    const active = activePage === p.id;
    if (p.subs) {
      nav += `
        <button class="nav-item ${active ? "active" : ""}" type="button" onclick="this.nextElementSibling.style.display=this.nextElementSibling.style.display==='none'?'flex':'none';this.querySelector('.nav-arrow').classList.toggle('open')">
          <i class="${p.icon}"></i><span>${p.label}</span><i class="fas fa-chevron-down nav-arrow ${active ? "open" : ""}"></i>
        </button>
        <div class="nav-sub" style="display:${active ? "flex" : "none"};flex-direction:column">
          ${p.subs.map(s => `<a href="${s.href}" class="nav-sub-item">${s.label}</a>`).join("")}
        </div>`;
    } else {
      nav += `<a href="${p.href}" class="nav-item ${active ? "active" : ""}"><i class="${p.icon}"></i><span>${p.label}</span></a>`;
    }
  }

  const username = user?.username || "";
  return `
    <aside class="sidebar">
      <div class="sidebar-brand"><a href="/"><div class="brand-icon">✦</div><span>reminiscent</span></a></div>
      <nav class="sidebar-nav">${nav}</nav>
      <div class="sidebar-footer">
        <div class="sidebar-footer-label">Have a question or need support?</div>
        <a href="https://discord.gg/" target="_blank" rel="noopener" class="sidebar-footer-btn"><i class="fas fa-question-circle"></i><span>Help Center</span></a>
        <div class="sidebar-footer-label">Check out your page</div>
        <a href="/${username}" class="sidebar-footer-btn" target="_blank" rel="noopener"><i class="fas fa-external-link-alt"></i><span>My Page</span></a>
        <button class="sidebar-footer-btn share" type="button" onclick="navigator.clipboard.writeText(location.origin+'/${username}').then(()=>toast('Link copied!','success')).catch(()=>toast('Copy failed','error'))">
          <i class="fas fa-share-alt"></i><span>Share Your Profile</span>
        </button>
        <div class="sidebar-user" onclick="logout()" title="Log out">
          <div class="sidebar-user-avatar" id="sidebarAvatar">👤</div>
          <div style="min-width:0">
            <div class="sidebar-user-name">${username || "user"}</div>
            <div class="sidebar-user-sub">USD 0.00</div>
          </div>
          <div style="color:var(--text-3);font-size:.75rem;margin-left:auto;flex-shrink:0"><i class="fas fa-ellipsis-h"></i></div>
        </div>
      </div>
    </aside>`;
}
