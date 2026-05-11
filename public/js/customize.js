/* customize.js */
var _profile = null;

document.addEventListener("DOMContentLoaded", async function() {
  if (!requireAuth()) return;
  document.getElementById("app").innerHTML = buildSidebar("customize");

  var res = await apiRequest("/api/profile/me");
  if (!res || !res.ok) { toast("Failed to load profile", "error"); return; }
  _profile = await res.json();
  populateForm(_profile);
  updatePreview();
});

function populateForm(p) {
  // Avatar
  if (p.avatar) {
    var img = document.getElementById("avatarPreview");
    var ph  = document.getElementById("avatarPlaceholder");
    if (img) { img.src = p.avatar; img.classList.add("show"); }
    if (ph)  ph.style.display = "none";
  }

  // Info
  setVal("displayName",  p.displayName || "");
  setVal("bio",          p.bio         || "");
  setVal("location",     p.location    || "");

  // Colors
  var accent = p.accentColor || "#a855f7";
  var text   = p.textColor   || "#ffffff";
  var bg     = p.backgroundColor || "#050508";
  setVal("accentColor", accent); setVal("accentHex", accent);
  setVal("textColor",   text);   setVal("textHex",   text);
  setVal("backgroundColor", bg); setVal("bgHex",     bg);

  // Background type
  var bgType = p.backgroundType || "solid";
  setVal("backgroundType", bgType);
  handleBgTypeChange();
  if (bgType === "gradient" && p.background) setVal("gradientValue", p.background);
  if (bgType === "image"    && p.background) setVal("backgroundImage", p.background);

  // Effects
  setVal("usernameEffect",  (p.usernameEffect || "none"));
  setVal("profileLayout",   (p.profileLayout  || "default"));
  setVal("effectAnimation", (p.effects && p.effects.animation) || "fadeIn");
  setChecked("glowUsername",   p.glowSettings && p.glowSettings.username !== false);
  setChecked("glowSocials",    p.glowSettings && p.glowSettings.socials  !== false);
  setChecked("glowBadges",     p.glowSettings && p.glowSettings.badges   !== false);
  setChecked("effectParticles",p.effects && p.effects.particles);
  setChecked("effectGlow",     p.effects ? p.effects.glow !== false : true);
}

function setVal(id, val) {
  var el = document.getElementById(id);
  if (el) el.value = val;
}
function setChecked(id, val) {
  var el = document.getElementById(id);
  if (el) el.checked = !!val;
}

function handleBgTypeChange() {
  var type = (document.getElementById("backgroundType") || {}).value || "solid";
  var sections = { solid: "solidSection", gradient: "gradientSection", image: "imageSection" };
  Object.keys(sections).forEach(function(k) {
    var el = document.getElementById(sections[k]);
    if (el) el.style.display = k === type ? "" : "none";
  });
}

function updatePreview() {
  var container = document.getElementById("profilePreview");
  if (!container) return;

  var displayName = (document.getElementById("displayName") || {}).value || "Username";
  var bio         = (document.getElementById("bio")         || {}).value || "Your bio goes here";
  var accent      = (document.getElementById("accentColor") || {}).value || "#a855f7";
  var textColor   = (document.getElementById("textColor")   || {}).value || "#ffffff";
  var bgType      = (document.getElementById("backgroundType") || {}).value || "solid";
  var bgColor     = (document.getElementById("backgroundColor") || {}).value || "#050508";
  var effect      = (document.getElementById("usernameEffect") || {}).value || "none";

  // Build background style
  var bgStyle = "";
  if (bgType === "solid")    bgStyle = "background:" + bgColor + ";";
  else if (bgType === "gradient") bgStyle = "background:" + ((document.getElementById("gradientValue")||{}).value || bgColor) + ";";
  else if (bgType === "image") {
    var imgUrl = (document.getElementById("backgroundImage")||{}).value;
    bgStyle = imgUrl ? "background:url(" + imgUrl + ") center/cover no-repeat;" : "background:" + bgColor + ";";
  }

  // Username effect class
  var effectClass = "";
  if (effect === "gradient") effectClass = "effect-gradient";
  else if (effect === "glow") effectClass = "effect-glow";
  else if (effect === "rainbow") effectClass = "effect-rainbow";
  else if (effect === "glitch") effectClass = "effect-glitch";

  // Avatar
  var avatarImg = document.getElementById("avatarPreview");
  var avatarSrc = (avatarImg && avatarImg.src && avatarImg.classList.contains("show")) ? avatarImg.src : "";
  var avatarHtml = avatarSrc
    ? '<img src="' + avatarSrc + '" style="width:80px;height:80px;border-radius:50%;object-fit:cover;border:3px solid ' + accent + '">'
    : '<div class="avatar-preview-placeholder" style="width:80px;height:80px;border-radius:50%;background:rgba(168,85,247,.2);display:flex;align-items:center;justify-content:center;font-size:2.5rem;border:3px solid ' + accent + '40">👤</div>';

  container.style.cssText = bgStyle + "min-height:400px;border-radius:var(--radius-xl);overflow:hidden;";
  container.innerHTML =
    '<div style="display:flex;flex-direction:column;align-items:center;gap:.75rem;padding:2rem 1rem;width:100%">' +
      avatarHtml +
      '<div class="' + effectClass + '" style="font-size:1.3rem;font-weight:900;color:' + textColor + ';text-align:center">' + displayName + '</div>' +
      '<div style="font-size:.85rem;color:' + textColor + '99;text-align:center;max-width:200px">' + bio + '</div>' +
      '<div style="display:flex;gap:.5rem;margin-top:.25rem">' +
        '<div style="width:36px;height:36px;border-radius:50%;background:' + accent + '22;border:1px solid ' + accent + '44;display:flex;align-items:center;justify-content:center;color:' + accent + ';font-size:.9rem">𝕏</div>' +
        '<div style="width:36px;height:36px;border-radius:50%;background:' + accent + '22;border:1px solid ' + accent + '44;display:flex;align-items:center;justify-content:center;color:' + accent + ';font-size:.9rem">in</div>' +
      '</div>' +
    '</div>';
}

async function handleAvatarUpload(input) {
  if (!input.files || !input.files[0]) return;
  var file = input.files[0];
  if (file.size > 8 * 1024 * 1024) { toast("File too large (max 8MB)", "error"); return; }

  var preview = document.getElementById("avatarPreview");
  var ph      = document.getElementById("avatarPlaceholder");

  // Show local preview immediately
  var reader = new FileReader();
  reader.onload = function(e) {
    if (preview) { preview.src = e.target.result; preview.classList.add("show"); }
    if (ph) ph.style.display = "none";
    updatePreview();
  };
  reader.readAsDataURL(file);

  // Upload to server
  var formData = new FormData();
  formData.append("avatar", file);
  var res = await apiRequest("/api/profile/avatar", { method: "POST", body: formData });
  if (res && res.ok) {
    var data = await res.json();
    if (data.avatar && preview) preview.src = data.avatar;
    toast("Avatar uploaded!", "success");
  } else {
    toast("Avatar upload failed", "error");
  }
}

async function saveCustomization() {
  var bgType = (document.getElementById("backgroundType")||{}).value || "solid";
  var bg = "";
  if (bgType === "solid")    bg = (document.getElementById("backgroundColor")||{}).value || "#050508";
  else if (bgType === "gradient") bg = (document.getElementById("gradientValue")||{}).value || "";
  else if (bgType === "image")    bg = (document.getElementById("backgroundImage")||{}).value || "";

  var payload = {
    displayName:     (document.getElementById("displayName")||{}).value || "",
    bio:             (document.getElementById("bio")||{}).value || "",
    location:        (document.getElementById("location")||{}).value || "",
    accentColor:     (document.getElementById("accentColor")||{}).value || "#a855f7",
    textColor:       (document.getElementById("textColor")||{}).value || "#ffffff",
    backgroundColor: (document.getElementById("backgroundColor")||{}).value || "#050508",
    backgroundType:  bgType,
    background:      bg,
    profileLayout:   (document.getElementById("profileLayout")||{}).value || "default",
    usernameEffect:  (document.getElementById("usernameEffect")||{}).value || "none",
    glowSettings: {
      username: !!(document.getElementById("glowUsername")||{}).checked,
      socials:  !!(document.getElementById("glowSocials")||{}).checked,
      badges:   !!(document.getElementById("glowBadges")||{}).checked
    },
    effects: {
      particles: !!(document.getElementById("effectParticles")||{}).checked,
      glow:      !!(document.getElementById("effectGlow")||{}).checked,
      animation: (document.getElementById("effectAnimation")||{}).value || "fadeIn"
    }
  };

  var res = await apiRequest("/api/profile/me", { method: "PUT", body: JSON.stringify(payload) });
  if (res && res.ok) {
    var data = await res.json();
    var user = getUser();
    if (user) {
      user.displayName = data.displayName;
      user.avatar      = data.avatar;
      localStorage.setItem("user", JSON.stringify(user));
    }
    toast("Profile saved!", "success");
  } else {
    toast("Failed to save", "error");
  }
}
