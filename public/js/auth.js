/* auth.js — Shared utilities: auth, sidebar, toast, search, dark mode, loader */

/* ── Theme ─────────────────────────────────────────────────── */
(function() {
  var saved = localStorage.getItem("theme") || "dark";
  document.documentElement.setAttribute("data-theme", saved);
})();

function toggleTheme() {
  var current = document.documentElement.getAttribute("data-theme");
  var next    = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("theme", next);
  // Update all theme toggle icons
  document.querySelectorAll(".theme-toggle-btn i").forEach(function(icon) {
    icon.className = next === "dark" ? "fas fa-sun" : "fas fa-moon";
  });
}

/* ── Auth helpers ───────────────────────────────────────────── */
function getToken() { return localStorage.getItem("token"); }
function getUser()  {
  try { return JSON.parse(localStorage.getItem("user")); }
  catch(e) { return null; }
}
function isAuthed() { return !!getToken(); }

function requireAuth() {
  if (!isAuthed()) {
    window.location.href = "/login.html";
    return false;
  }
  return true;
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.href = "/login.html";
}

/* ── API helper ─────────────────────────────────────────────── */
async function apiRequest(url, options) {
  options = options || {};
  var headers = options.headers || {};
  var token = getToken();
  if (token) headers["Authorization"] = "Bearer " + token;
  if (!headers["Content-Type"] && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  options.headers = headers;
  try {
    var res = await fetch(url, options);
    if (res.status === 401) {
      logout();
      return null;
    }
    return res;
  } catch(e) {
    console.error("API error:", e);
    return null;
  }
}

/* ── Toast system ───────────────────────────────────────────── */
var _toastContainer = null;

function _ensureToastContainer() {
  if (!_toastContainer) {
    _toastContainer = document.createElement("div");
    _toastContainer.className = "toast-container";
    _toastContainer.setAttribute("role", "status");
    _toastContainer.setAttribute("aria-live", "polite");
    document.body.appendChild(_toastContainer);
  }
  return _toastContainer;
}

function toast(message, type, duration) {
  type     = type     || "info";
  duration = duration || 3500;
  var icons = { success: "fa-check", error: "fa-times", warning: "fa-exclamation", info: "fa-info" };
  var container = _ensureToastContainer();
  var el = document.createElement("div");
  el.className = "toast toast-" + type;
  el.innerHTML =
    '<div class="toast-icon"><i class="fas ' + (icons[type]||"fa-info") + '"></i></div>' +
    '<div class="toast-msg">' + message + '</div>' +
    '<button class="toast-close" aria-label="Dismiss">&times;</button>';
  el.querySelector(".toast-close").addEventListener("click", function() { dismissToast(el); });
  container.appendChild(el);
  requestAnimationFrame(function() {
    requestAnimationFrame(function() { el.classList.add("show"); });
  });
  setTimeout(function() { dismissToast(el); }, duration);
  return el;
}

function dismissToast(el) {
  el.classList.remove("show");
  el.classList.add("hide");
  setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); }, 350);
}

/* ── Global loader ──────────────────────────────────────────── */
var _loader = null;
function showLoader(msg) {
  if (!_loader) {
    _loader = document.createElement("div");
    _loader.className = "global-loader";
    _loader.innerHTML =
      '<div class="loader-inner">' +
        '<div class="loader-brand" aria-hidden="true">✦</div>' +
        '<div class="loader-spinner"></div>' +
        '<div class="loader-msg" id="loaderMsg">Loading…</div>' +
      '</div>';
    document.body.appendChild(_loader);
  }
  if (msg) document.getElementById("loaderMsg").textContent = msg;
  _loader.classList.add("active");
}
function hideLoader() {
  if (_loader) _loader.classList.remove("active");
}

/* ── Search overlay ─────────────────────────────────────────── */
var _searchOverlay = null;
var _searchTimeout = null;

function _buildSearchOverlay() {
  if (_searchOverlay) return;
  _searchOverlay = document.createElement("div");
  _searchOverlay.className = "search-overlay";
  _searchOverlay.setAttribute("role", "dialog");
  _searchOverlay.setAttribute("aria-modal", "true");
  _searchOverlay.setAttribute("aria-label", "Search profiles");
  _searchOverlay.innerHTML =
    '<div class="search-modal">' +
      '<div class="search-input-wrap">' +
        '<i class="fas fa-search search-icon-left" aria-hidden="true"></i>' +
        '<input type="text" class="search-input" id="searchInput" placeholder="Search profiles…" autocomplete="off" aria-label="Search profiles">' +
        '<button class="search-close-btn" onclick="closeSearch()" aria-label="Close search">Esc</button>' +
      '</div>' +
      '<div class="search-results" id="searchResults"><div class="search-empty">Start typing to search…</div></div>' +
      '<div class="search-hint"><kbd>↵</kbd> to visit · <kbd>Esc</kbd> to close</div>' +
    '</div>';
  document.body.appendChild(_searchOverlay);
  _searchOverlay.addEventListener("click", function(e) {
    if (e.target === _searchOverlay) closeSearch();
  });
  document.getElementById("searchInput").addEventListener("input", function() {
    clearTimeout(_searchTimeout);
    _searchTimeout = setTimeout(function() { doSearch(document.getElementById("searchInput").value); }, 300);
  });
}

function openSearch() {
  _buildSearchOverlay();
  _searchOverlay.classList.add("active");
  setTimeout(function() { document.getElementById("searchInput").focus(); }, 50);
}

function closeSearch() {
  if (_searchOverlay) _searchOverlay.classList.remove("active");
}

async function doSearch(query) {
  var resultsEl = document.getElementById("searchResults");
  if (!query || query.trim().length < 1) {
    resultsEl.innerHTML = '<div class="search-empty">Start typing to search…</div>';
    return;
  }
  resultsEl.innerHTML = '<div class="search-loading"><i class="fas fa-spinner fa-spin"></i> Searching…</div>';
  try {
    var res = await fetch("/api/search?q=" + encodeURIComponent(query.trim()));
    if (!res.ok) throw new Error("Search failed");
    var results = await res.json();
    if (!results.length) {
      resultsEl.innerHTML = '<div class="search-empty">No profiles found for "' + query + '"</div>';
      return;
    }
    resultsEl.innerHTML = results.map(function(r) {
      var avatarHtml = r.avatar
        ? '<img src="' + r.avatar + '" alt="' + r.username + '">'
        : '<span style="font-size:1.2rem">👤</span>';
      return '<a href="/' + r.username + '" class="search-result-item" onclick="closeSearch()">' +
        '<div class="search-result-avatar">' + avatarHtml + '</div>' +
        '<div>' +
          '<div class="search-result-name">' + (r.displayName || r.username) + '</div>' +
          '<div class="search-result-user">@' + r.username + '</div>' +
          (r.bio ? '<div class="search-result-bio">' + r.bio + '</div>' : '') +
        '</div>' +
        '<i class="fas fa-arrow-right search-result-arrow"></i>' +
      '</a>';
    }).join("");
  } catch(e) {
    resultsEl.innerHTML = '<div class="search-empty">Search error. Try again.</div>';
  }
}

/* ── Keyboard shortcuts ─────────────────────────────────────── */
document.addEventListener("keydown", function(e) {
  if ((e.metaKey || e.ctrlKey) && e.key === "k") {
    e.preventDefault();
    openSearch();
  }
  if (e.key === "Escape") {
    closeSearch();
  }
});

/* ── Sidebar builder ────────────────────────────────────────── */
function buildSidebar(activePage) {
  var user = getUser();
  var theme = document.documentElement.getAttribute("data-theme") || "dark";
  var themeIcon = theme === "dark" ? "fa-sun" : "fa-moon";

  var navItems = [
    { id: "dashboard", href: "/dashboard.html",  icon: "fa-home",        label: "Dashboard" },
    { id: "customize", href: "/customize.html",  icon: "fa-paint-brush", label: "Customize" },
    { id: "links",     href: "/links.html",      icon: "fa-link",        label: "Links" },
    { id: "badges",    href: "/badges.html",     icon: "fa-medal",       label: "Badges" },
    { id: "premium",   href: "/premium.html",    icon: "fa-gem",         label: "Premium" },
  ];

  if (user && user.isAdmin) {
    navItems.push({ id: "admin", href: "/admin.html", icon: "fa-shield-alt", label: "Admin" });
  }

  var navHtml = navItems.map(function(item) {
    var cls = item.id === activePage ? "nav-item active" : "nav-item";
    return '<a href="' + item.href + '" class="' + cls + '" aria-current="' + (item.id === activePage ? "page" : "false") + '">' +
      '<i class="fas ' + item.icon + '" aria-hidden="true"></i>' +
      item.label +
    '</a>';
  }).join("");

  var avatarHtml = (user && user.avatar)
    ? '<img src="' + user.avatar + '" alt="' + (user.username||"") + '">'
    : '👤';

  return '<aside class="sidebar" id="mainSidebar" role="navigation" aria-label="Main navigation">' +
    '<div class="sidebar-brand">' +
      '<a href="/dashboard.html"><span class="brand-icon" aria-hidden="true">✦</span> reminiscent</a>' +
      '<button class="sidebar-mobile-close" onclick="closeMobileSidebar()" aria-label="Close menu">' +
        '<i class="fas fa-times"></i>' +
      '</button>' +
    '</div>' +
    '<button class="sidebar-search-btn" onclick="openSearch()" aria-label="Search profiles (Ctrl+K)">' +
      '<i class="fas fa-search" aria-hidden="true"></i> Search…' +
      '<kbd aria-label="Keyboard shortcut">⌘K</kbd>' +
    '</button>' +
    '<nav class="sidebar-nav">' + navHtml + '</nav>' +
    '<div class="sidebar-footer">' +
      '<div class="sidebar-footer-actions">' +
        '<button class="sidebar-footer-icon-btn theme-toggle-btn" onclick="toggleTheme()" aria-label="Toggle theme">' +
          '<i class="fas ' + themeIcon + '" aria-hidden="true"></i>' +
        '</button>' +
        '<a href="/' + (user ? user.username : '') + '" target="_blank" rel="noopener" class="sidebar-footer-icon-btn" aria-label="View your profile">' +
          '<i class="fas fa-external-link-alt" aria-hidden="true"></i>' +
        '</a>' +
        '<button class="sidebar-footer-icon-btn" onclick="logout()" aria-label="Log out">' +
          '<i class="fas fa-sign-out-alt" aria-hidden="true"></i>' +
        '</button>' +
      '</div>' +
      '<button class="sidebar-user" onclick="window.location.href=\'/dashboard.html\'" aria-label="Go to dashboard">' +
        '<div class="sidebar-user-avatar">' + avatarHtml + '</div>' +
        '<div>' +
          '<div class="sidebar-user-name">' + (user ? (user.displayName || user.username) : 'User') + '</div>' +
          '<div class="sidebar-user-sub">@' + (user ? user.username : '') + '</div>' +
        '</div>' +
      '</button>' +
    '</div>' +
  '</aside>' +
  '<div class="sidebar-overlay" id="sidebarOverlay" onclick="closeMobileSidebar()"></div>' +
  '<button class="mobile-menu-btn" onclick="openMobileSidebar()" aria-label="Open menu" aria-expanded="false">' +
    '<i class="fas fa-bars" aria-hidden="true"></i>' +
  '</button>';
}

function openMobileSidebar() {
  var s = document.getElementById("mainSidebar");
  var o = document.getElementById("sidebarOverlay");
  var b = document.querySelector(".mobile-menu-btn");
  if (s) s.classList.add("open");
  if (o) o.classList.add("active");
  if (b) b.setAttribute("aria-expanded", "true");
}

function closeMobileSidebar() {
  var s = document.getElementById("mainSidebar");
  var o = document.getElementById("sidebarOverlay");
  var b = document.querySelector(".mobile-menu-btn");
  if (s) s.classList.remove("open");
  if (o) o.classList.remove("active");
  if (b) b.setAttribute("aria-expanded", "false");
}

/* ── Intersection observer for scroll animations ────────────── */
(function() {
  var observer = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  function observeElements() {
    document.querySelectorAll(".animate-on-scroll").forEach(function(el) {
      observer.observe(el);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", observeElements);
  } else {
    observeElements();
  }
})();
