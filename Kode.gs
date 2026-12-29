/**
 * ============================================================================
 * EL SYIFA — KOPI SPESIALTI (PWA Edition)
 * Backend Google Apps Script (Pure REST API JSON)
 * ============================================================================
 * Catatan Deployment:
 * 1. Buat Google Apps Script baru atau buka Ekstensi > Apps Script.
 * 2. Tempel seluruh kode ini ke Kode.gs.
 * 3. Jalankan fungsi `setupAppEnvironment()` SEKALI untuk membuat Spreadsheet & Folder Drive otomatis.
 * 4. (Opsional) Tambahkan Script Properties untuk fitur Pro:
 *    - AI_API_KEY  : API Key Google Gemini (untuk Asisten Analisa AI)
 *    - WA_TOKEN    : Token Fonnte (untuk kirim nota WhatsApp otomatis)
 * 5. Klik Deploy > New deployment > Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Salin URL Web App (/exec) dan tempel di Pengaturan aplikasi PWA.
 */

const APP_VERSION = '1.0.0';

const CONFIG = {
  get SPREADSHEET_ID() { return PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID'); },
  get ROOT_FOLDER_ID() { return PropertiesService.getScriptProperties().getProperty('ROOT_FOLDER_ID'); },
  get FOTO_FOLDER_ID() { return PropertiesService.getScriptProperties().getProperty('FOTO_FOLDER_ID'); },
  get AI_API_KEY()     { return PropertiesService.getScriptProperties().getProperty('AI_API_KEY') || ''; },
  get AI_MODEL()       { return PropertiesService.getScriptProperties().getProperty('AI_MODEL') || 'gemini-2.5-flash'; },
  get WA_TOKEN()       { return PropertiesService.getScriptProperties().getProperty('WA_TOKEN') || ''; },
  SHEET_NAMES: {
    PRODUK:     'Produk',
    PESANAN:    'Pesanan',
    PELANGGAN:  'Pelanggan',
    PENGATURAN: 'Pengaturan'
  }
};

// ============================================================================
// ENTRY POINTS: doGet & doPost (CORS-Safe Pure JSON)
// ============================================================================

function doGet(e) {
  const t0 = Date.now();
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = params.action || 'getPublicData';
    let result;

    switch (action) {
      case 'ping':
        result = { success: true, data: { status: 'online', version: APP_VERSION } };
        break;
      case 'getPublicData':
        result = getPublicData();
        break;
      case 'trackOrder':
        result = trackOrder(params.query || '');
        break;
      case 'getNota':
        result = getNota(params.id || '');
        break;
      default:
        result = { success: false, message: 'Aksi GET tidak dikenal: ' + action };
    }

    result.ms = Date.now() - t0;
    return buildResponse(result);
  } catch (err) {
    return buildResponse({ success: false, message: err.message, ms: Date.now() - t0 });
  }
}

function doPost(e) {
  const t0 = Date.now();
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return buildResponse({ success: false, message: 'Payload kosong', ms: Date.now() - t0 });
    }
    const req = JSON.parse(e.postData.contents);
    const action = req.action || '';
    const data = req.data || {};
    const pin = req.pin || '';
    let result;

    switch (action) {
      case 'createOrder':
        result = createOrder(data);
        break;
      case 'staffLogin':
        result = staffLogin(pin);
        break;
      case 'getStaffData':
        result = getStaffData(pin);
        break;
      case 'updateOrderStatus':
        result = updateOrderStatus(pin, data);
        break;
      case 'toggleMenuStock':
        result = toggleMenuStock(pin, data);
        break;
      case 'saveProduk':
        result = saveProduk(pin, data);
        break;
      case 'deleteProduk':
        result = deleteProduk(pin, data);
        break;
      case 'savePengaturan':
        result = savePengaturan(pin, data);
        break;
      case 'askAI':
        result = askAI(pin, data);
        break;
      default:
        result = { success: false, message: 'Aksi POST tidak dikenal: ' + action };
    }

    result.ms = Date.now() - t0;
    return buildResponse(result);
  } catch (err) {
    return buildResponse({ success: false, message: err.message, ms: Date.now() - t0 });
  }
}

function buildResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ============================================================================
// CACHE & SHEET HELPERS (Batch Operations + Versioned Cache)
// ============================================================================

function getSpreadsheet() {
  const id = CONFIG.SPREADSHEET_ID;
  if (!id) throw new Error('SPREADSHEET_ID belum dikonfigurasi. Jalankan setupAppEnvironment() terlebih dahulu.');
  return SpreadsheetApp.openById(id);
}

function getCacheVersion() {
  const cache = CacheService.getScriptCache();
  let v = cache.get('data_version');
  if (!v) {
    v = String(Date.now());
    cache.put('data_version', v, 21600);
  }
  return v;
}

function bumpCacheVersion() {
  const v = String(Date.now());
  CacheService.getScriptCache().put('data_version', v, 21600);
  return v;
}

function readSheetAsObjects(sheetName) {
  const cache = CacheService.getScriptCache();
  const ver = getCacheVersion();
  const cacheKey = 'sheet_' + sheetName + '_v' + ver;
  const cached = cache.get(cacheKey);
  if (cached) {
    return { rows: JSON.parse(cached), cached: true };
  }

  const ss = getSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return { rows: [], cached: false };

  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return { rows: [], cached: false };

  const headers = values[0].map(function (h) { return String(h).trim(); });
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (row.join('') === '') continue;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      let val = row[j];
      if (val instanceof Date) {
        val = val.toISOString();
      }
      obj[headers[j]] = val;
    }
    rows.push(obj);
  }

  const jsonStr = JSON.stringify(rows);
  if (jsonStr.length < 95000) {
    cache.put(cacheKey, jsonStr, 1800);
  }
  return { rows: rows, cached: false };
}

function getSettingsObject() {
  const res = readSheetAsObjects(CONFIG.SHEET_NAMES.PENGATURAN);
  if (res.rows.length > 0) {
    return res.rows[0];
  }
  return {
    Nama_Toko: 'El Syifa',
    Subjudul_Brand: 'kopi spesialti',
    Alamat_Kontak: 'Jl. Melati No. 18, Bandung • Buka 08.00 - 22.00 WIB',
    Tagline: 'Kopi spesialti, roti panggang segar, suasana hangat di jantung kota.',
    String_QRIS_Statis: '',
    Info_Rekening: 'BCA 1234567890 a.n. El Syifa Kopi',
    PIN_Kasir: '1234',
    PIN_Admin: '9999',
    Mode_WA: 'Manual_1Klik',
    Default_Theme: 'Dark'
  };
}

function sanitizePublicSettings(s) {
  return {
    Nama_Toko: s.Nama_Toko || 'El Syifa',
    Subjudul_Brand: s.Subjudul_Brand || 'kopi spesialti',
    Alamat_Kontak: s.Alamat_Kontak || '',
    Tagline: s.Tagline || '',
    String_QRIS_Statis: s.String_QRIS_Statis || '',
    Info_Rekening: s.Info_Rekening || '',
    Mode_WA: s.Mode_WA || 'Manual_1Klik',
    Default_Theme: s.Default_Theme || 'Dark'
  };
}

function verifyStaffPin(pin) {
  const s = getSettingsObject();
  const p = String(pin || '').trim();
  if (!p) throw new Error('PIN wajib diisi.');
  if (p === String(s.PIN_Admin || '9999').trim()) return 'admin';
  if (p === String(s.PIN_Kasir || '1234').trim()) return 'kasir';
  throw new Error('PIN Staf tidak valid.');
}

// ============================================================================
// PUBLIC ENDPOINTS
// ============================================================================

function getPublicData() {
  const produkRes = readSheetAsObjects(CONFIG.SHEET_NAMES.PRODUK);
  const settings = getSettingsObject();
  return {
    success: true,
    cached: produkRes.cached,
    data: {
      produk: produkRes.rows,
      settings: sanitizePublicSettings(settings)
    }
  };
}

function trackOrder(query) {
  const q = String(query || '').trim().toUpperCase();
  if (!q) return { success: false, message: 'Masukkan ID Order atau Nomor Antrian.' };

  const pesananRes = readSheetAsObjects(CONFIG.SHEET_NAMES.PESANAN);
  const matches = pesananRes.rows.filter(function (row) {
    return String(row.ID_Order || '').toUpperCase() === q ||
           String(row.Nomor_Antrian || '').toUpperCase() === q;
  });

  if (matches.length === 0) {
    return { success: false, message: 'Pesanan "' + query + '" tidak ditemukan.' };
  }

  // Ambil yang terbaru jika mencari berdasarkan nomor antrian
  const order = matches[matches.length - 1];
  const settings = sanitizePublicSettings(getSettingsObject());
  return {
    success: true,
    data: {
      order: order,
      settings: settings
    }
  };
}

function getNota(orderId) {
  const q = String(orderId || '').trim().toUpperCase();
  if (!q) return { success: false, message: 'ID Order tidak valid.' };

  const pesananRes = readSheetAsObjects(CONFIG.SHEET_NAMES.PESANAN);
  const order = pesananRes.rows.find(function (row) {
    return String(row.ID_Order || '').toUpperCase() === q;
  });

  if (!order) {
    return { success: false, message: 'Nota untuk pesanan "' + orderId + '" tidak ditemukan.' };
  }

  return {
    success: true,
    data: {
      order: order,
      settings: sanitizePublicSettings(getSettingsObject())
    }
  };
}

// ============================================================================
// ORDER CREATION & CUSTOMER UPSERT (With LockService)
// ============================================================================

function normalizeWaNumber(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits;
}

function createOrder(data) {
  const nama = String(data.nama || '').trim();
  const noWa = normalizeWaNumber(data.no_wa || '');
  const itemsInput = Array.isArray(data.items) ? data.items : [];
  const metodeBayar = (data.metode_bayar === 'Transfer') ? 'Transfer' : 'QRIS';
  const catatan = String(data.catatan || '').trim();

  if (!nama) return { success: false, message: 'Nama pemesan wajib diisi.' };
  if (!noWa || noWa.length < 10) return { success: false, message: 'Nomor WhatsApp tidak valid (gunakan 08... atau 628...).' };
  if (itemsInput.length === 0) return { success: false, message: 'Keranjang masih kosong.' };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { success: false, message: 'Server sedang sibuk, silakan coba beberapa detik lagi.' };
  }

  try {
    const ss = getSpreadsheet();
    const produkRes = readSheetAsObjects(CONFIG.SHEET_NAMES.PRODUK);
    const produkMap = {};
    produkRes.rows.forEach(function (p) {
      produkMap[String(p.ID_Produk)] = p;
    });

    let totalBayar = 0;
    const cleanItems = [];
    for (let i = 0; i < itemsInput.length; i++) {
      const it = itemsInput[i];
      const prod = produkMap[String(it.id)];
      if (!prod) continue;
      if (String(prod.Status_Stok) === 'Habis') {
        return { success: false, message: 'Menu "' + prod.Nama_Menu + '" sedang habis.' };
      }
      const qty = Math.max(1, parseInt(it.qty, 10) || 1);
      const harga = Number(prod.Harga) || 0;
      totalBayar += harga * qty;
      cleanItems.push({
        id: prod.ID_Produk,
        nama: prod.Nama_Menu,
        qty: qty,
        harga: harga,
        subtotal: harga * qty
      });
    }

    if (cleanItems.length === 0) {
      return { success: false, message: 'Tidak ada item valid dalam pesanan.' };
    }

    // Generate Nomor Antrian harian (A-001, A-002, ...)
    const now = new Date();
    const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
    const todayStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
    const dateCode = Utilities.formatDate(now, tz, 'yyMMdd');

    const pesananSheet = ss.getSheetByName(CONFIG.SHEET_NAMES.PESANAN);
    const existingRows = pesananSheet.getDataRange().getValues();
    let todayCount = 0;
    for (let r = 1; r < existingRows.length; r++) {
      const waktuVal = existingRows[r][2];
      let rowDateStr = '';
      if (waktuVal instanceof Date) {
        rowDateStr = Utilities.formatDate(waktuVal, tz, 'yyyy-MM-dd');
      } else if (typeof waktuVal === 'string') {
        rowDateStr = waktuVal.slice(0, 10);
      }
      if (rowDateStr === todayStr) todayCount++;
    }

    const nextNum = todayCount + 1;
    const nomorAntrian = 'A-' + String(nextNum).padStart(3, '0');
    const randSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const idOrder = 'EH-' + dateCode + '-' + randSuffix;
    const waktuIso = now.toISOString();

    const detailObj = {
      items: cleanItems,
      catatan: catatan
    };

    const newRow = [
      idOrder,
      nomorAntrian,
      waktuIso,
      nama,
      noWa,
      JSON.stringify(detailObj),
      totalBayar,
      metodeBayar,
      'Menunggu',
      'Diproses',
      'Belum'
    ];

    pesananSheet.appendRow(newRow);

    // Upsert Pelanggan
    upsertCustomer(ss, noWa, nama, totalBayar, waktuIso);

    bumpCacheVersion();

    const orderResult = {
      ID_Order: idOrder,
      Nomor_Antrian: nomorAntrian,
      Waktu: waktuIso,
      Nama_Pemesan: nama,
      No_WA: noWa,
      Detail_Item: JSON.stringify(detailObj),
      Total_Bayar: totalBayar,
      Metode_Bayar: metodeBayar,
      Status_Bayar: 'Menunggu',
      Status_Pesanan: 'Diproses',
      Status_Nota_WA: 'Belum'
    };

    return {
      success: true,
      message: 'Pesanan berhasil dibuat!',
      data: {
        order: orderResult,
        settings: sanitizePublicSettings(getSettingsObject())
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function upsertCustomer(ss, noWa, nama, totalBelanja, waktuIso) {
  const sheet = ss.getSheetByName(CONFIG.SHEET_NAMES.PELANGGAN);
  if (!sheet) return;
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]).trim() === noWa) {
      const prevCount = Number(values[i][2]) || 0;
      const prevTotal = Number(values[i][3]) || 0;
      sheet.getRange(i + 1, 2, 1, 4).setValues([[
        nama,
        prevCount + 1,
        prevTotal + totalBelanja,
        waktuIso
      ]]);
      return;
    }
  }
  sheet.appendRow([noWa, nama, 1, totalBelanja, waktuIso]);
}

// ============================================================================
// STAFF ENDPOINTS (Kasir & Admin)
// ============================================================================

function staffLogin(pin) {
  const role = verifyStaffPin(pin);
  return {
    success: true,
    data: { role: role }
  };
}

function getStaffData(pin) {
  const role = verifyStaffPin(pin);
  const produkRes = readSheetAsObjects(CONFIG.SHEET_NAMES.PRODUK);
  const pesananRes = readSheetAsObjects(CONFIG.SHEET_NAMES.PESANAN);

  const payload = {
    role: role,
    produk: produkRes.rows,
    pesanan: pesananRes.rows.slice().reverse() // terbaru di atas
  };

  if (role === 'admin') {
    const pelangganRes = readSheetAsObjects(CONFIG.SHEET_NAMES.PELANGGAN);
    const settings = getSettingsObject();
    payload.pelanggan = pelangganRes.rows;
    payload.settings = settings;
    payload.hasAiKey = Boolean(CONFIG.AI_API_KEY);
    payload.hasWaToken = Boolean(CONFIG.WA_TOKEN);
  }

  return { success: true, data: payload };
}

function updateOrderStatus(pin, data) {
  verifyStaffPin(pin);
  const idOrder = String(data.id_order || '').trim();
  if (!idOrder) return { success: false, message: 'ID Order wajib diisi.' };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { success: false, message: 'Server sedang sibuk, coba lagi.' };
  }

  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAMES.PESANAN);
    const values = sheet.getDataRange().getValues();
    const headers = values[0].map(function (h) { return String(h).trim(); });

    const colId = headers.indexOf('ID_Order');
    const colBayar = headers.indexOf('Status_Bayar');
    const colPesanan = headers.indexOf('Status_Pesanan');
    const colNotaWa = headers.indexOf('Status_Nota_WA');

    let foundRow = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][colId]).trim() === idOrder) {
        foundRow = i;
        break;
      }
    }
    if (foundRow === -1) return { success: false, message: 'Pesanan tidak ditemukan.' };

    const prevBayar = values[foundRow][colBayar];
    if (data.status_bayar) values[foundRow][colBayar] = data.status_bayar;
    if (data.status_pesanan) values[foundRow][colPesanan] = data.status_pesanan;
    if (data.status_nota_wa) values[foundRow][colNotaWa] = data.status_nota_wa;

    // Kirim WA otomatis jika baru menjadi Lunas dan Mode_WA = Otomatis_API
    let waAutoSent = false;
    const settings = getSettingsObject();
    if (
      data.status_bayar === 'Lunas' &&
      prevBayar !== 'Lunas' &&
      settings.Mode_WA === 'Otomatis_API' &&
      CONFIG.WA_TOKEN
    ) {
      const orderObj = {};
      headers.forEach(function (h, idx) { orderObj[h] = values[foundRow][idx]; });
      waAutoSent = sendWhatsAppReceiptViaFonnte(orderObj, settings, data.nota_url || '');
      if (waAutoSent) {
        values[foundRow][colNotaWa] = 'Terkirim';
      }
    }

    sheet.getRange(foundRow + 1, 1, 1, headers.length).setValues([values[foundRow]]);
    bumpCacheVersion();

    return {
      success: true,
      message: waAutoSent ? 'Status diperbarui & Nota WA terkirim otomatis!' : 'Status pesanan diperbarui.',
      data: { waAutoSent: waAutoSent }
    };
  } finally {
    lock.releaseLock();
  }
}

function sendWhatsAppReceiptViaFonnte(order, settings, notaUrl) {
  try {
    const token = CONFIG.WA_TOKEN;
    if (!token) return false;

    let itemsText = '';
    try {
      const parsed = JSON.parse(order.Detail_Item || '{}');
      const items = parsed.items || [];
      itemsText = items.map(function (it) {
        return '- ' + it.nama + ' x' + it.qty + ' (Rp' + Number(it.subtotal).toLocaleString('id-ID') + ')';
      }).join('\n');
    } catch (e) {}

    const msg =
      '*' + (settings.Nama_Toko || 'El Syifa') + ' — Nota Digital*\n' +
      'No. Antrian: *' + order.Nomor_Antrian + '*\n' +
      'ID Order: ' + order.ID_Order + '\n' +
      'Pemesan: ' + order.Nama_Pemesan + '\n' +
      'Status: *LUNAS*\n\n' +
      itemsText + '\n\n' +
      '*Total Bayar: Rp' + Number(order.Total_Bayar).toLocaleString('id-ID') + '*\n' +
      (notaUrl ? '\nLihat & Unduh Nota Digital:\n' + notaUrl : '') +
      '\n\nTerima kasih telah memesan di ' + (settings.Nama_Toko || 'El Syifa') + '!';

    const resp = UrlFetchApp.fetch('https://api.fonnte.com/send', {
      method: 'post',
      headers: { Authorization: token },
      payload: {
        target: String(order.No_WA),
        message: msg
      },
      muteHttpExceptions: true
    });
    const code = resp.getResponseCode();
    return code >= 200 && code < 300;
  } catch (err) {
    Logger.log('Fonnte error: ' + err.message);
    return false;
  }
}

function toggleMenuStock(pin, data) {
  verifyStaffPin(pin);
  const idProduk = String(data.id_produk || '').trim();
  const statusStok = data.status_stok === 'Habis' ? 'Habis' : 'Tersedia';

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { success: false, message: 'Server sibuk.' };

  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAMES.PRODUK);
    const values = sheet.getDataRange().getValues();
    const headers = values[0].map(function (h) { return String(h).trim(); });
    const colId = headers.indexOf('ID_Produk');
    const colStok = headers.indexOf('Status_Stok');

    for (let i = 1; i < values.length; i++) {
      if (String(values[i][colId]).trim() === idProduk) {
        sheet.getRange(i + 1, colStok + 1).setValue(statusStok);
        bumpCacheVersion();
        return { success: true, message: 'Stok diperbarui menjadi ' + statusStok };
      }
    }
    return { success: false, message: 'Produk tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

function saveProduk(pin, data) {
  const role = verifyStaffPin(pin);
  if (role !== 'admin') throw new Error('Hanya Admin yang dapat mengubah produk.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { success: false, message: 'Server sibuk.' };

  try {
    let fotoUrl = String(data.Foto_URL || '').trim();
    if (data.foto_base64 && data.foto_mime && CONFIG.FOTO_FOLDER_ID) {
      const folder = DriveApp.getFolderById(CONFIG.FOTO_FOLDER_ID);
      const blob = Utilities.newBlob(
        Utilities.base64Decode(data.foto_base64.split(',').pop()),
        data.foto_mime,
        (data.Nama_Menu || 'menu') + '_' + Date.now() + '.jpg'
      );
      const file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      fotoUrl = 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w800';
    }

    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAMES.PRODUK);
    const values = sheet.getDataRange().getValues();
    const idProduk = String(data.ID_Produk || '').trim() || ('PRD-' + Date.now().toString().slice(-5));

    const rowData = [
      idProduk,
      String(data.Nama_Menu || '').trim(),
      String(data.Deskripsi_Singkat || '').trim(),
      String(data.Kategori || 'Kopi').trim(),
      Number(data.Harga) || 0,
      data.Is_Populer === true || String(data.Is_Populer).toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE',
      data.Status_Stok === 'Habis' ? 'Habis' : 'Tersedia',
      fotoUrl
    ];

    let updated = false;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]).trim() === idProduk) {
        sheet.getRange(i + 1, 1, 1, rowData.length).setValues([rowData]);
        updated = true;
        break;
      }
    }
    if (!updated) {
      sheet.appendRow(rowData);
    }

    bumpCacheVersion();
    return { success: true, message: updated ? 'Produk berhasil diperbarui.' : 'Produk baru ditambahkan.' };
  } finally {
    lock.releaseLock();
  }
}

function deleteProduk(pin, data) {
  const role = verifyStaffPin(pin);
  if (role !== 'admin') throw new Error('Hanya Admin yang dapat menghapus produk.');

  const idProduk = String(data.id_produk || '').trim();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { success: false, message: 'Server sibuk.' };

  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAMES.PRODUK);
    const values = sheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]).trim() === idProduk) {
        sheet.deleteRow(i + 1);
        bumpCacheVersion();
        return { success: true, message: 'Produk dihapus.' };
      }
    }
    return { success: false, message: 'Produk tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

function savePengaturan(pin, data) {
  const role = verifyStaffPin(pin);
  if (role !== 'admin') throw new Error('Hanya Admin yang dapat mengubah pengaturan.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { success: false, message: 'Server sibuk.' };

  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.SHEET_NAMES.PENGATURAN);
    const cur = getSettingsObject();

    const rowData = [
      data.Nama_Toko !== undefined ? data.Nama_Toko : cur.Nama_Toko,
      data.Subjudul_Brand !== undefined ? data.Subjudul_Brand : cur.Subjudul_Brand,
      data.Alamat_Kontak !== undefined ? data.Alamat_Kontak : cur.Alamat_Kontak,
      data.Tagline !== undefined ? data.Tagline : cur.Tagline,
      data.String_QRIS_Statis !== undefined ? data.String_QRIS_Statis : cur.String_QRIS_Statis,
      data.Info_Rekening !== undefined ? data.Info_Rekening : cur.Info_Rekening,
      data.PIN_Kasir ? String(data.PIN_Kasir).trim() : cur.PIN_Kasir,
      data.PIN_Admin ? String(data.PIN_Admin).trim() : cur.PIN_Admin,
      data.Mode_WA || cur.Mode_WA || 'Manual_1Klik',
      data.Default_Theme || cur.Default_Theme || 'Dark'
    ];

    if (sheet.getLastRow() >= 2) {
      sheet.getRange(2, 1, 1, rowData.length).setValues([rowData]);
    } else {
      sheet.appendRow(rowData);
    }

    // Simpan secret ke ScriptProperties jika diisi (tidak pernah ditulis ke Sheet)
    const propsToUpdate = {};
    if (data.AI_API_KEY && String(data.AI_API_KEY).trim() !== '') {
      propsToUpdate.AI_API_KEY = String(data.AI_API_KEY).trim();
    }
    if (data.WA_TOKEN && String(data.WA_TOKEN).trim() !== '') {
      propsToUpdate.WA_TOKEN = String(data.WA_TOKEN).trim();
    }
    if (Object.keys(propsToUpdate).length > 0) {
      PropertiesService.getScriptProperties().setProperties(propsToUpdate);
    }

    bumpCacheVersion();
    return { success: true, message: 'Pengaturan berhasil disimpan.' };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// AI BUSINESS ANALYST (Gemini API via ScriptProperties)
// ============================================================================

function askAI(pin, data) {
  const role = verifyStaffPin(pin);
  if (role !== 'admin') throw new Error('Hanya Admin yang dapat mengakses Asisten AI.');

  const question = String(data.question || '').trim();
  if (!question) return { success: false, message: 'Pertanyaan tidak boleh kosong.' };

  const apiKey = CONFIG.AI_API_KEY;
  if (!apiKey) {
    return {
      success: false,
      message: 'API Key AI belum diatur. Isi AI_API_KEY di Pengaturan atau Script Properties GAS.'
    };
  }

  // Ringkas data pesanan & pelanggan di server agar hemat token & cepat (< 5 detik)
  const pesanan = readSheetAsObjects(CONFIG.SHEET_NAMES.PESANAN).rows;
  const pelanggan = readSheetAsObjects(CONFIG.SHEET_NAMES.PELANGGAN).rows;
  const produk = readSheetAsObjects(CONFIG.SHEET_NAMES.PRODUK).rows;

  let totalOmzetLunas = 0;
  let totalOrderLunas = 0;
  let qrisCount = 0;
  let transferCount = 0;
  const menuCounter = {};

  pesanan.forEach(function (o) {
    if (o.Status_Bayar === 'Lunas') {
      totalOmzetLunas += Number(o.Total_Bayar) || 0;
      totalOrderLunas++;
      if (o.Metode_Bayar === 'QRIS') qrisCount++;
      else transferCount++;
      try {
        const parsed = JSON.parse(o.Detail_Item || '{}');
        (parsed.items || []).forEach(function (it) {
          menuCounter[it.nama] = (menuCounter[it.nama] || 0) + (Number(it.qty) || 1);
        });
      } catch (e) {}
    }
  });

  const topMenus = Object.keys(menuCounter)
    .sort(function (a, b) { return menuCounter[b] - menuCounter[a]; })
    .slice(0, 5)
    .map(function (k) { return k + ' (' + menuCounter[k] + 'x)'; })
    .join(', ');

  const repeatBuyers = pelanggan.filter(function (c) { return Number(c.Jumlah_Kunjungan) > 1; }).length;

  const summary =
    'Ringkasan Data Kedai Kopi El Syifa:\n' +
    '- Total Pesanan Tercatat: ' + pesanan.length + ' (Lunas: ' + totalOrderLunas + ')\n' +
    '- Total Omzet Lunas: Rp' + totalOmzetLunas.toLocaleString('id-ID') + '\n' +
    '- Metode Bayar Lunas: QRIS (' + qrisCount + '), Transfer (' + transferCount + ')\n' +
    '- Menu Terlaris: ' + (topMenus || 'Belum ada data') + '\n' +
    '- Total Pelanggan Unik: ' + pelanggan.length + ' (Repeat Buyer: ' + repeatBuyers + ')\n' +
    '- Jumlah Menu Aktif: ' + produk.length;

  const promptText =
    'Kamu adalah asisten analis bisnis kedai kopi spesialti "El Syifa". ' +
    'Jawab pertanyaan pemilik kedai dalam Bahasa Indonesia yang ringkas, hangat, dan berbasis data berikut:\n\n' +
    summary + '\n\nPertanyaan Pemilik: ' + question;

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + CONFIG.AI_MODEL + ':generateContent?key=' + encodeURIComponent(apiKey);
  const resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      contents: [{ parts: [{ text: promptText }] }]
    }),
    muteHttpExceptions: true
  });

  const json = JSON.parse(resp.getContentText());
  if (resp.getResponseCode() >= 400) {
    throw new Error((json.error && json.error.message) || 'Gagal menghubungi API AI.');
  }

  const answer = json.candidates && json.candidates[0] && json.candidates[0].content &&
    json.candidates[0].content.parts && json.candidates[0].content.parts[0] &&
    json.candidates[0].content.parts[0].text;

  return {
    success: true,
    data: { answer: answer || 'Tidak ada jawaban dari AI.' }
  };
}

// ============================================================================
// AUTO-SETUP ENVIRONMENT (Jalankan Sekali di Editor GAS)
// ============================================================================

function setupAppEnvironment() {
  const APP_NAME = 'El Syifa — Kopi Spesialti';
  Logger.log('Memulai setup ' + APP_NAME + '...');

  const rootFolder = DriveApp.createFolder('☕ ' + APP_NAME);
  const fotoFolder = rootFolder.createFolder('📸 Foto Produk');
  fotoFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  const ss = SpreadsheetApp.create('Database — ' + APP_NAME);
  DriveApp.getFileById(ss.getId()).moveTo(rootFolder);

  // 1. Sheet Produk
  const produkSheet = ss.getActiveSheet().setName(CONFIG.SHEET_NAMES.PRODUK);
  produkSheet.appendRow([
    'ID_Produk', 'Nama_Menu', 'Deskripsi_Singkat', 'Kategori', 'Harga', 'Is_Populer', 'Status_Stok', 'Foto_URL'
  ]);
  const sampleProduk = [
    ['PRD-001', 'Kopi Susu El Syifa', 'Espresso 100% Arabika dengan gula aren organik dan susu creamy.', 'Kopi', 24000, 'TRUE', 'Tersedia', './images/menu-kopi-susu.png'],
    ['PRD-002', 'Matcha Latte', 'Bubuk matcha Uji Jepang grade seremonial dengan susu segar.', 'Non-Kopi', 28000, 'TRUE', 'Tersedia', './images/menu-matcha.png'],
    ['PRD-003', 'Croissant Almond', 'Pastry mentega renyah berlapis dengan isian dan taburan almond panggang.', 'Pastry & Cemilan', 26000, 'TRUE', 'Tersedia', './images/menu-croissant.png'],
    ['PRD-004', 'Americano Gayo', 'Single origin Aceh Gayo seduhan ganda, bersih dan beraroma cokelat.', 'Kopi', 20000, 'FALSE', 'Tersedia', './images/menu-americano.png'],
    ['PRD-005', 'Caramel Macchiato', 'Espresso lembut berpadu susu hangat dan saus karamel buatan sendiri.', 'Kopi', 29000, 'FALSE', 'Tersedia', './images/menu-kopi-susu.png'],
    ['PRD-006', 'V60 Manual Brew', 'Seduhan manual biji pilihan sangrai segar single origin Nusantara.', 'Kopi', 27000, 'FALSE', 'Tersedia', './images/menu-v60.png'],
    ['PRD-007', 'Cinnamon Roll', 'Roti gulung kayu manis hangat dengan glaze krim keju vanilla.', 'Pastry & Cemilan', 23000, 'FALSE', 'Tersedia', './images/menu-cinnamon.png'],
    ['PRD-008', 'Dark Choco Latte', 'Cokelat hitam 70% kaya rasa disajikan panas atau dingin.', 'Non-Kopi', 25000, 'FALSE', 'Tersedia', './images/menu-choco.png'],
    ['PRD-009', 'Hazelnut Cappuccino', 'Espresso double shot dengan microfoam lembut dan sirup hazelnut.', 'Kopi', 28000, 'FALSE', 'Tersedia', './images/menu-kopi-susu.png'],
    ['PRD-010', 'Red Velvet Latte', 'Susu creamy dengan cita rasa red velvet lembut dan taburan cocoa.', 'Non-Kopi', 27000, 'FALSE', 'Tersedia', './images/menu-redvelvet.png'],
    ['PRD-011', 'Iced Lychee Tea', 'Teh hitam seduh dingin yang menyegarkan dengan buah leci utuh.', 'Non-Kopi', 22000, 'FALSE', 'Tersedia', './images/menu-lychee-tea.png'],
    ['PRD-012', 'Hojicha Cream Latte', 'Teh hijau panggang Jepang beraroma karamel dengan susu oat/fresh milk.', 'Non-Kopi', 29000, 'FALSE', 'Tersedia', './images/menu-matcha.png'],
    ['PRD-013', 'Fudgy Brownies', 'Brownies cokelat panggang dengan tekstur lembut di dalam dan renyah di luar.', 'Pastry & Cemilan', 24000, 'FALSE', 'Tersedia', './images/menu-brownies.png'],
    ['PRD-014', 'Smoked Beef Sandwich', 'Roti panggang garing isi smoked beef, keju cheddar leleh, dan selada segar.', 'Pastry & Cemilan', 32000, 'FALSE', 'Tersedia', './images/menu-sandwich.png'],
    ['PRD-015', 'Butter Croissant Classic', 'Croissant klasik berlapis mentega Prancis, harum dan renyah setiap gigitan.', 'Pastry & Cemilan', 22000, 'FALSE', 'Tersedia', './images/menu-croissant.png']
  ];
  produkSheet.getRange(2, 1, sampleProduk.length, 8).setValues(sampleProduk);

  // 2. Sheet Pesanan
  const pesananSheet = ss.insertSheet(CONFIG.SHEET_NAMES.PESANAN);
  pesananSheet.appendRow([
    'ID_Order', 'Nomor_Antrian', 'Waktu', 'Nama_Pemesan', 'No_WA', 'Detail_Item',
    'Total_Bayar', 'Metode_Bayar', 'Status_Bayar', 'Status_Pesanan', 'Status_Nota_WA'
  ]);

  // 3. Sheet Pelanggan
  const pelangganSheet = ss.insertSheet(CONFIG.SHEET_NAMES.PELANGGAN);
  pelangganSheet.appendRow([
    'No_WA', 'Nama_Terakhir', 'Jumlah_Kunjungan', 'Total_Belanja', 'Tanggal_Terakhir_Order'
  ]);

  // 4. Sheet Pengaturan
  const pengaturanSheet = ss.insertSheet(CONFIG.SHEET_NAMES.PENGATURAN);
  pengaturanSheet.appendRow([
    'Nama_Toko', 'Subjudul_Brand', 'Alamat_Kontak', 'Tagline',
    'String_QRIS_Statis', 'Info_Rekening', 'PIN_Kasir', 'PIN_Admin', 'Mode_WA', 'Default_Theme'
  ]);
  pengaturanSheet.appendRow([
    'El Syifa',
    'kopi spesialti',
    'Jl. Melati No. 18, Bandung • Buka 08.00 - 22.00 WIB • WA 0812-3456-7890',
    'Kopi spesialti, roti panggang segar, suasana hangat di jantung kota.',
    '',
    'BCA 1234567890 a.n. El Syifa Kopi',
    '1234',
    '9999',
    'Manual_1Klik',
    'Dark'
  ]);

  PropertiesService.getScriptProperties().setProperties({
    SPREADSHEET_ID: ss.getId(),
    ROOT_FOLDER_ID: rootFolder.getId(),
    FOTO_FOLDER_ID: fotoFolder.getId()
  });

  Logger.log('Setup berhasil!');
  Logger.log('Spreadsheet URL: ' + ss.getUrl());
  Logger.log('Folder Drive URL: ' + rootFolder.getUrl());
}
