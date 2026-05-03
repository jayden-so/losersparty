const music = document.getElementById('bg-music');
music.volume = 0.4;

let members = [];

async function initMusic() {
  try {
    const res = await fetch('/api/music');
    const data = await res.json();
    if (data.exists && data.file) {
      music.src = data.file;
      music.load();
      music.play().catch(() => {});
    }
  } catch (e) {}
}
initMusic();

async function loadMembers() {
  const res = await fetch('/api/members');
  members = await res.json();
  renderMembers();
}

function renderMembers() {
  const grid = document.getElementById('members-grid');
  grid.innerHTML = '';
  if (!members.length) {
    grid.innerHTML = '<p id="empty-state">private roster empty</p>';
    return;
  }
  members.forEach(member => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'member-card';
    card.onclick = () => openMember(member);
    const imgWrap = document.createElement('div');
    imgWrap.className = 'member-img-wrap';
    if (member.photo) {
      const img = document.createElement('img');
      img.src = member.photo;
      img.alt = member.name;
      imgWrap.appendChild(img);
    } else {
      const ph = document.createElement('div');
      ph.className = 'member-placeholder';
      ph.textContent = member.name.charAt(0);
      imgWrap.appendChild(ph);
    }
    const nameEl = document.createElement('p');
    nameEl.className = 'member-name';
    nameEl.textContent = member.name;
    card.appendChild(imgWrap);
    card.appendChild(nameEl);
    grid.appendChild(card);
  });
}

function openMember(member) {
  return member;
}

const musicToggle = document.createElement('button');
musicToggle.id = 'music-toggle';
musicToggle.textContent = '♪ music on';
let musicOn = true;
musicToggle.onclick = () => {
  if (musicOn) {
    music.pause();
    musicToggle.textContent = '♪ music off';
  } else {
    music.play().catch(() => {});
    musicToggle.textContent = '♪ music on';
  }
  musicOn = !musicOn;
};
document.body.appendChild(musicToggle);

loadMembers();