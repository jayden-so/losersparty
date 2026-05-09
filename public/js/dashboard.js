document.addEventListener("DOMContentLoaded", async () => {
  requireAuth();
  document.getElementById("app").innerHTML = buildSidebar("account");

  const res = await apiRequest("/api/profile/me");
  if (!res.ok) { toast("Failed to load profile", "error"); return; }
  const p = await res.json();

  if (p.avatar) {
    const a = document.getElementById("sidebarAvatar");
    if (a) a.innerHTML = `<img src="${p.avatar}" alt="">`;
  }

  const user = getUser();
  document.getElementById("fieldUsername").value = p.username || user?.username || "";
  document.getElementById("fieldDisplayName").value = p.displayName || "";
  document.getElementById("fieldEmail").value = p.email || user?.email || "";
  document.getElementById("statViews").textContent = p.profileViews || 0;
  document.getElementById("statVisitors").textContent = Math.floor((p.profileViews || 0) * 0.7);
  document.getElementById("statJoined").textContent = p.createdAt ? new Date(p.createdAt).toLocaleDateString() : "—";
  document.getElementById("statLinks").textContent = (p.socialLinks || []).length;

  drawChart();
});

function drawChart() {
  const el = document.getElementById("chart");
  if (!el) return;
  el.innerHTML = "";
  for (let i = 0; i < 14; i++) {
    const b = document.createElement("div");
    b.style.cssText = `flex:1;border-radius:3px 3px 0 0;background:var(--accent);opacity:0.7;min-height:4px;height:${Math.max(8, Math.random() * 80)}%`;
    el.appendChild(b);
  }
}

async function saveDisplayName() {
  const v = document.getElementById("fieldDisplayName").value;
  const res = await apiRequest("/api/profile/me", { method: "PUT", body: JSON.stringify({ displayName: v }) });
  if (res.ok) toast("Saved!", "success"); else toast("Failed", "error");
}
