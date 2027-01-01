const STORAGE_KEY = 'ruang-tertib-records-v1';
const CATEGORY_LABELS = {
  violations: 'Pelanggaran',
  madrasahViolations: 'Madrasah',
  permits: 'Perizinan'
};
const now = new Date();
const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
let toastTimer;
let records = loadRecords();
let activeView = 'dashboard';
let activeCategory = 'violations';
let editingId = null;

function loadRecords() {
  const empty = {
    violations: [],
    madrasahViolations: [],
    permits: [],
    complexes: [
      { code: 'A', name: 'Komplek A' },
      { code: 'B', name: 'Komplek B' },
      { code: 'C', name: 'Komplek C' }
    ]
  };
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return empty;
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.complexes)) throw new Error('Format data tidak sesuai.');
    for (const key of ['violations', 'madrasahViolations', 'permits']) {
      parsed[key] = Array.isArray(parsed[key]) ? parsed[key] : [];
    }
    return parsed;
  } catch (error) {
    console.error('Data lokal tidak dapat dibaca.', error);
    showToast('Data tersimpan tidak dapat dibaca. Penyimpanan baru belum dimulai.');
    return empty;
  }
}

function persistRecords() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch (error) {
    console.error('Data tidak dapat disimpan ke browser.', error);
    showToast('Penyimpanan gagal. Periksa ruang penyimpanan browser.');
    return false;
  }
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function escapeText(value) {
  return String(value ?? '');
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric'
  }).format(date);
}

function complexName(code) {
  return records.complexes.find((complex) => complex.code === code)?.name || '—';
}

function updateComplexOptions() {
  const options = records.complexes.map((complex) => {
    const option = document.createElement('option');
    option.value = complex.code;
    option.textContent = complex.name;
    return option;
  });
  const filter = document.querySelector('#complex-filter');
  const previous = filter.value;
  filter.replaceChildren(new Option('Semua komplek', 'all'), ...options.map((option) => option.cloneNode(true)));
  filter.value = [...filter.options].some((option) => option.value === previous) ? previous : 'all';
  const select = document.querySelector('#form-complex');
  select.replaceChildren(...options.map((option) => option.cloneNode(true)));
}

function updateDashboard() {
  const all = records.violations.concat(records.madrasahViolations, records.permits);
  document.querySelector('#metric-total').textContent = all.length;
  document.querySelector('#metric-violations').textContent = records.violations.length + records.madrasahViolations.length;
  document.querySelector('#metric-permits').textContent = records.permits.length;
  document.querySelector('#metric-complexes').textContent = records.complexes.length;
  for (const category of Object.keys(CATEGORY_LABELS)) {
    document.querySelector(`#count-${category}`).textContent = records[category].length;
  }
  updateComplexOptions();
  renderRecent();
  renderRecords();
  renderSummary();
  renderAdminView();
}

function appendCell(row, value) {
  const cell = document.createElement('td');
  cell.textContent = escapeText(value);
  row.append(cell);
}

function renderRecent() {
  const body = document.querySelector('#recent-body');
  const recent = records.violations.concat(records.madrasahViolations, records.permits)
    .sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')))
    .slice(0, 5);
  body.replaceChildren();
  recent.forEach((record) => {
    const row = document.createElement('tr');
    appendCell(row, formatDate(record.date || record.createdAt));
    appendCell(row, record.name);
    appendCell(row, complexName(record.complexCode));
    appendCell(row, CATEGORY_LABELS[record.category] || (record.description ? 'Perizinan' : 'Pelanggaran'));
    appendCell(row, record.description || record.note || record.type);
    body.append(row);
  });
  document.querySelector('#recent-empty').classList.toggle('hidden', recent.length > 0);
}

function renderRecords() {
  const isPermit = activeCategory === 'permits';
  const isMadrasah = activeCategory === 'madrasahViolations';
  const recordsHead = document.querySelector('#records-head');
  const headerRow = document.createElement('tr');
  const columns = isPermit
    ? ['Tanggal input', 'Nama', 'Komplek', 'Keterangan izin', 'Estimasi', 'Status', 'Aksi']
    : isMadrasah
      ? ['Tanggal input', 'Nama', 'Kelas', 'Komplek', 'Pelanggaran', 'Keterangan', 'Aksi']
      : ['Tanggal kejadian', 'Nama', 'Komplek', 'Pelanggaran', 'Keterangan', 'Aksi'];
  columns.forEach((label) => appendCell(headerRow, label));
  recordsHead.replaceChildren(headerRow);
  const keyword = document.querySelector('#search-input').value.trim().toLocaleLowerCase('id');
  const selectedComplex = document.querySelector('#complex-filter').value;
  const list = records[activeCategory].filter((record) =>
    (selectedComplex === 'all' || record.complexCode === selectedComplex)
      && Object.values(record).some((value) => String(value ?? '').toLocaleLowerCase('id').includes(keyword)));
  const body = document.querySelector('#records-body');
  body.replaceChildren();
  list.forEach((record) => {
    const row = document.createElement('tr');
    appendCell(row, formatDate(record.date || record.createdAt));
    appendCell(row, record.name);
    if (isMadrasah) appendCell(row, record.className);
    appendCell(row, complexName(record.complexCode));
    appendCell(row, isPermit ? record.description : record.type);
    if (isPermit) appendCell(row, record.estimate);
    if (isMadrasah || !isPermit) appendCell(row, record.note);
    if (isPermit) appendCell(row, record.status || 'Menunggu');
    const actions = document.createElement('td');
    const buttons = document.createElement('div');
    buttons.className = 'row-actions';
    if (isPermit && (record.status || 'Menunggu') === 'Menunggu') {
      [['Setujui', 'approve', 'Disetujui'], ['Tolak', 'reject', 'Ditolak']].forEach(([label, action, status]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.dataset.action = action;
        button.dataset.status = status;
        button.dataset.id = record.id;
        buttons.append(button);
      });
    } else if (isPermit && record.status === 'Disetujui') {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Tandai selesai';
      button.dataset.action = 'approve';
      button.dataset.status = 'Selesai';
      button.dataset.id = record.id;
      buttons.append(button);
    }
    [['Edit', 'edit'], ['Hapus', 'delete']].forEach(([label, action]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.action = action;
      button.dataset.id = record.id;
      button.classList.toggle('delete', action === 'delete');
      button.setAttribute('aria-label', `${label} catatan ${record.name}`);
      buttons.append(button);
    });
    actions.append(buttons);
    row.append(actions);
    body.append(row);
  });
  document.querySelector('#records-empty').classList.toggle('hidden', list.length > 0);
  document.querySelectorAll('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.category === activeCategory));
}

function renderSummary() {
  const totals = new Map();
  records.violations.concat(records.madrasahViolations).forEach((record) => {
    const key = `${record.complexCode}|${record.name.trim().toLocaleLowerCase('id')}`;
    const item = totals.get(key) || { name: record.name, complexCode: record.complexCode, count: 0 };
    item.count += 1;
    totals.set(key, item);
  });
  const sorted = [...totals.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id'));
  const body = document.querySelector('#summary-body');
  body.replaceChildren();
  sorted.forEach((item) => {
    const row = document.createElement('tr');
    appendCell(row, item.name);
    appendCell(row, complexName(item.complexCode));
    appendCell(row, item.count);
    body.append(row);
  });
  document.querySelector('#summary-empty').classList.toggle('hidden', sorted.length > 0);
}

function switchView(view, category = activeCategory) {
  activeView = view;
  activeCategory = category;
  const titles = { dashboard: 'Dashboard', records: 'Data rekap', summary: 'Ringkasan', admin: 'Kelola komplek' };
  document.querySelector('#page-title').textContent = titles[view] || titles.dashboard;
  document.querySelectorAll('.view').forEach((panel) => panel.classList.toggle('hidden', panel.id !== `${view}-view`));
  document.querySelectorAll('[data-view]').forEach((button) => button.classList.toggle('active', button.dataset.view === view));
  document.querySelector('#add-button').classList.toggle('hidden', view !== 'records');
  document.querySelector('#export-button').classList.toggle('hidden', view !== 'records');
  renderRecords();
}

function updateFormFields() {
  const category = document.querySelector('[name="category"]').value;
  const permit = category === 'permits';
  const madrasah = category === 'madrasahViolations';
  document.querySelector('#type-label').classList.toggle('hidden', permit);
  document.querySelector('#class-label').classList.toggle('hidden', !madrasah);
  document.querySelector('#date-label').classList.toggle('hidden', permit || madrasah);
  document.querySelector('#description-label').classList.toggle('hidden', !permit);
  document.querySelector('#estimate-label').classList.toggle('hidden', !permit);
  document.querySelector('#note-label').classList.toggle('hidden', permit);
  document.querySelector('#form-title').textContent = editingId ? 'Edit catatan' : `Tambah ${CATEGORY_LABELS[category].toLocaleLowerCase('id')}`;
}

function openRecordForm(record = null) {
  editingId = record?.id || null;
  const form = document.querySelector('#record-form');
  form.reset();
  if (record) {
    Object.entries(record).forEach(([key, value]) => {
      if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value ?? '';
    });
    form.elements.category.value = record.category || activeCategory;
  } else {
    form.elements.category.value = activeCategory;
    form.elements.date.value = todayISO;
  }
  updateFormFields();
  document.querySelector('#form-error').classList.add('hidden');
  document.querySelector('#record-dialog').showModal();
  form.elements.name.focus();
}

function saveRecord(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const category = data.category;
  const required = category === 'permits'
    ? [data.name, data.complexCode, data.description, data.estimate]
    : category === 'madrasahViolations'
      ? [data.name, data.complexCode, data.className, data.type, data.note]
      : [data.name, data.complexCode, data.type, data.date];
  if (required.some((value) => !String(value || '').trim())) {
    const error = document.querySelector('#form-error');
    error.textContent = 'Lengkapi semua kolom wajib.';
    error.classList.remove('hidden');
    return;
  }
  if (data.date && data.date > todayISO) {
    const error = document.querySelector('#form-error');
    error.textContent = 'Tanggal kejadian tidak boleh melewati hari ini.';
    error.classList.remove('hidden');
    return;
  }
  const list = records[category];
  const previous = list.find((item) => item.id === editingId);
  const snapshot = structuredClone(records);
  const record = {
    ...data,
    category,
    id: editingId || `${category}-${Date.now()}`,
    createdAt: previous?.createdAt || todayISO,
    status: category === 'permits' ? (previous?.status || 'Menunggu') : undefined
  };
  if (previous) Object.assign(previous, record);
  else list.unshift(record);
  if (!persistRecords()) {
    records = snapshot;
    return;
  }
  document.querySelector('#record-dialog').close();
  updateDashboard();
  switchView('records', category);
  showToast(previous ? 'Catatan diperbarui.' : 'Catatan berhasil ditambahkan.');
}

function deleteRecord(id) {
  const list = records[activeCategory];
  const record = list.find((item) => item.id === id);
  if (!record || !window.confirm(`Hapus catatan ${record.name}?`)) return;
  const previous = records[activeCategory];
  records[activeCategory] = list.filter((item) => item.id !== id);
  if (!persistRecords()) records[activeCategory] = previous;
  updateDashboard();
}

function updatePermitStatus(id, status) {
  if (!['Disetujui', 'Ditolak', 'Selesai'].includes(status)) return;
  const record = records.permits.find((item) => item.id === id);
  if (!record || (record.status || 'Menunggu') !== 'Menunggu' && !(record.status === 'Disetujui' && status === 'Selesai')) return;
  const previous = record.status;
  record.status = status;
  if (!persistRecords()) record.status = previous;
  else {
    updateDashboard();
    showToast(`Status izin diperbarui: ${status}.`);
  }
}

function exportCSV() {
  const list = records[activeCategory];
  const columns = activeCategory === 'permits'
    ? ['name', 'complexCode', 'description', 'estimate', 'status', 'createdAt']
    : activeCategory === 'madrasahViolations'
      ? ['name', 'complexCode', 'className', 'type', 'note', 'createdAt']
      : ['name', 'complexCode', 'type', 'date', 'note'];
  const csv = [columns, ...list.map((record) => columns.map((key) => record[key] ?? ''))]
    .map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `rekap-${activeCategory}-${todayISO}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

async function importCSV(file) {
  try {
    const rows = parseCSV(await file.text());
    const normalizeHeader = (value) => String(value || '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('id').replace(/[^a-z0-9]/g, '');
    const headers = rows.shift()?.map(normalizeHeader) || [];
    const header = (...names) => names.map(normalizeHeader).map((name) => headers.indexOf(name)).find((index) => index >= 0) ?? -1;
    const indexes = activeCategory === 'permits'
      ? { name: header('nama', 'nama santri'), complex: header('komplek', 'nama komplek'), description: header('keterangan izin', 'izin', 'keperluan izin'), estimate: header('estimasi', 'perkiraan') }
      : activeCategory === 'madrasahViolations'
        ? { name: header('nama', 'nama santri'), complex: header('komplek', 'nama komplek'), className: header('kelas'), type: header('pelanggaran', 'jenis pelanggaran'), note: header('keterangan', 'catatan') }
        : { name: header('nama', 'nama santri'), complex: header('komplek', 'nama komplek'), type: header('pelanggaran', 'jenis pelanggaran'), date: header('tanggal', 'tanggal kejadian'), note: header('keterangan', 'catatan') };
    const missing = Object.entries(indexes).filter(([, index]) => index < 0).map(([field]) => field);
    if (missing.length) throw new Error(`Kolom wajib tidak ditemukan: ${missing.join(', ')}.`);
    const imported = rows.map((row) => {
      const read = (key) => String(row[indexes[key]] || '').trim();
      const matchedComplex = records.complexes.find((complex) => {
        const value = read('complex').toLocaleLowerCase('id');
        return complex.code.toLocaleLowerCase('id') === value || complex.name.toLocaleLowerCase('id') === value;
      });
      return {
        name: read('name'),
        complexCode: matchedComplex?.code || '',
        category: activeCategory,
        ...(activeCategory === 'permits'
          ? { description: read('description'), estimate: read('estimate'), status: 'Menunggu', createdAt: todayISO }
          : activeCategory === 'madrasahViolations'
            ? { className: read('className'), type: read('type'), note: read('note'), createdAt: todayISO }
            : { type: read('type'), date: read('date'), note: read('note') })
      };
    }).filter((record) => Object.entries(record)
      .filter(([key]) => key !== 'category' && key !== 'createdAt' && key !== 'status')
      .every(([, value]) => String(value || '').trim()));
    if (!imported.length) throw new Error('Tidak ditemukan baris lengkap untuk diimpor.');
    if (imported.length !== rows.length) throw new Error('Ada baris kosong atau kolom wajib yang belum diisi. Perbaiki CSV sebelum mengimpor.');
    if (imported.some((record) => !record.complexCode)) {
      throw new Error('Nama komplek pada CSV harus cocok dengan kode atau nama komplek yang terdaftar.');
    }
    if (!window.confirm(`Impor ${imported.length} catatan ke kategori ${CATEGORY_LABELS[activeCategory]}?`)) return;
    const snapshot = structuredClone(records);
    imported.forEach((record, index) => records[activeCategory].unshift({
      ...record, id: `csv-${Date.now()}-${index}`, createdAt: todayISO
    }));
    if (!persistRecords()) records = snapshot;
    else {
      updateDashboard();
      showToast(`${imported.length} catatan berhasil diimpor.`);
    }
  } catch (error) {
    console.error('CSV tidak dapat diimpor.', error);
    showToast(error.message || 'Berkas CSV tidak dapat diproses.');
  }
}

document.querySelector('#today-label').textContent = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
}).format(new Date());
document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
  switchView(button.dataset.view, button.dataset.category || activeCategory);
}));
document.querySelectorAll('.tab').forEach((button) => button.addEventListener('click', () => switchView('records', button.dataset.category)));
document.querySelector('#add-button').addEventListener('click', () => openRecordForm());
document.querySelector('#close-dialog').addEventListener('click', () => document.querySelector('#record-dialog').close());
document.querySelector('#cancel-dialog').addEventListener('click', () => document.querySelector('#record-dialog').close());
document.querySelector('#record-dialog').addEventListener('click', (event) => {
  if (event.target === event.currentTarget) event.currentTarget.close();
});
document.querySelector('#record-form').addEventListener('submit', saveRecord);
document.querySelector('[name="category"]').addEventListener('change', updateFormFields);
document.querySelector('#records-body').addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const record = records[activeCategory].find((item) => item.id === button.dataset.id);
  if (button.dataset.action === 'approve' || button.dataset.action === 'reject') {
    updatePermitStatus(button.dataset.id, button.dataset.status);
    return;
  }
  if (button.dataset.action === 'edit' && record) openRecordForm(record);
  if (button.dataset.action === 'delete') deleteRecord(button.dataset.id);
});
document.querySelector('#search-input').addEventListener('input', renderRecords);
document.querySelector('#complex-filter').addEventListener('change', renderRecords);
document.querySelector('#export-button').addEventListener('click', exportCSV);
document.querySelector('#import-file').addEventListener('change', async (event) => {
  if (event.target.files[0]) await importCSV(event.target.files[0]);
  event.target.value = '';
});
document.querySelector('#add-complex-button').addEventListener('click', addComplex);

updateDashboard();
switchView('dashboard');
