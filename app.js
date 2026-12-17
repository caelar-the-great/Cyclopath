const DB_NAME = 'cyclopath-db';
const DB_VERSION = 1;
const STORE_NAME = 'vehicles';

let vehicles = [];
let currentFilter = 'all';
let activeIndex = 0;
let pendingImageDataUrl = '';

// --- IndexedDB helpers ---
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllVehicles() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function putVehicle(vehicle) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(vehicle);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function removeVehicle(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- DOM refs ---
const carousel = document.getElementById('carousel');
const dots = document.getElementById('dots');
const specCard = document.getElementById('specCard');
const specType = document.getElementById('specType');
const specName = document.getElementById('specName');
const specSubtitle = document.getElementById('specSubtitle');
const specGrid = document.getElementById('specGrid');
const emptyState = document.getElementById('emptyState');

const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const vehicleForm = document.getElementById('vehicleForm');
const vehicleIdInput = document.getElementById('vehicleId');
const imageInput = document.getElementById('imageInput');
const imagePreview = document.getElementById('imagePreview');
const uploadPlaceholder = document.getElementById('uploadPlaceholder');
const nameInput = document.getElementById('nameInput');
const typeInput = document.getElementById('typeInput');
const subtypeInput = document.getElementById('subtypeInput');
const yearInput = document.getElementById('yearInput');
const modelInput = document.getElementById('modelInput');
const customFieldsList = document.getElementById('customFieldsList');
const deleteBtn = document.getElementById('deleteBtn');

function getFiltered() {
  if (currentFilter === 'all') return vehicles;
  return vehicles.filter((v) => v.type === currentFilter);
}

function render() {
  const list = getFiltered();

  if (list.length === 0) {
    emptyState.classList.remove('hidden');
    carousel.innerHTML = '';
    dots.innerHTML = '';
    specCard.classList.add('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  if (activeIndex >= list.length) activeIndex = list.length - 1;
  if (activeIndex < 0) activeIndex = 0;

  carousel.innerHTML = '';
  dots.innerHTML = '';

  list.forEach((v, idx) => {
    const slide = document.createElement('div');
    slide.className = 'slide' + (idx === activeIndex ? ' active' : '');
    slide.onclick = () => {
      slide.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    };

    if (v.image) {
      const img = document.createElement('img');
      img.src = v.image;
      img.alt = v.name;
      img.className = 'sticker-img';
      slide.appendChild(img);
    } else {
      const ph = document.createElement('div');
      ph.className = 'sticker-placeholder';
      ph.textContent = v.type;
      slide.appendChild(ph);
    }
    carousel.appendChild(slide);

    const dot = document.createElement('div');
    dot.className = 'dot' + (idx === activeIndex ? ' active' : '');
    dots.appendChild(dot);
  });

  renderSpec(list[activeIndex]);
}

function renderSpec(v) {
  if (!v) {
    specCard.classList.add('hidden');
    return;
  }
  specCard.classList.remove('hidden');
  specType.textContent = v.type;
  specName.textContent = v.name;
  specSubtitle.textContent = [v.year, v.subtype].filter(Boolean).join(' · ') || 'No subtype / year';

  const items = [];
  if (v.model) items.push({ key: 'Model #', val: v.model });
  if (v.year) items.push({ key: 'Year', val: v.year });
  if (v.subtype) items.push({ key: 'Subtype', val: v.subtype });
  (v.customFields || []).forEach((f) => {
    if (f.key || f.val) items.push(f);
  });

  specGrid.innerHTML = '';
  items.forEach((item) => {
    const box = document.createElement('div');
    box.className = 'spec-item';
    box.innerHTML = `<div class="spec-label"></div><div class="spec-value"></div>`;
    box.querySelector('.spec-label').textContent = item.key || 'Field';
    box.querySelector('.spec-value').textContent = item.val || '—';
    specGrid.appendChild(box);
  });
}

// Track which slide is centered while swiping
let scrollTimer;
carousel.addEventListener('scroll', () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    const slides = [...carousel.querySelectorAll('.slide')];
    if (!slides.length) return;
    const center = carousel.scrollLeft + carousel.offsetWidth / 2;
    let closest = 0;
    let minDiff = Infinity;
    slides.forEach((slide, idx) => {
      const slideCenter = slide.offsetLeft + slide.offsetWidth / 2;
      const diff = Math.abs(center - slideCenter);
      if (diff < minDiff) {
        minDiff = diff;
        closest = idx;
      }
    });
    if (closest !== activeIndex) {
      activeIndex = closest;
      slides.forEach((s, i) => s.classList.toggle('active', i === activeIndex));
      [...dots.children].forEach((d, i) => d.classList.toggle('active', i === activeIndex));
      renderSpec(getFiltered()[activeIndex]);
    }
  }, 50);
});

// Keyboard arrow support (great on PC)
carousel.addEventListener('keydown', (e) => {
  const slides = carousel.querySelectorAll('.slide');
  if (e.key === 'ArrowRight' && activeIndex < slides.length - 1) {
    slides[activeIndex + 1].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  } else if (e.key === 'ArrowLeft' && activeIndex > 0) {
    slides[activeIndex - 1].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }
});

// Filters
document.querySelectorAll('.filter-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    currentFilter = chip.dataset.filter;
    activeIndex = 0;
    render();
    carousel.scrollLeft = 0;
  });
});

// Custom field rows in modal
function addCustomFieldRow(key = '', val = '') {
  const row = document.createElement('div');
  row.className = 'custom-field-row';
  row.innerHTML = `
    <input type="text" placeholder="Field (e.g. Tire PSI)" class="cf-key" />
    <input type="text" placeholder="Value (e.g. 65)" class="cf-val" />
    <button type="button" class="icon-btn remove-cf" title="Remove">✕</button>
  `;
  row.querySelector('.cf-key').value = key;
  row.querySelector('.cf-val').value = val;
  row.querySelector('.remove-cf').onclick = () => row.remove();
  customFieldsList.appendChild(row);
}

document.getElementById('addFieldBtn').onclick = () => addCustomFieldRow();

// Modal open/close
function openModal(vehicle = null) {
  vehicleForm.reset();
  customFieldsList.innerHTML = '';
  pendingImageDataUrl = vehicle?.image || '';

  if (vehicle) {
    modalTitle.textContent = 'Edit Vehicle';
    vehicleIdInput.value = vehicle.id;
    nameInput.value = vehicle.name || '';
    typeInput.value = vehicle.type || 'bike';
    subtypeInput.value = vehicle.subtype || '';
    yearInput.value = vehicle.year || '';
    modelInput.value = vehicle.model || '';
    (vehicle.customFields || []).forEach((f) => addCustomFieldRow(f.key, f.val));
    deleteBtn.classList.remove('hidden');
  } else {
    modalTitle.textContent = 'Add Vehicle';
    vehicleIdInput.value = '';
    if (currentFilter !== 'all') typeInput.value = currentFilter;
    deleteBtn.classList.add('hidden');
  }

  if (pendingImageDataUrl) {
    imagePreview.src = pendingImageDataUrl;
    imagePreview.classList.remove('hidden');
    uploadPlaceholder.classList.add('hidden');
  } else {
    imagePreview.classList.add('hidden');
    uploadPlaceholder.classList.remove('hidden');
  }

  modal.classList.remove('hidden');
}

function closeModal() {
  modal.classList.add('hidden');
}

document.getElementById('addBtn').onclick = () => openModal(null);
document.getElementById('editBtn').onclick = () => openModal(getFiltered()[activeIndex]);
document.getElementById('closeModalBtn').onclick = closeModal;
document.querySelector('.modal-backdrop').onclick = closeModal;

imageInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    pendingImageDataUrl = reader.result;
    imagePreview.src = pendingImageDataUrl;
    imagePreview.classList.remove('hidden');
    uploadPlaceholder.classList.add('hidden');
  };
  reader.readAsDataURL(file);
});

vehicleForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const customFields = [...customFieldsList.querySelectorAll('.custom-field-row')]
    .map((row) => ({
      key: row.querySelector('.cf-key').value.trim(),
      val: row.querySelector('.cf-val').value.trim(),
    }))
    .filter((f) => f.key || f.val);

  const id = vehicleIdInput.value || crypto.randomUUID();
  const vehicle = {
    id,
    name: nameInput.value.trim(),
    type: typeInput.value,
    subtype: subtypeInput.value.trim(),
    year: yearInput.value.trim(),
    model: modelInput.value.trim(),
    image: pendingImageDataUrl,
    customFields,
  };

  await putVehicle(vehicle);
  vehicles = await getAllVehicles();
  const newIdx = getFiltered().findIndex((v) => v.id === id);
  if (newIdx >= 0) activeIndex = newIdx;
  closeModal();
  render();
});

deleteBtn.onclick = async () => {
  const id = vehicleIdInput.value;
  if (!id) return;
  await removeVehicle(id);
  vehicles = await getAllVehicles();
  closeModal();
  render();
};

// Export / Import JSON backup
document.getElementById('exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify(vehicles, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cyclopath-backup.json';
  a.click();
};

document.getElementById('importBtn').onclick = () => {
  document.getElementById('importInput').click();
};

document.getElementById('importInput').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (Array.isArray(data)) {
      for (const v of data) {
        if (v.id && v.name) await putVehicle(v);
      }
      vehicles = await getAllVehicles();
      activeIndex = 0;
      render();
    }
  } catch {
    alert('Could not read that backup file.');
  }
  e.target.value = '';
};

// Register Service Worker for offline PWA
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Init
(async () => {
  vehicles = await getAllVehicles();
  render();
})();