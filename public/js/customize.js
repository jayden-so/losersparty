// public/js/customize.js
let profileData = {};

/**
 * Helper to validate if a response is actual JSON
 */
async function getJsonOrError(res) {
  const contentType = res.headers.get("content-type");
  if (res.ok && contentType && contentType.includes("application/json")) {
    return await res.json();
  } else {
    // If it's not JSON, it's likely an HTML error page (404/500)
    const text = await res.text();
    console.error("Server Response:", text);
    throw new Error(`Server returned ${res.status}: Expected JSON but received HTML.`);
  }
}

async function loadProfile() {
  try {
    const res = await apiRequest("/api/profile/me");
    if (!res) return;

    const data = await getJsonOrError(res);
    profileData = data;

    // UI population
    const set = (id, val) => { 
      const el = document.getElementById(id); 
      if (el) el.value = val || ""; 
    };
    
    set("profileDescription", data.bio);
    set("profileLocation",    data.location);
    set("songTitle",          data.songTitle);
    set("usernameEffect",     data.usernameEffect || "none");
    set("profileLayout",      data.profileLayout  || "default");
    set("accentColor",        data.accentColor    || "#f59e0b");
    set("backgroundColor",    data.backgroundColor|| "#0a0a0f");

    if (data.background) showUploadPreview("bgPreview",     data.background, "image");
    if (data.avatar)     showUploadPreview("avatarPreview", data.avatar,     "image");
    if (data.songUrl)    showUploadPreview("audioPreview",  data.songUrl,    "audio");
    if (data.cursor)     showUploadPreview("cursorPreview", data.cursor,     "image");

    // Restore glow buttons
    if (data.glowSettings) {
      ["username","socials","badges"].forEach(k => {
        if (data.glowSettings[k]) {
          const btn = document.getElementById("glow" + k.charAt(0).toUpperCase() + k.slice(1));
          if (btn) btn.classList.add("active");
        }
      });
    }
  } catch (err) {
    console.error("[loadProfile] Error:", err);
    toast("Profile sync error. Check console.", "error");
  }
}

function showUploadPreview(previewId, url, type) {
  const el = document.getElementById(previewId);
  if (!el) return;
  if (type === "image") {
    el.innerHTML = `<img src="${url}" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;">`;
  } else if (type === "audio") {
    el.innerHTML = `<audio controls style="width:100%;margin-top:8px"><source src="${url}"></audio>`;
  } else if (type === "video") {
    el.innerHTML = `<video controls style="width:100%;border-radius:8px"><source src="${url}"></video>`;
  }
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload  = () => resolve(r.result);
    r.onerror = () => reject(new Error("File read failed"));
    r.readAsDataURL(file);
  });
}

async function uploadFile(event, previewId, field) {
  const file = event.target.files[0];
  if (!file) return;

  if (file.size > 8 * 1024 * 1024) {
    toast("Max file size is 8MB", "error");
    event.target.value = "";
    return;
  }

  toast("Uploading…", "info");
  try {
    const base64 = await readFileAsDataURL(file);
    const res = await apiRequest("/api/upload", {
      method: "POST",
      body: JSON.stringify({ file: base64, name: file.name })
    });
    
    if (!res) return;
    const data = await getJsonOrError(res);

    profileData[field] = data.url;
    const type = file.type.startsWith("audio") ? "audio" : file.type.startsWith("video") ? "video" : "image";
    showUploadPreview(previewId, data.url, type);
    toast("Uploaded!", "success");
  } catch (err) {
    console.error("[uploadFile] Error:", err);
    toast(err.message || "Upload failed", "error");
  } finally {
    event.target.value = "";
  }
}

async function saveAllCustomization() {
  const btn = document.querySelector("[onclick='saveAllCustomization()']");
  const originalHtml = btn ? btn.innerHTML : '';
  
  if (btn) { 
    btn.disabled = true; 
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving…'; 
  }

  try {
    const get = id => { const el = document.getElementById(id); return el ? el.value : undefined; };
    
    // Update profileData with current input values
    profileData.bio             = get("profileDescription");
    profileData.location        = get("profileLocation");
    profileData.songTitle       = get("songTitle");
    profileData.usernameEffect  = get("usernameEffect");
    profileData.profileLayout   = get("profileLayout");
    profileData.accentColor     = get("accentColor");
    profileData.backgroundColor = get("backgroundColor");

    const res = await apiRequest("/api/profile/me", { 
      method: "PUT", 
      body: JSON.stringify(profileData) 
    });
    
    if (!res) return;
    await getJsonOrError(res);
    
    toast("Profile updated successfully!", "success");
  } catch (err) {
    console.error("[save] Error:", err);
    toast(err.message || "Failed to save changes", "error");
  } finally {
    if (btn) { 
      btn.disabled = false; 
      btn.innerHTML = originalHtml || '<i class="fas fa-save"></i> Save Changes'; 
    }
  }
}

function toggleGlow(part) {
  const btn = document.getElementById("glow" + part.charAt(0).toUpperCase() + part.slice(1));
  if (!btn) return;
  
  btn.classList.toggle("active");
  if (!profileData.glowSettings) profileData.glowSettings = {};
  profileData.glowSettings[part] = btn.classList.contains("active");
}

// Wire inputs
function wire(id, previewId, field) {
  const el = document.getElementById(id);
  if (el) el.addEventListener("change", e => uploadFile(e, previewId, field));
}

wire("bgFileInput",     "bgPreview",     "background");
wire("avatarFileInput", "avatarPreview", "avatar");
wire("audioFileInput",  "audioPreview",  "songUrl");
wire("cursorFileInput", "cursorPreview", "cursor");

// Initialize
document.addEventListener("DOMContentLoaded", () => {
    loadProfile();
});
