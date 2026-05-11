/* dashboard.js */
document.addEventListener("DOMContentLoaded", async function() {
  if (!requireAuth()) return;

  // Build sidebar
  document.getElementById("app").innerHTML = buildSidebar("dashboard");

  var user = getUser();
  if (!user) { logout(); return; }

  // Show admin link if admin
  var adminLink = document.getElementById("adminLink");
  if (adminLink && user.isAdmin) adminLink.style.display = "";

  // Set profile URL
  var host = window.location.origin;
  var profileUrl = host + "/" + user.username;
  var urlEl = document.getElementById("profileUrl");
  if (urlEl) urlEl.textContent = profileUrl;

  // Set view profile button
  var viewBtn = document.getElementById("viewProfileBtn");
  if (viewBtn) viewBtn.href = "/" + user.username;

  // Load profile data
  var res = await apiRequest("/api/profile/me");
  if (!res || !res.ok) { toast("Failed to load profile", "error"); return; }
  var profile = await res.json();

  // Update stored user with latest data
  var storedUser = getUser();
  if (storedUser) {
    storedUser.avatar      = profile.avatar;
    storedUser.displayName = profile.displayName;
    localStorage.setItem("user", JSON.stringify(storedUser));
  }

  // Populate stats
  var views = profile.profileViews || 0;
  animateNumber("statViews",    views);
  animateNumber("statVisitors", Math.round(views * 0.7));
  animateNumber("statLinks",    (profile.socialLinks||[]).length + (profile.customLinks||[]).length);
  var joined = profile.createdAt ? new Date(profile.createdAt).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "—";
  var joinedEl = document.getElementById("statJoined");
  if (joinedEl) joinedEl.textContent = joined;

  // Build chart
  buildChart(views);

  // Populate edit fields
  var fieldUsername    = document.getElementById("fieldUsername");
  var fieldEmail       = document.getElementById("fieldEmail");
  var fieldDisplayName = document.getElementById("fieldDisplayName");
  var fieldBio         = document.getElementById("fieldBio");
  var bioCount         = document.getElementById("bioCount");

  if (fieldUsername)    fieldUsername.value    = profile.username || "";
  if (fieldEmail)       fieldEmail.value       = profile.email    || "";
  if (fieldDisplayName) fieldDisplayName.value = profile.displayName || "";
  if (fieldBio) {
    fieldBio.value = profile.bio || "";
    if (bioCount) bioCount.textContent = (profile.bio||"").length + " / 200 characters";
  }
});

function animateNumber(id, target) {
  var el = document.getElementById(id);
  if (!el) return;
  var start = 0;
  var duration = 800;
  var startTime = null;
  function step(ts) {
    if (!startTime) startTime = ts;
    var progress = Math.min((ts - startTime) / duration, 1);
    var eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(start + (target - start) * eased).toLocaleString();
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function buildChart(totalViews) {
  var container = document.getElementById("chart");
  if (!container) return;
  var days = 14;
  var data = [];
  for (var i = 0; i < days; i++) {
    var base = Math.max(1, Math.round(totalViews / days));
    data.push(Math.max(0, base + Math.round((Math.random() - 0.5) * base * 0.8)));
  }
  var max = Math.max.apply(null, data) || 1;
  container.innerHTML = data.map(function(val, i) {
    var pct = Math.round((val / max) * 100);
    return '<div class="chart-col" title="Day ' + (i+1) + ': ' + val + ' views">' +
      '<div class="chart-bar" style="height:' + pct + '%;animation-delay:' + (i * 40) + 'ms"></div>' +
    '</div>';
  }).join("");
}

function copyProfileLink() {
  var user = getUser();
  if (!user) return;
  var url = window.location.origin + "/" + user.username;
  navigator.clipboard.writeText(url).then(function() {
    toast("Profile link copied!", "success");
  }).catch(function() {
    toast("Could not copy link", "error");
  });
}

async function saveDisplayName() {
  var val = (document.getElementById("fieldDisplayName").value || "").trim();
  if (!val) { toast("Display name cannot be empty", "warning"); return; }
  var res = await apiRequest("/api/profile/me", {
    method: "PUT",
    body: JSON.stringify({ displayName: val })
  });
  if (res && res.ok) {
    var data = await res.json();
    var user = getUser();
    if (user) { user.displayName = data.displayName; localStorage.setItem("user", JSON.stringify(user)); }
    toast("Display name saved!", "success");
  } else {
    toast("Failed to save", "error");
  }
}

async function saveBio() {
  var val = (document.getElementById("fieldBio").value || "").trim();
  var res = await apiRequest("/api/profile/me", {
    method: "PUT",
    body: JSON.stringify({ bio: val })
  });
  if (res && res.ok) {
    toast("Bio saved!", "success");
  } else {
    toast("Failed to save", "error");
  }
}
