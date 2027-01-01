function renderAdminView() {
  const container = document.querySelector('#complex-list');
  container.replaceChildren();
  if (!records.complexes.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'Belum ada komplek. Tambahkan komplek pertama.';
    container.append(empty);
    return;
  }

  records.complexes.forEach((complex) => {
    const row = document.createElement('div');
    row.className = 'complex-row';
    const details = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = complex.name;
    const meta = document.createElement('small');
    const count = records.violations.concat(records.madrasahViolations, records.permits)
      .filter((record) => record.complexCode === complex.code).length;
    meta.textContent = `Kode ${complex.code} · ${count} catatan`;
    details.append(name, meta);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'button button-outline';
    remove.textContent = 'Hapus';
    remove.addEventListener('click', () => removeComplex(complex.code));
    row.append(details, remove);
    container.append(row);
  });
}

function addComplex() {
  const code = window.prompt('Masukkan kode komplek (maksimal 6 huruf/angka):');
  if (code === null) return;
  const name = window.prompt('Masukkan nama komplek:');
  if (name === null) return;
  const normalizedCode = code.trim().toUpperCase();
  const normalizedName = name.trim();
  if (!/^[A-Z0-9]{1,6}$/.test(normalizedCode) || !normalizedName) {
    showToast('Kode dan nama komplek harus diisi dengan benar.');
    return;
  }
  if (records.complexes.some((item) => item.code === normalizedCode)) {
    showToast('Kode komplek sudah digunakan.');
    return;
  }
  const previous = [...records.complexes];
  records.complexes.push({ code: normalizedCode, name: normalizedName });
  records.complexes.sort((a, b) => a.code.localeCompare(b.code, 'id', { numeric: true }));
  if (persistRecords()) {
    updateDashboard();
    showToast('Komplek berhasil ditambahkan.');
  } else {
    records.complexes = previous;
  }
}

function removeComplex(code) {
  const referenced = records.violations.concat(records.madrasahViolations, records.permits)
    .some((record) => record.complexCode === code);
  if (referenced) {
    showToast('Komplek tidak dapat dihapus karena masih memiliki catatan.');
    return;
  }
  const complex = records.complexes.find((item) => item.code === code);
  if (!complex || !window.confirm(`Hapus ${complex.name}?`)) return;
  const previous = records.complexes;
  records.complexes = records.complexes.filter((item) => item.code !== code);
  if (persistRecords()) {
    updateDashboard();
    showToast('Komplek berhasil dihapus.');
  } else {
    records.complexes = previous;
  }
}
