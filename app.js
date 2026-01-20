
// ====== Konfigurasi ======
const LB_COORD = { lat: -8.4869, lon: 119.8877 };

// Daftar destinasi di sekitar Labuan Bajo (judul Wikipedia EN)
// Anda bisa menambah/mengurangi judul di sini:
const DEST_TITLES = [
  "Labuan_Bajo",
  "Komodo_National_Park",
  "Padar",
  "Pink_Beach,_Komodo",
  "Batu_Cermin_Cave",
  "Kelor_Island",
  "Rinca",
  "Kanawa_Island"
];

// Endpoint Wikipedia REST API (tanpa API key)
const WIKI_SUMMARY = (title) =>
  `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;

// Endpoint Open-Meteo (tanpa API key)
const OPEN_METEO_URL = `https://api.open-meteo.com/v1/forecast?latitude=${LB_COORD.lat}&longitude=${LB_COORD.lon}&current=temperature_2m,weather_code&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`;

// State
let items = [];     // data destinasi dari Wikipedia
let filtered = [];  // hasil filter pencarian
let page = 1;
let limit = 4;

// Elemen DOM
const listEl     = document.getElementById('list');
const loadingEl  = document.getElementById('loading');
const alertEl    = document.getElementById('alert');
const searchEl   = document.getElementById('searchInput');
const limitEl    = document.getElementById('limitSelect');
const refreshBtn = document.getElementById('refreshBtn');
const prevBtn    = document.getElementById('prevBtn');
const nextBtn    = document.getElementById('nextBtn');
const pageInfo   = document.getElementById('pageInfo');

// Cuaca DOM
const weatherBox     = document.getElementById('weatherBox');
const weatherLoading = document.getElementById('weatherLoading');
const weatherError   = document.getElementById('weatherError');
const tempNowEl      = document.getElementById('tempNow');
const weatherSumEl   = document.getElementById('weatherSummary');
const weatherMetaEl  = document.getElementById('weatherMeta');
const forecastRow    = document.getElementById('forecastRow');

// Modal
const modal       = document.getElementById('modal');
const detailImg   = document.getElementById('detailImg');
const detailTitle = document.getElementById('detailTitle');
const detailBody  = document.getElementById('detailBody');
const detailWiki  = document.getElementById('detailWiki');
const detailMaps  = document.getElementById('detailMaps');

// ====== Utils ======
const show = (el, style='flex') => { el.style.display = style; };
const hide = (el) => { el.style.display = 'none'; };
const showAlert = (msg) => { alertEl.textContent = msg; alertEl.hidden = false; };
const clearAlert = () => { alertEl.hidden = true; alertEl.textContent = ''; };

// Debounce sederhana
function debounce(fn, delay=300) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

function capitalizeSentence(s=''){ return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

function weatherCodeToText(code){
  // Ringkas: mapping umum Open-Meteo (WMO code)
  const map = {
    0: "Cerah", 1: "Cerah sebagian", 2: "Berawan sebagian", 3: "Berawan",
    45: "Berkabut", 48: "Kabut membeku",
    51: "Gerimis ringan", 53: "Gerimis", 55: "Gerimis lebat",
    56: "Gerimis beku ringan", 57: "Gerimis beku",
    61: "Hujan ringan", 63: "Hujan", 65: "Hujan lebat",
    66: "Hujan beku ringan", 67: "Hujan beku",
    71: "Salju ringan", 73: "Salju", 75: "Salju lebat",
    77: "Butiran salju",
    80: "Hujan lokal ringan", 81: "Hujan lokal", 82: "Hujan lokal lebat",
    85: "Salju lokal ringan", 86: "Salju lokal lebat",
    95: "Badai petir", 96: "Badai petir + hujan es ringan", 99: "Badai petir + hujan es"
  };
  return map[code] ?? "Cuaca tidak diketahui";
}

function toGMapsQuery(title){
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(title + " Labuan Bajo")}`;
}

// ====== Fetch Wikipedia ======
async function fetchDestinations() {
  clearAlert();
  show(loadingEl);
  try {
    const promises = DEST_TITLES.map(t =>
      fetch(WIKI_SUMMARY(t)).then(r => {
        if (!r.ok) throw new Error(`Wiki HTTP ${r.status}`);
        return r.json();
      }).catch(err => ({ _error: true, title: t, err }))
    );
    const results = await Promise.all(promises);

    // Normalisasi data
    items = results
      .filter(r => !r._error && (r.type === 'standard' || r.type === 'disambiguation' || r.extract))
      .map(r => ({
        key: r.title || r.normalizedtitle || r.displaytitle || r.titles?.normalized || 'Untitled',
        title: r.title || r.displaytitle || 'Untitled',
        extract: r.extract || '',
        thumbnail: r.thumbnail?.source || r.originalimage?.source || '',
        wikipedia: r.content_urls?.desktop?.page || r.content_urls?.mobile?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(r.title || '')}`,
        description: r.description || '',
      }));

    if (items.length === 0) {
      showAlert('Tidak ada data destinasi yang berhasil dimuat dari Wikipedia.');
    }

    // Awal: tanpa filter
    filtered = items.slice();
    page = 1;
    render();
  } catch (err) {
    console.error(err);
    showAlert('Gagal memuat destinasi dari Wikipedia. Coba muat ulang atau periksa koneksi.');
  } finally {
    hide(loadingEl);
  }
}

function cardTemplate(item) {
  const img = item.thumbnail ? `<img class="thumb" src="${item.thumbnail}" alt="${item.title}">` : `<div class="thumb" style="display:flex;align-items:center;justify-content:center;color:#64748b">Tidak ada gambar</div>`;
  const summary = item.extract ? item.extract.substring(0, 180) + (item.extract.length > 180 ? '…' : '') : '—';
  return `
    <li class="card">
      ${img}
      <h3>${item.title}</h3>
      <p>${summary}</p>
      <div class="meta">${item.description || 'Destinasi Labuan Bajo & sekitarnya'}</div>
      <div class="actions">
        <button class="btn" data-action="detail" data-title="${encodeURIComponent(item.title)}">Lihat Detail</button>
        <a class="btn alt" href="${item.wikipedia}" target="_blank" rel="noopener">Wikipedia</a>
        <a class="btn" href="${toGMapsQuery(item.title)}" target="_blank" rel="noopener">Google Maps</a>
      </div>
    </li>
  `;
}

function render() {
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  page = Math.min(page, totalPages);

  const start = (page - 1) * limit;
  const slice = filtered.slice(start, start + limit);

  listEl.innerHTML = slice.map(cardTemplate).join('');
  pageInfo.textContent = `Halaman ${page} dari ${totalPages} • ${total} destinasi`;
  prevBtn.disabled = page <= 1;
  nextBtn.disabled = page >= totalPages;

  document.querySelectorAll('[data-action="detail"]').forEach(btn => {
    btn.addEventListener('click', () => openDetail(decodeURIComponent(btn.dataset.title)));
  });
}

function applySearch() {
  const q = searchEl.value.trim().toLowerCase();
  filtered = !q ? items.slice() :
    items.filter(d =>
      d.title.toLowerCase().includes(q) ||
      d.extract.toLowerCase().includes(q) ||
      d.description.toLowerCase().includes(q)
    );
  page = 1;
  render();
}

// ====== Modal ======
function openDetail(title) {
  const item = items.find(x => x.title === title);
  if (!item) return;
  if (item.thumbnail) {
    detailImg.src = item.thumbnail; detailImg.alt = item.title; detailImg.style.display = 'block';
  } else {
    detailImg.src = ''; detailImg.alt = ''; detailImg.style.display = 'none';
  }
  detailTitle.textContent = item.title;
  detailBody.textContent  = item.extract || 'Tidak ada ringkasan.';
  detailWiki.href = item.wikipedia;
  detailMaps.href = toGMapsQuery(item.title);

  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
}
function closeModal() {
  modal.classList.remove('show');
  modal.setAttribute('aria-hidden', 'true');
}
modal.addEventListener('click', (e) => { if (e.target.dataset.close === 'true') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// ====== Cuaca (Open-Meteo) ======
async function fetchWeather(){
  weatherError.hidden = true;
  weatherBox.hidden = true;
  show(weatherLoading, 'inline-flex');
  try {
    const res = await fetch(OPEN_METEO_URL);
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = await res.json();

    const currentTemp = data.current?.temperature_2m;
    const currentCode = data.current?.weather_code;
    tempNowEl.textContent = `${Math.round(currentTemp)}°C`;
    weatherSumEl.textContent = weatherCodeToText(currentCode);

    // 3 hari ke depan
    const days = (data.daily?.time || []).slice(0, 3);
    const maxT = (data.daily?.temperature_2m_max || []).slice(0, 3);
    const minT = (data.daily?.temperature_2m_min || []).slice(0, 3);
    const wCode= (data.daily?.weather_code || []).slice(0, 3);

    forecastRow.innerHTML = days.map((d, i) => {
      const dt = new Date(d);
      const dayName = dt.toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short' });
      return `
        <div class="box">
          <div class="small muted">${dayName}</div>
          <div style="margin:6px 0">${weatherCodeToText(wCode[i])}</div>
          <div class="small">Max ${Math.round(maxT[i])}° • Min ${Math.round(minT[i])}°</div>
        </div>
      `;
    }).join('');

    hide(weatherLoading);
    weatherBox.hidden = false;
  } catch (err) {
    console.error(err);
    hide(weatherLoading);
    weatherError.textContent = 'Gagal memuat cuaca dari Open‑Meteo.';
    weatherError.hidden = false;
  }
}

// ====== Event listeners ======
searchEl.addEventListener('input', debounce(applySearch, 250));
limitEl.addEventListener('change', () => { limit = parseInt(limitEl.value, 10); page = 1; render(); });
refreshBtn.addEventListener('click', () => { fetchDestinations(); fetchWeather(); });
prevBtn.addEventListener('click', () => { if (page>1){ page--; render(); }});
nextBtn.addEventListener('click', () => { page++; render(); });

// ====== Init ======
fetchDestinations();
fetchWeather();
