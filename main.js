// ============================================================
// NYC — Carnet de voyage — logique principale
// ============================================================

const DAY_COLORS = {
  J1: '#B23A2E', J2: '#8FB8C9', J3: '#E3A857', J4: '#7E9B76',
  J5: '#D98A88', J6: '#5B6B78', J7: '#B8802E', J8: '#4F7E92'
};

let currentDay = 'J1';
let map = null;
let dayLayers = {};

function fmtLabel(v){ return (v === null || v === undefined) ? '' : String(v); }

// ---------- Tabs ----------
function initTabs(){
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.tab;
      document.getElementById('tab-' + target).classList.add('active');
      if(target === 'map'){
        initMapIfNeeded();
        setTimeout(() => map && map.invalidateSize(), 80);
      }
    });
  });
}

// ---------- Day selector ----------
function initDaySelector(){
  const el = document.getElementById('daySelector');
  el.innerHTML = window.DAYS_ORDER.map(d => {
    const meta = window.DAYS_META[d];
    const shortDate = meta.date.replace(' 2026','').replace('juillet','juil.').replace('août','août');
    return `<button class="day-btn" data-day="${d}">
      <span class="d-num">${d}</span>
      <span class="d-date">${shortDate}</span>
    </button>`;
  }).join('');
  el.querySelectorAll('.day-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentDay = btn.dataset.day;
      renderDaySelectorState();
      renderTimeline(currentDay);
    });
  });
  renderDaySelectorState();
}
function renderDaySelectorState(){
  document.querySelectorAll('.day-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.day === currentDay);
  });
}

// ---------- Reservation badge ----------
function reservationBadge(item){
  if(item.reservation_link){
    return `<a class="tag tag-resa-link" href="${item.reservation_link}" target="_blank" rel="noopener">🎟️ Réserver</a>`;
  }
  const t = item.reservation_text;
  if(!t) return '';
  if(t === 'Non'){
    return `<span class="tag tag-resa-non">✔ Pas de réservation</span>`;
  }
  if(t === 'Oui'){
    return `<span class="tag tag-resa-oui">⚠ Réservation requise</span>`;
  }
  return `<span class="tag tag-resa-info">ℹ ${t}</span>`;
}
function prixBadge(item){
  if(!item.prix || item.prix === '-' ) return '';
  return `<span class="tag tag-prix">💰 ${item.prix}</span>`;
}

// ---------- Timeline (Tab 1) ----------
function activityCardHTML(item, rot){
  let photo;
  if(item.photos && item.photos.length){
    photo = `<div class="card-photo gallery" style="--rot:${rot}deg">` +
      item.photos.map(p => `<img src="images/${p}" alt="${item.activite}" loading="lazy">`).join('') +
      `</div>`;
  } else if(item.photo){
    photo = `<div class="card-photo" style="--rot:${rot}deg"><img src="images/${item.photo}" alt="${item.activite}" loading="lazy"></div>`;
  } else {
    photo = `<div class="card-photo placeholder" style="--rot:${rot}deg">🗽</div>`;
  }

  const lieuHTML = item.lieu_label
    ? (item.lieu_link
        ? `<a class="pin-link" href="${item.lieu_link}" target="_blank" rel="noopener">📍 ${item.lieu_label}</a>`
        : `<span class="plain-lieu">📍 ${item.lieu_label}</span>`)
    : '';

  const precisions = item.precisions ? `<p class="precisions">${escapeHTML(item.precisions)}</p>` : '';

  return `
  <div class="activity-card">
    ${photo}
    <div class="card-body">
      <span class="stamp-time">${item.horaire || ''}</span>
      <h3>${item.activite || ''}</h3>
      ${lieuHTML}
      ${precisions}
      <div class="tags">${reservationBadge(item)}${prixBadge(item)}</div>
    </div>
  </div>`;
}

function escapeHTML(s){
  const d = document.createElement('div');
  d.innerText = s;
  return d.innerHTML;
}

function renderTimeline(day){
  const items = window.ITINERARY.filter(i => i.jour === day);
  const heading = document.getElementById('dayHeading');
  const meta = window.DAYS_META[day];
  heading.innerHTML = `<h2>${meta.titre}</h2><p>${meta.date}</p>`;

  const container = document.getElementById('timeline');
  let html = '';
  let i = 0;
  let rotToggle = -1.5;
  while(i < items.length){
    const item = items[i];
    if(item.alt_group){
      // gather all items sharing this alt_group
      const group = [];
      let j = i;
      while(j < items.length && items[j].alt_group === item.alt_group){
        group.push(items[j]); j++;
      }
      const cards = group.map(g => activityCardHTML(g, (rotToggle *= -1)));
      html += `
        <div class="activity-row alt-wrapper">
          <span class="stamp-time" style="margin-bottom:10px;display:inline-block;">${item.horaire || ''}</span>
          <div class="alt-badge">À choisir — une option ou l'autre</div>
          <div class="alt-grid">
            ${cards[0]}
            <div class="alt-divider">OU</div>
            ${cards[1] || ''}
          </div>
        </div>`;
      i = j;
    } else {
      html += `<div class="activity-row">${activityCardHTML(item, (rotToggle *= -1))}</div>`;
      i++;
    }
  }
  container.innerHTML = html;
}

// ---------- Map (Tab 2) ----------
function initMapIfNeeded(){
  if(map) return;
  map = L.map('map', { scrollWheelZoom: true }).setView([40.746, -73.978], 12);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    subdomains: 'abcd', maxZoom: 19
  }).addTo(map);

  window.DAYS_ORDER.forEach(d => { dayLayers[d] = L.layerGroup().addTo(map); });

  window.ITINERARY.forEach(item => {
    if(!item.coords) return;
    const color = DAY_COLORS[item.jour];
    const marker = L.circleMarker(item.coords, {
      radius: 8, color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.95
    });
    const thumb = item.photo || (item.photos && item.photos[0]);
    const photo = thumb ? `<img src="images/${thumb}" alt="">` : '';
    marker.bindPopup(`
      <div class="map-popup">
        ${photo}
        <div class="mp-time">${item.jour} · ${item.horaire || ''}</div>
        <h4>${item.activite}</h4>
        <p>${item.lieu_label || ''}</p>
      </div>
    `);
    marker.addTo(dayLayers[item.jour]);
  });

  renderMapLegend();
}

function renderMapLegend(){
  const el = document.getElementById('mapLegend');
  el.innerHTML = window.DAYS_ORDER.map(d => `
    <div class="legend-chip" data-day="${d}">
      <span class="legend-dot" style="background:${DAY_COLORS[d]}"></span> ${d}
    </div>
  `).join('');
  el.querySelectorAll('.legend-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const d = chip.dataset.day;
      const layer = dayLayers[d];
      if(map.hasLayer(layer)){
        map.removeLayer(layer);
        chip.classList.add('off');
      } else {
        map.addLayer(layer);
        chip.classList.remove('off');
      }
    });
  });
}

// ---------- Récap (Tab 3) ----------
function renderRecap(){
  const el = document.getElementById('recapGrid');
  el.innerHTML = window.DAYS_ORDER.map(d => {
    const meta = window.DAYS_META[d];
    const items = window.ITINERARY.filter(i => i.jour === d);
    const list = items.map(i => `<li>${i.activite}</li>`).join('');
    return `
      <div class="recap-card">
        <h3>${meta.titre.replace(/^JOUR \d+ — /,'')}</h3>
        <span class="r-date">${d} · ${meta.date}</span>
        <ul class="recap-list">${list}</ul>
      </div>`;
  }).join('');
}

// ---------- Init ----------
document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initDaySelector();
  renderTimeline(currentDay);
  renderRecap();
});
