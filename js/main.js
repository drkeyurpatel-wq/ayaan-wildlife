// ============================================================
// AYAAN PATEL — Wildlife Photography Site
// ============================================================

// ---------- NAV (mobile toggle + scroll bg) ----------
const nav = document.querySelector('.nav');
const navToggle = document.querySelector('.nav-toggle');
const navLinks = document.querySelector('.nav-links');

if (navToggle) {
  navToggle.addEventListener('click', () => {
    navLinks.classList.toggle('open');
    navToggle.textContent = navLinks.classList.contains('open') ? 'Close' : 'Menu';
  });
}

window.addEventListener('scroll', () => {
  if (window.scrollY > 50) nav.classList.add('scrolled');
  else nav.classList.remove('scrolled');
});

// Highlight current page in nav
document.querySelectorAll('.nav-links a').forEach(link => {
  const linkPage = link.getAttribute('href');
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  if (linkPage === currentPage) link.classList.add('active');
});

// ---------- SCROLL REVEAL ----------
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.12, rootMargin: '0px 0px -50px 0px' });

document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

// ---------- FEATURED GRID (Home page) ----------
function renderFeatured() {
  const grid = document.getElementById('featured-grid');
  if (!grid) return;

  const featured = PHOTOS.filter(p => p.featured).slice(0, 5);
  const classes = ['feat-a', 'feat-b', 'feat-c', 'feat-d', 'feat-e'];

  grid.innerHTML = featured.map((p, i) => `
    <div class="feat ${classes[i] || 'feat-c'}" data-index="${PHOTOS.indexOf(p)}">
      <img src="${p.src}" alt="${p.title}" loading="lazy"/>
      <div class="feat-caption">
        <div class="species">${p.title}</div>
        <div class="location">${PARKS[p.park]?.name || p.park}</div>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.feat').forEach(el => {
    el.addEventListener('click', () => openLightbox(PHOTOS[+el.dataset.index]));
  });
}

// ---------- GALLERY (with filters) ----------
let activePark = 'all';
let activeSpecies = 'all';

function renderGalleryFilters() {
  const parkBar = document.getElementById('park-filters');
  const speciesBar = document.getElementById('species-filters');
  if (!parkBar || !speciesBar) return;

  // Park chips
  const parksUsed = [...new Set(PHOTOS.map(p => p.park))];
  parkBar.innerHTML = `
    <button class="chip active" data-filter="park" data-val="all">All Parks</button>
    ${parksUsed.map(k => `
      <button class="chip" data-filter="park" data-val="${k}">${PARKS[k]?.name.split(' ')[0] || k}</button>
    `).join('')}
  `;

  // Species chips
  const speciesUsed = [...new Set(PHOTOS.map(p => p.species))];
  speciesBar.innerHTML = `
    <button class="chip active" data-filter="species" data-val="all">All Species</button>
    ${speciesUsed.map(k => `
      <button class="chip" data-filter="species" data-val="${k}">${SPECIES[k] || k}</button>
    `).join('')}
  `;

  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const type = chip.dataset.filter;
      const val = chip.dataset.val;
      // toggle active state within group
      document.querySelectorAll(`.chip[data-filter="${type}"]`).forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      if (type === 'park') activePark = val;
      else activeSpecies = val;
      renderGallery();
    });
  });
}

function renderGallery() {
  const grid = document.getElementById('gallery-grid');
  if (!grid) return;

  const filtered = PHOTOS.filter(p => {
    return (activePark === 'all' || p.park === activePark)
        && (activeSpecies === 'all' || p.species === activeSpecies);
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="empty-state">No photos match these filters yet. Try a different combination.</div>`;
    return;
  }

  grid.innerHTML = filtered.map(p => {
    const idx = PHOTOS.indexOf(p);
    return `
      <div class="gallery-item" data-index="${idx}">
        <img src="${p.src}" alt="${p.title}" loading="lazy"/>
        <div class="overlay">
          <div class="species">${p.title}</div>
          <div class="meta">${PARKS[p.park]?.name || p.park}</div>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.gallery-item').forEach(el => {
    el.addEventListener('click', () => openLightbox(PHOTOS[+el.dataset.index]));
  });
}

// ---------- LIGHTBOX ----------
function openLightbox(photo) {
  let lb = document.getElementById('lightbox');
  if (!lb) {
    lb = document.createElement('div');
    lb.id = 'lightbox';
    lb.className = 'lightbox';
    lb.innerHTML = `
      <button class="lightbox-close" aria-label="Close">Close ✕</button>
      <img id="lb-img" src="" alt=""/>
      <div class="lightbox-caption">
        <div class="species" id="lb-species"></div>
        <div class="meta" id="lb-meta"></div>
      </div>
    `;
    document.body.appendChild(lb);
    lb.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
    lb.addEventListener('click', (e) => { if (e.target === lb) closeLightbox(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });
  }
  document.getElementById('lb-img').src = photo.src;
  document.getElementById('lb-img').alt = photo.title;
  document.getElementById('lb-species').textContent = photo.title;
  document.getElementById('lb-meta').textContent =
    `${PARKS[photo.park]?.name || photo.park}${photo.caption ? ' · ' + photo.caption : ''}`;
  lb.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  const lb = document.getElementById('lightbox');
  if (lb) lb.classList.remove('open');
  document.body.style.overflow = '';
}

// ---------- INIT ----------
document.addEventListener('DOMContentLoaded', () => {
  renderFeatured();
  renderGalleryFilters();
  renderGallery();
});
