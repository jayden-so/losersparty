document.addEventListener("DOMContentLoaded", async () => {
  if (!requireAuth()) return;
  document.getElementById("app").innerHTML = buildSidebar("account");

  const res = await apiRequest("/api/profile/me");
  if (!res || !res.ok) { toast("Failed to load profile", "error"); return; }
  const p = await res.json();

  // Avatar
  if (p.avatar) {
    const a = document.getElementById("sidebarAvatar");
    if (a) a.innerHTML = `<img src="${p.avatar}" alt="">`;
  }

  const user = getUser();
  const set  = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; };
  const txt  = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

  set("fieldUsername",    p.username   || user?.username || "");
  set("fieldDisplayName", p.displayName|| "");
  set("fieldEmail",       p.email      || user?.email   || "");
  txt("statViews",        p.profileViews || 0);
  txt("statVisitors",     Math.floor((p.profileViews || 0) * 0.7));
  txt("statJoined",       p.createdAt ? new Date(p.createdAt).toLocaleDateString() : "—");
  txt("statLinks",        (p.socialLinks || []).length);

  drawChart();
});

function drawChart() {
  const el = document.getElementById("chart");
  if (!el) return;
  el.innerHTML = "";
  for (let i = 0; i < 14; i++) {
    const b = document.createElement("div");
    b.style.cssText = `flex:1;border-radius:3px 3px 0 0;background:var(--accent);opacity:.7;min-height:4px;height:${Math.max(8, Math.random() * 80)}%`;
    el.appendChild(b);
  }
}

async function saveDisplayName() {
  const el  = document.getElementById("fieldDisplayName");
  const val = el ? el.value.trim() : "";
  if (!val) return;
  const res = await apiRequest("/api/profile/me", { method: "PUT", body: JSON.stringify({ displayName: val }) });
  if (res && res.ok) toast("Display name saved!", "success");
  else toast("Failed to save", "error");
}
