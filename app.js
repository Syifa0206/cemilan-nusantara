/* ==========================================================================
   EL SYIFA — KOPI SPESIALTI (PWA EDITION)
   app.js: State Management, GAS REST API Client, Demo Mode, QRIS, Nota & AI
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEYS = {
    GAS_URL: 'elsyifa_gas_url',
    THEME: 'elsyifa_theme',
    CART: 'elsyifa_cart',
    RECENT_ORDERS: 'elsyifa_recent_orders',
    CACHE_PUBLIC: 'elsyifa_public_cache',
    DEMO_DB: 'elsyifa_demo_db',
    STAFF_SESSION: 'elsyifa_staff_session'
  };

  // URL Web App GAS default agar pengunjung baru langsung terhubung ke backend live
  const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbwrOCAE-1oaW0HsvyP9S9aoprEmURdnNSzLsfpRhdTsSyP4KJkWiTkBXNAjgMF-eIc/exec';
  const storedGasUrl = localStorage.getItem(STORAGE_KEYS.GAS_URL);

  // Contoh QRIS Statis standar EMVCo (hanya untuk simulasi Demo jika toko belum mengisi QRIS asli)
  const DEMO_STATIC_QRIS = '00020101021126570011ID.DANA.WWW011893600915000000000002090000000000303UMI51440014ID.CO.QRIS.WWW0215ID10200000000010303UMI5204581253033605802ID5913El Syifa Kopi6007Bandung6105401116304A1B2';

  let state = {
    gasUrl: storedGasUrl !== null ? storedGasUrl : DEFAULT_GAS_URL,
    produk: [],
    settings: {
      Nama_Toko: 'El Syifa',
      Subjudul_Brand: 'kopi spesialti',
      Alamat_Kontak: 'Jl. Melati No. 18, Bandung • Buka 08.00 - 22.00 WIB • WA 0812-3456-7890',
      Tagline: 'Kopi spesialti, roti panggang segar, suasana hangat di jantung kota.',
      String_QRIS_Statis: '',
      Info_Rekening: 'BCA 1234567890 a.n. El Syifa Kopi',
      PIN_Kasir: '1234',
      PIN_Admin: '9999',
      Mode_WA: 'Manual_1Klik',
      Default_Theme: 'Dark'
    },
    cart: JSON.parse(localStorage.getItem(STORAGE_KEYS.CART) || '[]'),
    activeCategory: 'Semua',
    searchQuery: '',
    staff: {
      loggedIn: false,
      role: null,
      pin: '',
      pesanan: [],
      pelanggan: [],
      activeTab: 'kasir',
      queueFilter: 'Menunggu',
      autoRefreshTimer: null
    },
    deferredInstallPrompt: null
  };

  // ========================================================================
  // DEMO DATABASE SEED (Berjalan otomatis jika GAS URL belum diisi)
  // ========================================================================
  function getDefaultDemoDB() {
    const now = new Date();
    const h1 = new Date(now.getTime() - 50 * 60000).toISOString();
    const h2 = new Date(now.getTime() - 18 * 60000).toISOString();
    return {
      catalogVersion: 2,
      produk: [
        { ID_Produk: 'PRD-001', Nama_Menu: 'Kopi Susu El Syifa', Deskripsi_Singkat: 'Espresso 100% Arabika dengan gula aren organik dan susu creamy.', Kategori: 'Kopi', Harga: 24000, Is_Populer: 'TRUE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-kopi-susu.png' },
        { ID_Produk: 'PRD-002', Nama_Menu: 'Matcha Latte', Deskripsi_Singkat: 'Bubuk matcha Uji Jepang grade seremonial dengan susu segar.', Kategori: 'Non-Kopi', Harga: 28000, Is_Populer: 'TRUE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-matcha.png' },
        { ID_Produk: 'PRD-003', Nama_Menu: 'Croissant Almond', Deskripsi_Singkat: 'Pastry mentega renyah berlapis dengan isian dan taburan almond panggang.', Kategori: 'Pastry & Cemilan', Harga: 26000, Is_Populer: 'TRUE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-croissant.png' },
        { ID_Produk: 'PRD-004', Nama_Menu: 'Americano Gayo', Deskripsi_Singkat: 'Single origin Aceh Gayo seduhan ganda, bersih dan beraroma cokelat.', Kategori: 'Kopi', Harga: 20000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-americano.png' },
        { ID_Produk: 'PRD-005', Nama_Menu: 'Caramel Macchiato', Deskripsi_Singkat: 'Espresso lembut berpadu susu hangat dan saus karamel buatan sendiri.', Kategori: 'Kopi', Harga: 29000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-kopi-susu.png' },
        { ID_Produk: 'PRD-006', Nama_Menu: 'V60 Manual Brew', Deskripsi_Singkat: 'Seduhan manual biji pilihan sangrai segar single origin Nusantara.', Kategori: 'Kopi', Harga: 27000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-v60.png' },
        { ID_Produk: 'PRD-007', Nama_Menu: 'Cinnamon Roll', Deskripsi_Singkat: 'Roti gulung kayu manis hangat dengan glaze krim keju vanilla.', Kategori: 'Pastry & Cemilan', Harga: 23000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-cinnamon.png' },
        { ID_Produk: 'PRD-008', Nama_Menu: 'Dark Choco Latte', Deskripsi_Singkat: 'Cokelat hitam 70% kaya rasa disajikan panas atau dingin.', Kategori: 'Non-Kopi', Harga: 25000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-choco.png' },
        { ID_Produk: 'PRD-009', Nama_Menu: 'Hazelnut Cappuccino', Deskripsi_Singkat: 'Espresso double shot dengan microfoam lembut dan sirup hazelnut.', Kategori: 'Kopi', Harga: 28000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-kopi-susu.png' },
        { ID_Produk: 'PRD-010', Nama_Menu: 'Red Velvet Latte', Deskripsi_Singkat: 'Susu creamy dengan cita rasa red velvet lembut dan taburan cocoa.', Kategori: 'Non-Kopi', Harga: 27000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-redvelvet.png' },
        { ID_Produk: 'PRD-011', Nama_Menu: 'Iced Lychee Tea', Deskripsi_Singkat: 'Teh hitam seduh dingin yang menyegarkan dengan buah leci utuh.', Kategori: 'Non-Kopi', Harga: 22000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-lychee-tea.png' },
        { ID_Produk: 'PRD-012', Nama_Menu: 'Hojicha Cream Latte', Deskripsi_Singkat: 'Teh hijau panggang Jepang beraroma karamel dengan susu oat/fresh milk.', Kategori: 'Non-Kopi', Harga: 29000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-matcha.png' },
        { ID_Produk: 'PRD-013', Nama_Menu: 'Fudgy Brownies', Deskripsi_Singkat: 'Brownies cokelat panggang dengan tekstur lembut di dalam dan renyah di luar.', Kategori: 'Pastry & Cemilan', Harga: 24000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-brownies.png' },
        { ID_Produk: 'PRD-014', Nama_Menu: 'Smoked Beef Sandwich', Deskripsi_Singkat: 'Roti panggang garing isi smoked beef, keju cheddar leleh, dan selada segar.', Kategori: 'Pastry & Cemilan', Harga: 32000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-sandwich.png' },
        { ID_Produk: 'PRD-015', Nama_Menu: 'Butter Croissant Classic', Deskripsi_Singkat: 'Croissant klasik berlapis mentega Prancis, harum dan renyah setiap gigitan.', Kategori: 'Pastry & Cemilan', Harga: 22000, Is_Populer: 'FALSE', Status_Stok: 'Tersedia', Foto_URL: './images/menu-croissant.png' }
      ],
      pesanan: [
        {
          ID_Order: 'EH-DEMO-001',
          Nomor_Antrian: 'A-001',
          Waktu: h1,
          Nama_Pemesan: 'Raka Pratama',
          No_WA: '6281234567890',
          Detail_Item: JSON.stringify({
            items: [
              { id: 'PRD-001', nama: 'Kopi Susu El Syifa', qty: 2, harga: 24000, subtotal: 48000 },
              { id: 'PRD-003', nama: 'Croissant Almond', qty: 1, harga: 26000, subtotal: 26000 }
            ],
            catatan: 'Less sugar 1'
          }),
          Total_Bayar: 74000,
          Metode_Bayar: 'QRIS',
          Status_Bayar: 'Lunas',
          Status_Pesanan: 'Siap',
          Status_Nota_WA: 'Terkirim'
        },
        {
          ID_Order: 'EH-DEMO-002',
          Nomor_Antrian: 'A-002',
          Waktu: h2,
          Nama_Pemesan: 'Siti Aminah',
          No_WA: '6285678901234',
          Detail_Item: JSON.stringify({
            items: [
              { id: 'PRD-002', nama: 'Matcha Latte', qty: 1, harga: 28000, subtotal: 28000 }
            ],
            catatan: ''
          }),
          Total_Bayar: 28000,
          Metode_Bayar: 'Transfer',
          Status_Bayar: 'Menunggu',
          Status_Pesanan: 'Diproses',
          Status_Nota_WA: 'Belum'
        }
      ],
      pelanggan: [
        { No_WA: '6281234567890', Nama_Terakhir: 'Raka Pratama', Jumlah_Kunjungan: 3, Total_Belanja: 196000, Tanggal_Terakhir_Order: h1 },
        { No_WA: '6285678901234', Nama_Terakhir: 'Siti Aminah', Jumlah_Kunjungan: 1, Total_Belanja: 28000, Tanggal_Terakhir_Order: h2 }
      ],
      settings: Object.assign({}, state.settings)
    };
  }

  function loadDemoDB() {
    const raw = localStorage.getItem(STORAGE_KEYS.DEMO_DB);
    if (!raw) {
      const seed = getDefaultDemoDB();
      localStorage.setItem(STORAGE_KEYS.DEMO_DB, JSON.stringify(seed));
      return seed;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed.catalogVersion || parsed.catalogVersion < 2) {
        const seed = getDefaultDemoDB();
        parsed.produk = seed.produk;
        parsed.catalogVersion = seed.catalogVersion;
        localStorage.setItem(STORAGE_KEYS.DEMO_DB, JSON.stringify(parsed));
      }
      return parsed;
    } catch (e) {
      const seed = getDefaultDemoDB();
      localStorage.setItem(STORAGE_KEYS.DEMO_DB, JSON.stringify(seed));
      return seed;
    }
  }

  function saveDemoDB(db) {
    localStorage.setItem(STORAGE_KEYS.DEMO_DB, JSON.stringify(db));
  }

  // ========================================================================
  // HELPERS
  // ========================================================================
  function formatRp(num) {
    return 'Rp' + (Number(num) || 0).toLocaleString('id-ID');
  }

  function formatDateTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  function normalizeWa(raw) {
    let digits = String(raw || '').replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    else if (digits.startsWith('8')) digits = '62' + digits;
    return digits;
  }

  function escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => { el.remove(); }, 3400);
  }

  // ========================================================================
  // API LAYER (GAS REST API + DEMO FALLBACK)
  // ========================================================================
  async function apiGet(action, params = {}) {
    if (!state.gasUrl) return null;
    const qs = new URLSearchParams(Object.assign({ action }, params)).toString();
    const res = await fetch(`${state.gasUrl}?${qs}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.message || 'Gagal mengambil data');
    return json.data;
  }

  async function apiPost(action, data = {}, pin = '') {
    if (!state.gasUrl) return null;
    const res = await fetch(state.gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Bebas CORS preflight
      body: JSON.stringify({ action, data, pin })
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.message || 'Operasi gagal');
    return json;
  }

  // ========================================================================
  // INITIALIZATION & PWA
  // ========================================================================
  async function initApp() {
    registerSW();
    bindEvents();
    applyTheme(localStorage.getItem(STORAGE_KEYS.THEME) || 'dark');
    renderCartBadge();
    renderRecentOrderChips();

    // Muat cache lokal dulu agar instan
    const cached = localStorage.getItem(STORAGE_KEYS.CACHE_PUBLIC);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        state.produk = parsed.produk || [];
        if (parsed.settings) Object.assign(state.settings, parsed.settings);
        applySettingsToUI();
        renderPopularMenu();
        renderMenuGrid();
      } catch (e) {}
    }

    await loadPublicData();

    // Cek parameter ?nota=ID_ORDER
    const urlParams = new URLSearchParams(window.location.search);
    const notaId = urlParams.get('nota');
    if (notaId) {
      openNotaById(notaId);
    }
  }

  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      const btn = document.getElementById('btnInstallApp');
      if (btn) btn.style.display = 'inline-flex';
    });
  }

  async function loadPublicData() {
    if (state.gasUrl) {
      try {
        const data = await apiGet('getPublicData');
        state.produk = data.produk || [];
        if (data.settings) Object.assign(state.settings, data.settings);
        localStorage.setItem(STORAGE_KEYS.CACHE_PUBLIC, JSON.stringify(data));
      } catch (err) {
        showToast('Mode offline/cache aktif: ' + err.message);
      }
    } else {
      const db = loadDemoDB();
      state.produk = db.produk;
      Object.assign(state.settings, db.settings);
    }

    if (!localStorage.getItem(STORAGE_KEYS.THEME) && state.settings.Default_Theme) {
      applyTheme(state.settings.Default_Theme.toLowerCase());
    }
    applySettingsToUI();
    renderPopularMenu();
    renderMenuGrid();
  }

  function applySettingsToUI() {
    const s = state.settings;
    document.getElementById('navBrandName').textContent = s.Nama_Toko || 'El Syifa';
    document.getElementById('navBrandSub').textContent = s.Subjudul_Brand || 'kopi spesialti';
    document.getElementById('footerBrandName').textContent = s.Nama_Toko || 'El Syifa';
    document.getElementById('footerBrandSub').textContent = s.Subjudul_Brand || 'kopi spesialti';
    document.getElementById('footerCopyBrand').textContent = `${s.Nama_Toko || 'El Syifa'} ${s.Subjudul_Brand || ''}`;
    document.getElementById('heroTagline').textContent = s.Tagline || 'Kopi spesialti, roti panggang segar, suasana hangat di jantung kota.';
    document.getElementById('footerAddress').textContent = s.Alamat_Kontak || '';
    document.getElementById('staffStoreName').textContent = s.Nama_Toko || 'El Syifa';
    document.getElementById('staffBrandSub').textContent = s.Subjudul_Brand || 'kopi spesialti';
    document.getElementById('connModeBadge').textContent = state.gasUrl ? 'Terhubung GAS Live' : 'Mode Demo Lokal';
  }

  function applyTheme(theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem(STORAGE_KEYS.THEME, t);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#F6F3EC' : '#1B221C');
  }

  // ========================================================================
  // RENDER MENU POPULER & KATALOG
  // ========================================================================
  function renderPopularMenu() {
    const container = document.getElementById('popularGrid');
    let popular = state.produk.filter((p) => String(p.Is_Populer).toUpperCase() === 'TRUE');
    if (popular.length === 0) popular = state.produk.slice(0, 3);

    container.innerHTML = popular.slice(0, 3).map((p) => {
      const habis = p.Status_Stok === 'Habis';
      return `
        <div class="pop-card">
          <img class="pop-avatar" src="${escHtml(p.Foto_URL || './images/menu-kopi-susu.png')}" alt="${escHtml(p.Nama_Menu)}" loading="lazy">
          <h4>${escHtml(p.Nama_Menu)}</h4>
          <div class="pop-price">${formatRp(p.Harga)}</div>
          <button class="btn btn-primary btn-sm" ${habis ? 'disabled' : ''} onclick="addToCart('${escHtml(p.ID_Produk)}')">
            ${habis ? 'Habis' : '+ Pesan'}
          </button>
        </div>
      `;
    }).join('');
  }

  function renderMenuGrid() {
    const container = document.getElementById('menuGrid');
    const q = state.searchQuery.trim().toLowerCase();
    const list = state.produk.filter((p) => {
      const matchCat = state.activeCategory === 'Semua' || p.Kategori === state.activeCategory;
      const matchQ = !q ||
        String(p.Nama_Menu).toLowerCase().includes(q) ||
        String(p.Deskripsi_Singkat).toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    if (list.length === 0) {
      container.innerHTML = `<p class="muted">Menu yang dicari tidak ditemukan.</p>`;
      return;
    }

    container.innerHTML = list.map((p) => {
      const habis = p.Status_Stok === 'Habis';
      return `
        <article class="menu-card ${habis ? 'sold-out' : ''}">
          <div class="menu-card-top">
            <img class="menu-thumb" src="${escHtml(p.Foto_URL || './images/menu-kopi-susu.png')}" alt="${escHtml(p.Nama_Menu)}" loading="lazy">
            <div class="menu-meta">
              <h4>${escHtml(p.Nama_Menu)}</h4>
              <span class="menu-cat-tag">${escHtml(p.Kategori)}</span>
            </div>
          </div>
          <p class="menu-desc">${escHtml(p.Deskripsi_Singkat)}</p>
          <div class="menu-card-bottom">
            <span class="menu-price">${formatRp(p.Harga)}</span>
            ${habis
              ? '<span class="badge-habis">Stok Habis</span>'
              : `<button class="btn btn-primary btn-sm" onclick="addToCart('${escHtml(p.ID_Produk)}')">+ Keranjang</button>`
            }
          </div>
        </article>
      `;
    }).join('');
  }

  // ========================================================================
  // CART & CHECKOUT (QRIS DINAMIS + TRANSFER)
  // ========================================================================
  window.addToCart = function (productId) {
    const prod = state.produk.find((p) => String(p.ID_Produk) === String(productId));
    if (!prod || prod.Status_Stok === 'Habis') return;

    const existing = state.cart.find((c) => String(c.id) === String(productId));
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({
        id: prod.ID_Produk,
        nama: prod.Nama_Menu,
        harga: Number(prod.Harga) || 0,
        qty: 1
      });
    }
    saveCart();
    showToast(`${prod.Nama_Menu} ditambahkan ke keranjang`);
  };

  window.updateCartQty = function (productId, delta) {
    const idx = state.cart.findIndex((c) => String(c.id) === String(productId));
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
    saveCart();
    renderCartModalContent();
  };

  function saveCart() {
    localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(state.cart));
    renderCartBadge();
  }

  function renderCartBadge() {
    const totalQty = state.cart.reduce((s, c) => s + c.qty, 0);
    const totalRp = state.cart.reduce((s, c) => s + c.harga * c.qty, 0);
    document.getElementById('navCartBadge').textContent = totalQty;

    const fcb = document.getElementById('floatingCartBar');
    if (totalQty > 0 && document.getElementById('staffPanel').style.display === 'none') {
      fcb.style.display = 'flex';
      document.getElementById('fcbCount').textContent = `${totalQty} item`;
      document.getElementById('fcbTotal').textContent = formatRp(totalRp);
    } else {
      fcb.style.display = 'none';
    }
  }

  window.openCartOrMenu = function () {
    if (state.cart.length > 0) openCartModal();
    else window.scrollToSection('menu');
  };

  window.openCartModal = function () {
    document.getElementById('checkoutStepForm').style.display = 'block';
    document.getElementById('checkoutStepPayment').style.display = 'none';
    renderCartModalContent();
    openModal('cartModal');
  };

  function renderCartModalContent() {
    const list = document.getElementById('cartItemsList');
    const totalRp = state.cart.reduce((s, c) => s + c.harga * c.qty, 0);
    document.getElementById('cartTotalDisplay').textContent = formatRp(totalRp);

    if (state.cart.length === 0) {
      list.innerHTML = `<p class="muted">Keranjang masih kosong. Yuk pilih menu favoritmu!</p>`;
      document.getElementById('btnSubmitOrder').disabled = true;
      return;
    }

    document.getElementById('btnSubmitOrder').disabled = false;
    list.innerHTML = state.cart.map((c) => `
      <div class="cart-item-row">
        <div>
          <strong>${escHtml(c.nama)}</strong>
          <div class="muted small">${formatRp(c.harga)} / item</div>
        </div>
        <div class="qty-ctrl">
          <button type="button" class="qty-btn" onclick="updateCartQty('${escHtml(c.id)}', -1)">-</button>
          <strong>${c.qty}</strong>
          <button type="button" class="qty-btn" onclick="updateCartQty('${escHtml(c.id)}', 1)">+</button>
        </div>
      </div>
    `).join('');
  }

  async function handleCheckoutSubmit(e) {
    e.preventDefault();
    if (state.cart.length === 0) return;

    const nama = document.getElementById('custName').value.trim();
    const noWa = normalizeWa(document.getElementById('custWa').value);
    const catatan = document.getElementById('custNotes').value.trim();
    const metode = document.querySelector('input[name="payMethod"]:checked').value;

    if (!nama || noWa.length < 10) {
      showToast('Mohon isi Nama dan No. WhatsApp yang valid (08... / 628...)');
      return;
    }

    const btn = document.getElementById('btnSubmitOrder');
    btn.disabled = true;
    btn.textContent = 'Memproses pesanan...';

    try {
      let orderResult;
      if (state.gasUrl) {
        const res = await apiPost('createOrder', {
          nama, no_wa: noWa, items: state.cart, metode_bayar: metode, catatan
        });
        orderResult = res.data.order;
      } else {
        orderResult = createDemoOrder({ nama, no_wa: noWa, items: state.cart, metode_bayar: metode, catatan });
      }

      saveRecentOrder(orderResult.ID_Order, orderResult.Nomor_Antrian);
      state.cart = [];
      saveCart();
      renderPaymentStep(orderResult);
      showToast('Pesanan berhasil dibuat! Antrian ' + orderResult.Nomor_Antrian);
    } catch (err) {
      showToast('Gagal membuat pesanan: ' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Buat Pesanan Sekarang';
    }
  }

  function createDemoOrder({ nama, no_wa, items, metode_bayar, catatan }) {
    const db = loadDemoDB();
    const total = items.reduce((s, it) => s + it.harga * it.qty, 0);
    const nextNum = db.pesanan.length + 1;
    const nomorAntrian = 'A-' + String(nextNum).padStart(3, '0');
    const idOrder = 'EH-DEMO-' + String(nextNum).padStart(3, '0');
    const nowIso = new Date().toISOString();

    const order = {
      ID_Order: idOrder,
      Nomor_Antrian: nomorAntrian,
      Waktu: nowIso,
      Nama_Pemesan: nama,
      No_WA: no_wa,
      Detail_Item: JSON.stringify({
        items: items.map((it) => ({
          id: it.id, nama: it.nama, qty: it.qty, harga: it.harga, subtotal: it.harga * it.qty
        })),
        catatan
      }),
      Total_Bayar: total,
      Metode_Bayar: metode_bayar,
      Status_Bayar: 'Menunggu',
      Status_Pesanan: 'Diproses',
      Status_Nota_WA: 'Belum'
    };

    db.pesanan.unshift(order);
    const cust = db.pelanggan.find((c) => c.No_WA === no_wa);
    if (cust) {
      cust.Nama_Terakhir = nama;
      cust.Jumlah_Kunjungan += 1;
      cust.Total_Belanja += total;
      cust.Tanggal_Terakhir_Order = nowIso;
    } else {
      db.pelanggan.push({
        No_WA: no_wa, Nama_Terakhir: nama, Jumlah_Kunjungan: 1, Total_Belanja: total, Tanggal_Terakhir_Order: nowIso
      });
    }
    saveDemoDB(db);
    return order;
  }

  function renderPaymentStep(order) {
    document.getElementById('checkoutStepForm').style.display = 'none';
    const box = document.getElementById('checkoutStepPayment');
    box.style.display = 'block';

    const isQris = order.Metode_Bayar === 'QRIS';
    const rawQris = state.settings.String_QRIS_Statis || DEMO_STATIC_QRIS;
    const isDemoQris = !state.settings.String_QRIS_Statis;

    box.innerHTML = `
      <div style="text-align:center;">
        <span class="hero-pill">Antrian ${escHtml(order.Nomor_Antrian)} • ${escHtml(order.ID_Order)}</span>
        <h3 style="margin:6px 0;">Total: ${formatRp(order.Total_Bayar)}</h3>
        <p class="muted small">Atas nama <strong>${escHtml(order.Nama_Pemesan)}</strong></p>

        ${isQris ? `
          <div class="qris-box">
            <strong>Scan QRIS Dinamis</strong>
            <div class="small" style="color:#525E54;">Nominal otomatis: ${formatRp(order.Total_Bayar)}</div>
            <canvas id="qrisCanvas"></canvas>
            ${isDemoQris ? '<div class="small" style="color:#99540B;">*QRIS Simulasi (isi String QRIS toko di Pengaturan Admin)</div>' : ''}
          </div>
        ` : `
          <div class="cart-summary-box" style="text-align:left; margin:16px 0;">
            <div class="small muted">Transfer tepat sesuai nominal ke rekening berikut:</div>
            <strong style="font-size:1.08rem; display:block; margin:6px 0;">${escHtml(state.settings.Info_Rekening)}</strong>
            <div>Nominal: <strong>${formatRp(order.Total_Bayar)}</strong></div>
          </div>
        `}

        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap; margin-top:16px;">
          <button class="btn btn-primary" onclick="closeModal('cartModal'); trackSpecificOrder('${escHtml(order.ID_Order)}')">Lacak Pesanan</button>
          <button class="btn btn-outline" onclick="openNotaModal('${escHtml(order.ID_Order)}')">Lihat Nota</button>
        </div>
      </div>
    `;

    if (isQris && window.ElSyifaQR) {
      const dynQris = window.ElSyifaQR.generateDynamicQRIS(rawQris, order.Total_Bayar);
      const canvas = document.getElementById('qrisCanvas');
      if (canvas && dynQris) {
        window.ElSyifaQR.renderQRToCanvas(dynQris, canvas, 220);
      }
    }
  }

  // ========================================================================
  // LACAK PESANAN
  // ========================================================================
  function saveRecentOrder(idOrder, antrian) {
    let rec = JSON.parse(localStorage.getItem(STORAGE_KEYS.RECENT_ORDERS) || '[]');
    rec = rec.filter((r) => r.id !== idOrder);
    rec.unshift({ id: idOrder, antrian });
    localStorage.setItem(STORAGE_KEYS.RECENT_ORDERS, JSON.stringify(rec.slice(0, 5)));
    renderRecentOrderChips();
  }

  function renderRecentOrderChips() {
    const rec = JSON.parse(localStorage.getItem(STORAGE_KEYS.RECENT_ORDERS) || '[]');
    const bar = document.getElementById('recentOrdersBar');
    const chips = document.getElementById('recentOrderChips');
    if (rec.length === 0) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'flex';
    chips.innerHTML = rec.map((r) => `
      <button type="button" class="chip" onclick="trackSpecificOrder('${escHtml(r.id)}')">${escHtml(r.antrian)} (${escHtml(r.id)})</button>
    `).join('');
  }

  window.trackSpecificOrder = function (query) {
    document.getElementById('trackQueryInput').value = query;
    window.scrollToSection('lacak');
    executeTrackOrder(query);
  };

  async function executeTrackOrder(query) {
    const container = document.getElementById('trackResultContainer');
    container.style.display = 'block';
    container.innerHTML = '<p class="muted">Mencari pesanan...</p>';

    try {
      let order = null;
      if (state.gasUrl) {
        const data = await apiGet('trackOrder', { query });
        order = data.order;
      } else {
        const db = loadDemoDB();
        const q = query.trim().toUpperCase();
        order = db.pesanan.find((o) => o.ID_Order.toUpperCase() === q || o.Nomor_Antrian.toUpperCase() === q);
        if (!order) throw new Error(`Pesanan "${query}" tidak ditemukan.`);
      }

      renderTrackResult(order);
    } catch (err) {
      container.innerHTML = `<p style="color:#E57373;">${escHtml(err.message)}</p>`;
    }
  }

  function renderTrackResult(order) {
    const container = document.getElementById('trackResultContainer');
    const lunas = order.Status_Bayar === 'Lunas';
    const st = order.Status_Pesanan;

    const s1 = lunas ? 'done' : 'current';
    const s2 = !lunas ? '' : (st === 'Diproses' ? 'current' : 'done');
    const s3 = !lunas ? '' : (st === 'Siap' ? 'current' : (st === 'Selesai' ? 'done' : ''));
    const s4 = (lunas && st === 'Selesai') ? 'done current' : '';

    let itemsHtml = '';
    try {
      const parsed = JSON.parse(order.Detail_Item || '{}');
      itemsHtml = (parsed.items || []).map((it) => `<li>${escHtml(it.nama)} x${it.qty} — ${formatRp(it.subtotal)}</li>`).join('');
    } catch (e) {}

    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <span class="queue-num">${escHtml(order.Nomor_Antrian)}</span>
          <strong style="margin-left:8px;">${escHtml(order.Nama_Pemesan)}</strong>
          <div class="muted small">${escHtml(order.ID_Order)} • ${formatDateTime(order.Waktu)}</div>
        </div>
        <div>
          <span class="nota-stamp ${lunas ? '' : 'pending'}">${lunas ? 'LUNAS' : 'MENUNGGU BAYAR'}</span>
        </div>
      </div>

      <div class="stepper">
        <div class="step-item ${s1}">1. Menunggu Pembayaran</div>
        <div class="step-item ${s2}">2. Diproses Barista</div>
        <div class="step-item ${s3}">3. Siap Diambil</div>
        <div class="step-item ${s4}">4. Selesai</div>
      </div>

      <ul style="margin:10px 0; padding-left:18px; color:var(--text-muted); font-size:0.9rem;">${itemsHtml}</ul>
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-top:12px;">
        <strong>Total: ${formatRp(order.Total_Bayar)} (${escHtml(order.Metode_Bayar)})</strong>
        ${lunas
          ? `<button class="btn btn-primary btn-sm" onclick="openNotaModal('${escHtml(order.ID_Order)}')">Lihat &amp; Unduh Nota Digital</button>`
          : `<span class="small muted">Nota digital tersedia setelah kasir mengonfirmasi pembayaran.</span>`
        }
      </div>
    `;
  }

  // ========================================================================
  // NOTA DIGITAL (?nota=ID_ORDER), UNDUH PNG, PRINT THERMAL & KIRIM WA
  // ========================================================================
  async function findOrderById(idOrder) {
    if (state.gasUrl) {
      const data = await apiGet('getNota', { id: idOrder });
      return data.order;
    }
    const db = loadDemoDB();
    const ord = db.pesanan.find((o) => o.ID_Order.toUpperCase() === idOrder.toUpperCase());
    if (!ord) throw new Error('Nota tidak ditemukan.');
    return ord;
  }

  window.openNotaModal = async function (idOrder) {
    openModal('notaModal');
    const body = document.getElementById('notaModalBody');
    body.innerHTML = '<p class="muted">Memuat nota digital...</p>';
    try {
      const order = await findOrderById(idOrder);
      renderNotaModal(order);
    } catch (err) {
      body.innerHTML = `<p style="color:#E57373;">${escHtml(err.message)}</p>`;
    }
  };

  function openNotaById(idOrder) {
    window.openNotaModal(idOrder);
  }

  function renderNotaModal(order) {
    const body = document.getElementById('notaModalBody');
    const lunas = order.Status_Bayar === 'Lunas';
    let items = [];
    let catatan = '';
    try {
      const parsed = JSON.parse(order.Detail_Item || '{}');
      items = parsed.items || [];
      catatan = parsed.catatan || '';
    } catch (e) {}

    window._currentNotaOrder = order;

    body.innerHTML = `
      <div class="nota-paper">
        <div style="text-align:center; border-bottom:1px dashed #ccc; padding-bottom:12px; margin-bottom:12px;">
          <strong style="font-size:1.25rem;">${escHtml(state.settings.Nama_Toko)}</strong>
          <div style="font-size:0.8rem; color:#555;">${escHtml(state.settings.Subjudul_Brand)}</div>
          <div style="font-size:0.75rem; color:#666; margin-top:4px;">${escHtml(state.settings.Alamat_Kontak)}</div>
        </div>

        <div style="display:flex; justify-content:space-between; font-size:0.86rem; margin-bottom:10px;">
          <div>
            <div><strong>Antrian: ${escHtml(order.Nomor_Antrian)}</strong></div>
            <div>ID: ${escHtml(order.ID_Order)}</div>
            <div>Pemesan: ${escHtml(order.Nama_Pemesan)}</div>
          </div>
          <div style="text-align:right;">
            <span class="nota-stamp ${lunas ? '' : 'pending'}">${lunas ? 'LUNAS' : 'BELUM LUNAS'}</span>
            <div style="font-size:0.76rem; color:#666; margin-top:4px;">${formatDateTime(order.Waktu)}</div>
          </div>
        </div>

        <div style="border-top:1px dashed #ccc; border-bottom:1px dashed #ccc; padding:10px 0; margin:10px 0;">
          ${items.map((it) => `
            <div style="display:flex; justify-content:space-between; font-size:0.88rem; margin-bottom:4px;">
              <span>${escHtml(it.nama)} x${it.qty}</span>
              <strong>${formatRp(it.subtotal)}</strong>
            </div>
          `).join('')}
          ${catatan ? `<div style="font-size:0.8rem; color:#666; margin-top:6px;">Catatan: ${escHtml(catatan)}</div>` : ''}
        </div>

        <div style="display:flex; justify-content:space-between; font-size:1.05rem;">
          <strong>TOTAL (${escHtml(order.Metode_Bayar)})</strong>
          <strong>${formatRp(order.Total_Bayar)}</strong>
        </div>
      </div>

      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:16px;">
        <button class="btn btn-primary" style="flex:1;" onclick="downloadNotaPNG(window._currentNotaOrder)">⬇ Unduh Nota (PNG)</button>
        <button class="btn btn-outline" style="flex:1;" onclick="sendNotaWA(window._currentNotaOrder)">💬 Kirim ke WA</button>
      </div>
    `;
  }

  window.downloadNotaPNG = function (order) {
    if (!order) return;
    let items = [];
    try { items = JSON.parse(order.Detail_Item || '{}').items || []; } catch (e) {}

    const canvas = document.createElement('canvas');
    const w = 640;
    const h = 380 + items.length * 36;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#1B221C';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.settings.Nama_Toko || 'El Syifa', w / 2, 48);

    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#5E7C64';
    ctx.fillText((state.settings.Subjudul_Brand || 'kopi spesialti').toUpperCase(), w / 2, 74);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#131814';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`Antrian: ${order.Nomor_Antrian}`, 40, 125);
    ctx.font = '16px sans-serif';
    ctx.fillText(`ID: ${order.ID_Order}`, 40, 150);
    ctx.fillText(`Pemesan: ${order.Nama_Pemesan}`, 40, 174);
    ctx.fillText(`Status: ${order.Status_Bayar.toUpperCase()} (${order.Metode_Bayar})`, 40, 198);

    ctx.strokeStyle = '#CCCCCC';
    ctx.beginPath();
    ctx.moveTo(40, 220);
    ctx.lineTo(w - 40, 220);
    ctx.stroke();

    let y = 252;
    items.forEach((it) => {
      ctx.textAlign = 'left';
      ctx.fillText(`${it.nama} x${it.qty}`, 40, y);
      ctx.textAlign = 'right';
      ctx.fillText(formatRp(it.subtotal), w - 40, y);
      y += 34;
    });

    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(w - 40, y);
    ctx.stroke();

    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TOTAL BAYAR', 40, y + 40);
    ctx.textAlign = 'right';
    ctx.fillText(formatRp(order.Total_Bayar), w - 40, y + 40);

    ctx.textAlign = 'center';
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#666666';
    ctx.fillText('Terima kasih telah memesan di ' + (state.settings.Nama_Toko || 'El Syifa'), w / 2, h - 28);

    const link = document.createElement('a');
    link.download = `Nota-${order.ID_Order}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Nota PNG berhasil diunduh!');
  };

  window.sendNotaWA = function (order) {
    if (!order) return;
    let itemsText = '';
    try {
      const items = JSON.parse(order.Detail_Item || '{}').items || [];
      itemsText = items.map((it) => `- ${it.nama} x${it.qty} (${formatRp(it.subtotal)})`).join('\n');
    } catch (e) {}

    const baseUrl = window.location.origin + window.location.pathname;
    const notaUrl = `${baseUrl}?nota=${encodeURIComponent(order.ID_Order)}`;
    const msg =
      `*${state.settings.Nama_Toko} — Nota Digital*\n` +
      `No. Antrian: *${order.Nomor_Antrian}*\n` +
      `ID Order: ${order.ID_Order}\n` +
      `Pemesan: ${order.Nama_Pemesan}\n` +
      `Status Bayar: *${order.Status_Bayar}*\n\n` +
      `${itemsText}\n\n` +
      `*Total: ${formatRp(order.Total_Bayar)}*\n` +
      `Lihat & Unduh Nota Digital:\n${notaUrl}`;

    const waTarget = normalizeWa(order.No_WA);
    window.open(`https://wa.me/${waTarget}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  window.printThermalReceipt = function (order) {
    let items = [];
    try { items = JSON.parse(order.Detail_Item || '{}').items || []; } catch (e) {}

    const area = document.getElementById('printReceiptArea');
    area.innerHTML = `
      <div style="text-align:center; border-bottom:1px dashed #000; padding-bottom:6px; margin-bottom:6px;">
        <strong style="font-size:14px;">${escHtml(state.settings.Nama_Toko)}</strong><br>
        <span>${escHtml(state.settings.Subjudul_Brand)}</span><br>
        <small>${escHtml(state.settings.Alamat_Kontak)}</small>
      </div>
      <div>
        Antrian: <strong>${escHtml(order.Nomor_Antrian)}</strong><br>
        ID: ${escHtml(order.ID_Order)}<br>
        Pemesan: ${escHtml(order.Nama_Pemesan)}<br>
        Waktu: ${formatDateTime(order.Waktu)}
      </div>
      <div style="border-top:1px dashed #000; border-bottom:1px dashed #000; margin:6px 0; padding:6px 0;">
        ${items.map((it) => `
          <div style="display:flex; justify-content:space-between;">
            <span>${escHtml(it.nama)} x${it.qty}</span>
            <span>${formatRp(it.subtotal)}</span>
          </div>
        `).join('')}
      </div>
      <div style="display:flex; justify-content:space-between; font-weight:bold;">
        <span>TOTAL (${escHtml(order.Metode_Bayar)})</span>
        <span>${formatRp(order.Total_Bayar)}</span>
      </div>
      <div style="text-align:center; margin-top:8px;">
        Status: ${escHtml(order.Status_Bayar.toUpperCase())}<br>
        Terima kasih!
      </div>
    `;
    window.print();
  };

  // ========================================================================
  // PANEL STAF (LOGIN, KASIR, PRODUK, PELANGGAN, LAPORAN & AI, PENGATURAN)
  // ========================================================================
  window.openStaffLoginModal = function () {
    if (state.staff.loggedIn) {
      enterStaffPanel();
      return;
    }
    document.getElementById('staffPinInput').value = '';
    openModal('staffLoginModal');
  };

  async function handleStaffLogin(e) {
    e.preventDefault();
    const pin = document.getElementById('staffPinInput').value.trim();
    if (!pin) return;

    try {
      let role;
      if (state.gasUrl) {
        const res = await apiPost('staffLogin', {}, pin);
        role = res.data.role;
      } else {
        const db = loadDemoDB();
        if (pin === String(db.settings.PIN_Admin)) role = 'admin';
        else if (pin === String(db.settings.PIN_Kasir)) role = 'kasir';
        else throw new Error('PIN Staf tidak valid.');
      }

      state.staff.loggedIn = true;
      state.staff.role = role;
      state.staff.pin = pin;
      closeModal('staffLoginModal');
      enterStaffPanel();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function enterStaffPanel() {
    document.getElementById('publicApp').style.display = 'none';
    document.getElementById('navbar').style.display = 'none';
    document.getElementById('floatingCartBar').style.display = 'none';
    document.getElementById('staffPanel').style.display = 'block';
    window.scrollTo(0, 0);

    const isAdmin = state.staff.role === 'admin';
    document.getElementById('staffRoleBadge').textContent = isAdmin ? 'Pemilik (Admin)' : 'Kasir / Barista';
    document.querySelectorAll('.admin-only').forEach((el) => {
      el.style.display = isAdmin ? '' : 'none';
    });

    await refreshStaffData();
    startAutoRefresh();
  }

  window.exitStaffPanel = function () {
    stopAutoRefresh();
    document.getElementById('staffPanel').style.display = 'none';
    document.getElementById('navbar').style.display = '';
    document.getElementById('publicApp').style.display = '';
    window.scrollTo(0, 0);
    renderCartBadge();
    loadPublicData();
  };

  window.logoutStaff = function () {
    state.staff.loggedIn = false;
    state.staff.role = null;
    state.staff.pin = '';
    window.exitStaffPanel();
    showToast('Anda telah keluar dari Panel Staf.');
  };

  function startAutoRefresh() {
    stopAutoRefresh();
    state.staff.autoRefreshTimer = setInterval(() => {
      const chk = document.getElementById('chkAutoRefresh');
      if (state.staff.loggedIn && chk && chk.checked && state.staff.activeTab === 'kasir') {
        refreshStaffData(true);
      }
    }, 15000);
  }

  function stopAutoRefresh() {
    if (state.staff.autoRefreshTimer) {
      clearInterval(state.staff.autoRefreshTimer);
      state.staff.autoRefreshTimer = null;
    }
  }

  window.refreshStaffData = async function (silent = false) {
    try {
      if (state.gasUrl) {
        const res = await apiPost('getStaffData', {}, state.staff.pin);
        const d = res.data;
        state.produk = d.produk || [];
        state.staff.pesanan = d.pesanan || [];
        if (d.pelanggan) state.staff.pelanggan = d.pelanggan;
        if (d.settings) Object.assign(state.settings, d.settings);
      } else {
        const db = loadDemoDB();
        state.produk = db.produk;
        state.staff.pesanan = db.pesanan;
        state.staff.pelanggan = db.pelanggan;
        Object.assign(state.settings, db.settings);
      }

      renderKasirBoard();
      renderQuickStock();
      if (state.staff.role === 'admin') {
        renderStaffProdukTable();
        renderStaffPelangganTable();
        renderReports();
        populateSettingsForm();
      }
      if (!silent) showToast('Data staf diperbarui');
    } catch (err) {
      if (!silent) showToast('Gagal memuat data staf: ' + err.message);
    }
  };

  // --- KASIR & ANTRIAN ---
  function renderKasirBoard() {
    const orders = state.staff.pesanan;
    const menunggu = orders.filter((o) => o.Status_Bayar === 'Menunggu');
    const diproses = orders.filter((o) => o.Status_Bayar === 'Lunas' && o.Status_Pesanan === 'Diproses');
    const siap = orders.filter((o) => o.Status_Bayar === 'Lunas' && o.Status_Pesanan === 'Siap');
    const selesai = orders.filter((o) => o.Status_Bayar === 'Lunas' && o.Status_Pesanan === 'Selesai');

    document.getElementById('cntMenunggu').textContent = menunggu.length;
    document.getElementById('cntDiproses').textContent = diproses.length;
    document.getElementById('cntSiap').textContent = siap.length;
    document.getElementById('cntSelesai').textContent = selesai.length;

    let filtered = menunggu;
    if (state.staff.queueFilter === 'Diproses') filtered = diproses;
    else if (state.staff.queueFilter === 'Siap') filtered = siap;
    else if (state.staff.queueFilter === 'Selesai') filtered = selesai;

    const board = document.getElementById('staffOrdersList');
    if (filtered.length === 0) {
      board.innerHTML = `<div class="card-box muted">Tidak ada pesanan di tab "${escHtml(state.staff.queueFilter)}".</div>`;
      return;
    }

    board.innerHTML = filtered.map((o) => {
      let itemsHtml = '';
      try {
        const parsed = JSON.parse(o.Detail_Item || '{}');
        itemsHtml = (parsed.items || []).map((it) => `${escHtml(it.nama)} x${it.qty}`).join(', ');
        if (parsed.catatan) itemsHtml += ` <span class="muted">(${escHtml(parsed.catatan)})</span>`;
      } catch (e) {}

      const lunas = o.Status_Bayar === 'Lunas';
      return `
        <div class="order-card">
          <div class="order-card-head">
            <div>
              <span class="queue-num">${escHtml(o.Nomor_Antrian)}</span>
              <strong style="margin-left:8px;">${escHtml(o.Nama_Pemesan)}</strong>
              <span class="muted small">(${escHtml(o.No_WA)})</span>
            </div>
            <div>
              <span class="nota-stamp ${lunas ? '' : 'pending'}">${escHtml(o.Status_Bayar)} • ${escHtml(o.Metode_Bayar)}</span>
            </div>
          </div>
          <div class="small muted">${escHtml(o.ID_Order)} • ${formatDateTime(o.Waktu)}</div>
          <div style="margin:10px 0; font-size:0.95rem;">${itemsHtml}</div>
          <strong>Total: ${formatRp(o.Total_Bayar)}</strong>

          <div class="order-actions">
            ${!lunas ? `<button class="btn btn-primary btn-sm" onclick="staffUpdateOrder('${escHtml(o.ID_Order)}', 'Lunas', 'Diproses')">✓ Konfirmasi Lunas</button>` : ''}
            ${lunas && o.Status_Pesanan === 'Diproses' ? `<button class="btn btn-primary btn-sm" onclick="staffUpdateOrder('${escHtml(o.ID_Order)}', 'Lunas', 'Siap')">✓ Tandai Siap</button>` : ''}
            ${lunas && o.Status_Pesanan === 'Siap' ? `<button class="btn btn-outline btn-sm" onclick="staffUpdateOrder('${escHtml(o.ID_Order)}', 'Lunas', 'Selesai')">✓ Selesai</button>` : ''}
            <button class="btn btn-outline btn-sm" onclick="speakQueue('${escHtml(o.Nomor_Antrian)}', '${escHtml(o.Nama_Pemesan)}')">🔊 Panggil</button>
            <button class="btn btn-outline btn-sm" onclick="printOrderById('${escHtml(o.ID_Order)}')">🖨 Cetak Struk</button>
            <button class="btn btn-outline btn-sm" onclick="waOrderById('${escHtml(o.ID_Order)}')">💬 Kirim WA</button>
          </div>
        </div>
      `;
    }).join('');
  }

  window.staffUpdateOrder = async function (idOrder, statusBayar, statusPesanan) {
    try {
      const notaUrl = `${window.location.origin}${window.location.pathname}?nota=${encodeURIComponent(idOrder)}`;
      if (state.gasUrl) {
        const res = await apiPost('updateOrderStatus', {
          id_order: idOrder,
          status_bayar: statusBayar,
          status_pesanan: statusPesanan,
          nota_url: notaUrl
        }, state.staff.pin);
        showToast(res.message || 'Pesanan diperbarui');
      } else {
        const db = loadDemoDB();
        const ord = db.pesanan.find((o) => o.ID_Order === idOrder);
        if (ord) {
          ord.Status_Bayar = statusBayar;
          ord.Status_Pesanan = statusPesanan;
          saveDemoDB(db);
        }
        showToast(`Pesanan ${idOrder} -> ${statusBayar} / ${statusPesanan}`);
      }
      await refreshStaffData(true);
    } catch (err) {
      showToast(err.message);
    }
  };

  window.speakQueue = function (antrian, nama) {
    if (!('speechSynthesis' in window)) {
      showToast('Browser tidak mendukung panggilan suara.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(
      `Nomor antrian ${antrian}, atas nama ${nama}, silakan ambil pesanan di bar.`
    );
    utter.lang = 'id-ID';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
    showToast(`Memanggil antrian ${antrian}...`);
  };

  window.printOrderById = function (idOrder) {
    const ord = state.staff.pesanan.find((o) => o.ID_Order === idOrder);
    if (ord) window.printThermalReceipt(ord);
  };

  window.waOrderById = function (idOrder) {
    const ord = state.staff.pesanan.find((o) => o.ID_Order === idOrder);
    if (ord) window.sendNotaWA(ord);
  };

  function renderQuickStock() {
    const list = document.getElementById('quickStockList');
    list.innerHTML = state.produk.map((p) => {
      const habis = p.Status_Stok === 'Habis';
      return `
        <button class="stock-item-btn" onclick="toggleQuickStock('${escHtml(p.ID_Produk)}', '${habis ? 'Tersedia' : 'Habis'}')">
          <span>${escHtml(p.Nama_Menu)}</span>
          <span class="stock-tag ${habis ? 'habis' : ''}">${escHtml(p.Status_Stok)}</span>
        </button>
      `;
    }).join('');
  }

  window.toggleQuickStock = async function (idProduk, nextStatus) {
    try {
      if (state.gasUrl) {
        await apiPost('toggleMenuStock', { id_produk: idProduk, status_stok: nextStatus }, state.staff.pin);
      } else {
        const db = loadDemoDB();
        const p = db.produk.find((x) => x.ID_Produk === idProduk);
        if (p) p.Status_Stok = nextStatus;
        saveDemoDB(db);
      }
      await refreshStaffData(true);
      showToast(`Stok diubah menjadi ${nextStatus}`);
    } catch (err) {
      showToast(err.message);
    }
  };

  // --- MANAJEMEN PRODUK (ADMIN) ---
  function renderStaffProdukTable() {
    const tbody = document.getElementById('staffProdukBody');
    tbody.innerHTML = state.produk.map((p) => `
      <tr>
        <td><strong>${escHtml(p.Nama_Menu)}</strong></td>
        <td>${escHtml(p.Kategori)}</td>
        <td>${formatRp(p.Harga)}</td>
        <td>${String(p.Is_Populer).toUpperCase() === 'TRUE' ? '⭐ Ya' : 'Tidak'}</td>
        <td><span class="stock-tag ${p.Status_Stok === 'Habis' ? 'habis' : ''}">${escHtml(p.Status_Stok)}</span></td>
        <td>
          <button class="btn btn-outline btn-sm" onclick="openProductModal('${escHtml(p.ID_Produk)}')">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="deleteProduct('${escHtml(p.ID_Produk)}')">Hapus</button>
        </td>
      </tr>
    `).join('');
  }

  window.openProductModal = function (idProduk = '') {
    const prod = idProduk ? state.produk.find((p) => p.ID_Produk === idProduk) : null;
    document.getElementById('productModalTitle').textContent = prod ? 'Edit Menu' : 'Tambah Menu';
    document.getElementById('prodId').value = prod ? prod.ID_Produk : '';
    document.getElementById('prodName').value = prod ? prod.Nama_Menu : '';
    document.getElementById('prodDesc').value = prod ? prod.Deskripsi_Singkat : '';
    document.getElementById('prodCat').value = prod ? prod.Kategori : 'Kopi';
    document.getElementById('prodPrice').value = prod ? prod.Harga : 24000;
    document.getElementById('prodStock').value = prod ? prod.Status_Stok : 'Tersedia';
    document.getElementById('prodPopular').checked = prod ? String(prod.Is_Populer).toUpperCase() === 'TRUE' : false;
    document.getElementById('prodPhotoUrl').value = prod ? prod.Foto_URL : './images/menu-kopi-susu.png';
    document.getElementById('prodPhotoFile').value = '';
    openModal('productModal');
  };

  async function handleProductSubmit(e) {
    e.preventDefault();
    const fileInput = document.getElementById('prodPhotoFile');
    let fotoBase64 = '';
    let fotoMime = '';

    if (fileInput.files && fileInput.files[0]) {
      const file = fileInput.files[0];
      fotoMime = file.type;
      fotoBase64 = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(file);
      });
    }

    const payload = {
      ID_Produk: document.getElementById('prodId').value,
      Nama_Menu: document.getElementById('prodName').value.trim(),
      Deskripsi_Singkat: document.getElementById('prodDesc').value.trim(),
      Kategori: document.getElementById('prodCat').value,
      Harga: Number(document.getElementById('prodPrice').value),
      Status_Stok: document.getElementById('prodStock').value,
      Is_Populer: document.getElementById('prodPopular').checked ? 'TRUE' : 'FALSE',
      Foto_URL: fotoBase64 && !state.gasUrl ? fotoBase64 : document.getElementById('prodPhotoUrl').value.trim(),
      foto_base64: state.gasUrl ? fotoBase64 : '',
      foto_mime: state.gasUrl ? fotoMime : ''
    };

    try {
      if (state.gasUrl) {
        await apiPost('saveProduk', payload, state.staff.pin);
      } else {
        const db = loadDemoDB();
        if (payload.ID_Produk) {
          const idx = db.produk.findIndex((p) => p.ID_Produk === payload.ID_Produk);
          if (idx !== -1) db.produk[idx] = payload;
        } else {
          payload.ID_Produk = 'PRD-' + Date.now().toString().slice(-4);
          db.produk.push(payload);
        }
        saveDemoDB(db);
      }
      closeModal('productModal');
      await refreshStaffData(true);
      showToast('Menu berhasil disimpan!');
    } catch (err) {
      showToast(err.message);
    }
  }

  window.deleteProduct = async function (idProduk) {
    if (!confirm('Hapus menu ini?')) return;
    try {
      if (state.gasUrl) {
        await apiPost('deleteProduk', { id_produk: idProduk }, state.staff.pin);
      } else {
        const db = loadDemoDB();
        db.produk = db.produk.filter((p) => p.ID_Produk !== idProduk);
        saveDemoDB(db);
      }
      await refreshStaffData(true);
      showToast('Menu dihapus.');
    } catch (err) {
      showToast(err.message);
    }
  };

  // --- PELANGGAN (ADMIN) ---
  function renderStaffPelangganTable() {
    const q = (document.getElementById('custSearchInput').value || '').toLowerCase();
    const repeatOnly = document.getElementById('chkRepeatOnly').checked;
    const list = state.staff.pelanggan.filter((c) => {
      const matchQ = !q || String(c.Nama_Terakhir).toLowerCase().includes(q) || String(c.No_WA).includes(q);
      const matchRep = !repeatOnly || Number(c.Jumlah_Kunjungan) > 1;
      return matchQ && matchRep;
    });

    document.getElementById('staffPelangganBody').innerHTML = list.map((c) => `
      <tr>
        <td><a href="https://wa.me/${escHtml(c.No_WA)}" target="_blank" style="color:var(--accent);">${escHtml(c.No_WA)}</a></td>
        <td><strong>${escHtml(c.Nama_Terakhir)}</strong></td>
        <td>${c.Jumlah_Kunjungan}x</td>
        <td>${formatRp(c.Total_Belanja)}</td>
        <td>${formatDateTime(c.Tanggal_Terakhir_Order)}</td>
      </tr>
    `).join('');
  }

  window.exportCustomersCSV = function () {
    const rows = [['No_WA', 'Nama_Terakhir', 'Jumlah_Kunjungan', 'Total_Belanja', 'Tanggal_Terakhir_Order']];
    state.staff.pelanggan.forEach((c) => {
      rows.push([c.No_WA, c.Nama_Terakhir, c.Jumlah_Kunjungan, c.Total_Belanja, c.Tanggal_Terakhir_Order]);
    });
    downloadCSV('pelanggan-elsyifa.csv', rows);
  };

  window.exportOrdersCSV = function () {
    const rows = [['ID_Order', 'Nomor_Antrian', 'Waktu', 'Nama_Pemesan', 'No_WA', 'Total_Bayar', 'Metode_Bayar', 'Status_Bayar', 'Status_Pesanan']];
    state.staff.pesanan.forEach((o) => {
      rows.push([o.ID_Order, o.Nomor_Antrian, o.Waktu, o.Nama_Pemesan, o.No_WA, o.Total_Bayar, o.Metode_Bayar, o.Status_Bayar, o.Status_Pesanan]);
    });
    downloadCSV('laporan-pesanan-elsyifa.csv', rows);
  };

  function downloadCSV(filename, rows) {
    const csv = rows.map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
  }

  // --- LAPORAN GRAFIK & TANYA AI (ADMIN) ---
  function renderReports() {
    const lunasOrders = state.staff.pesanan.filter((o) => o.Status_Bayar === 'Lunas');
    const totalOmzet = lunasOrders.reduce((s, o) => s + (Number(o.Total_Bayar) || 0), 0);
    const avgOrder = lunasOrders.length ? Math.round(totalOmzet / lunasOrders.length) : 0;
    const repeatCount = state.staff.pelanggan.filter((c) => Number(c.Jumlah_Kunjungan) > 1).length;

    document.getElementById('reportKpiGrid').innerHTML = `
      <div class="kpi-card"><small>Omzet Lunas</small><strong>${formatRp(totalOmzet)}</strong></div>
      <div class="kpi-card"><small>Transaksi Lunas</small><strong>${lunasOrders.length}</strong></div>
      <div class="kpi-card"><small>Rata-Rata Order</small><strong>${formatRp(avgOrder)}</strong></div>
      <div class="kpi-card"><small>Repeat Buyer</small><strong>${repeatCount}</strong></div>
    `;

    // Omzet per Jam (08..22)
    const hours = {};
    for (let h = 8; h <= 22; h++) hours[h] = 0;
    lunasOrders.forEach((o) => {
      const d = new Date(o.Waktu);
      if (!isNaN(d.getTime())) {
        const hr = d.getHours();
        if (hours[hr] !== undefined) hours[hr] += Number(o.Total_Bayar) || 0;
      }
    });
    const maxHr = Math.max(1, ...Object.values(hours));
    document.getElementById('hourlyChartBox').innerHTML = Object.keys(hours).map((hr) => {
      const pct = Math.round((hours[hr] / maxHr) * 100);
      if (hours[hr] === 0 && pct === 0) return '';
      return `
        <div class="bar-row">
          <span style="width:48px;">${String(hr).padStart(2, '0')}:00</span>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span style="width:95px; text-align:right;">${formatRp(hours[hr])}</span>
        </div>
      `;
    }).join('') || '<p class="muted small">Belum ada transaksi lunas.</p>';

    // Menu Terlaris
    const menuCount = {};
    let qrisN = 0, tfN = 0;
    lunasOrders.forEach((o) => {
      if (o.Metode_Bayar === 'QRIS') qrisN++; else tfN++;
      try {
        (JSON.parse(o.Detail_Item || '{}').items || []).forEach((it) => {
          menuCount[it.nama] = (menuCount[it.nama] || 0) + (Number(it.qty) || 1);
        });
      } catch (e) {}
    });

    const topMenus = Object.entries(menuCount).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxM = topMenus.length ? topMenus[0][1] : 1;
    document.getElementById('topMenuChartBox').innerHTML = topMenus.map(([name, cnt]) => `
      <div class="bar-row">
        <span style="width:130px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escHtml(name)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round((cnt / maxM) * 100)}%"></div></div>
        <span>${cnt}x</span>
      </div>
    `).join('') || '<p class="muted small">Belum ada data menu terjual.</p>';

    document.getElementById('paymentSplitBox').innerHTML = `
      <div class="small muted">Komposisi Pembayaran Lunas:</div>
      <div style="display:flex; gap:16px; margin-top:6px;">
        <strong>QRIS: ${qrisN}</strong>
        <strong>Transfer: ${tfN}</strong>
      </div>
    `;
  }

  window.askQuickAI = function (q) {
    document.getElementById('aiQuestionInput').value = q;
    document.getElementById('aiChatForm').dispatchEvent(new Event('submit'));
  };

  async function handleAskAI(e) {
    e.preventDefault();
    const input = document.getElementById('aiQuestionInput');
    const q = input.value.trim();
    if (!q) return;

    const log = document.getElementById('aiChatLog');
    log.innerHTML += `<div class="ai-msg user">${escHtml(q)}</div>`;
    input.value = '';
    log.scrollTop = log.scrollHeight;

    const btn = document.getElementById('btnAskAI');
    btn.disabled = true;

    try {
      let answer = '';
      if (state.gasUrl) {
        const res = await apiPost('askAI', { question: q }, state.staff.pin);
        answer = res.data.answer;
      } else {
        answer = generateLocalDemoAI(q);
      }
      log.innerHTML += `<div class="ai-msg bot">${escHtml(answer)}</div>`;
    } catch (err) {
      log.innerHTML += `<div class="ai-msg bot" style="color:#E57373;">${escHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
      log.scrollTop = log.scrollHeight;
    }
  }

  function generateLocalDemoAI(q) {
    const lunas = state.staff.pesanan.filter((o) => o.Status_Bayar === 'Lunas');
    const total = lunas.reduce((s, o) => s + Number(o.Total_Bayar || 0), 0);
    const repeat = state.staff.pelanggan.filter((c) => Number(c.Jumlah_Kunjungan) > 1).length;
    return `[Mode Demo Analisa Lokal]\nBerdasarkan ${lunas.length} transaksi lunas (total omzet ${formatRp(total)}) dan ${state.staff.pelanggan.length} pelanggan (${repeat} repeat buyer):\n` +
      `• Menu andalan seperti Kopi Susu El Syifa & Croissant Almond cocok dipaketkan sebagai "Paket Sarapan Hemat".\n` +
      `• Untuk analisa mendalam dengan Gemini AI, sambungkan URL GAS & isi AI_API_KEY di tab Pengaturan.`;
  }

  // --- PENGATURAN (ADMIN) ---
  function populateSettingsForm() {
    const s = state.settings;
    document.getElementById('setGasUrl').value = state.gasUrl;
    document.getElementById('setNamaToko').value = s.Nama_Toko || 'El Syifa';
    document.getElementById('setSubjudul').value = s.Subjudul_Brand || 'kopi spesialti';
    document.getElementById('setTagline').value = s.Tagline || '';
    document.getElementById('setAlamat').value = s.Alamat_Kontak || '';
    document.getElementById('setQrisStatis').value = s.String_QRIS_Statis || '';
    document.getElementById('setRekening').value = s.Info_Rekening || '';
    document.getElementById('setPinKasir').value = s.PIN_Kasir || '1234';
    document.getElementById('setPinAdmin').value = s.PIN_Admin || '9999';
    document.getElementById('setModeWa').value = s.Mode_WA || 'Manual_1Klik';
    document.getElementById('setDefaultTheme').value = s.Default_Theme || 'Dark';
  }

  async function handleSettingsSubmit(e) {
    e.preventDefault();
    const newGasUrl = document.getElementById('setGasUrl').value.trim();
    localStorage.setItem(STORAGE_KEYS.GAS_URL, newGasUrl);
    state.gasUrl = newGasUrl;

    const payload = {
      Nama_Toko: document.getElementById('setNamaToko').value.trim(),
      Subjudul_Brand: document.getElementById('setSubjudul').value.trim(),
      Tagline: document.getElementById('setTagline').value.trim(),
      Alamat_Kontak: document.getElementById('setAlamat').value.trim(),
      String_QRIS_Statis: document.getElementById('setQrisStatis').value.trim(),
      Info_Rekening: document.getElementById('setRekening').value.trim(),
      PIN_Kasir: document.getElementById('setPinKasir').value.trim(),
      PIN_Admin: document.getElementById('setPinAdmin').value.trim(),
      Mode_WA: document.getElementById('setModeWa').value,
      Default_Theme: document.getElementById('setDefaultTheme').value,
      AI_API_KEY: document.getElementById('setAiKey').value.trim(),
      WA_TOKEN: document.getElementById('setWaToken').value.trim()
    };

    try {
      if (state.gasUrl) {
        await apiPost('savePengaturan', payload, state.staff.pin);
        state.staff.pin = payload.PIN_Admin;
      } else {
        const db = loadDemoDB();
        Object.assign(db.settings, payload);
        saveDemoDB(db);
        state.staff.pin = payload.PIN_Admin;
      }
      Object.assign(state.settings, payload);
      applySettingsToUI();
      showToast('Pengaturan berhasil disimpan!');
    } catch (err) {
      showToast(err.message);
    }
  }

  window.testGasConnection = async function () {
    const url = document.getElementById('setGasUrl').value.trim();
    if (!url) {
      showToast('Masukkan URL Web App GAS terlebih dahulu.');
      return;
    }
    try {
      const res = await fetch(`${url}?action=ping`);
      const json = await res.json();
      if (json.success) showToast(`Koneksi GAS berhasil! (${json.ms || 0} ms)`);
      else throw new Error(json.message);
    } catch (err) {
      showToast('Koneksi gagal: ' + err.message);
    }
  };

  window.resetDemoData = function () {
    localStorage.removeItem(STORAGE_KEYS.DEMO_DB);
    loadDemoDB();
    refreshStaffData();
    showToast('Data Demo berhasil di-reset.');
  };

  // ========================================================================
  // MODALS, NAVIGATION & EVENT BINDINGS
  // ========================================================================
  window.scrollToSection = function (id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  window.openModal = function (id) {
    const m = document.getElementById(id);
    if (m) {
      m.classList.add('open');
      m.setAttribute('aria-hidden', 'false');
    }
  };

  window.closeModal = function (id) {
    const m = document.getElementById(id);
    if (m) {
      m.classList.remove('open');
      m.setAttribute('aria-hidden', 'true');
    }
  };

  window.closeMobileNav = function () {
    document.getElementById('mobileNav').classList.remove('open');
  };

  function bindEvents() {
    document.getElementById('btnThemeToggle').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });

    document.getElementById('btnInstallApp').addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      document.getElementById('btnInstallApp').style.display = 'none';
    });

    document.getElementById('btnMobileMenu').addEventListener('click', () => {
      document.getElementById('mobileNav').classList.toggle('open');
    });

    document.getElementById('btnOpenCart').addEventListener('click', window.openCartModal);
    document.getElementById('btnStaffLogin').addEventListener('click', window.openStaffLoginModal);

    document.getElementById('menuSearchInput').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderMenuGrid();
    });

    document.getElementById('categoryPills').addEventListener('click', (e) => {
      const btn = e.target.closest('.pill');
      if (!btn) return;
      document.querySelectorAll('#categoryPills .pill').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      state.activeCategory = btn.dataset.cat;
      renderMenuGrid();
    });

    document.getElementById('trackForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = document.getElementById('trackQueryInput').value.trim();
      if (q) executeTrackOrder(q);
    });

    document.getElementById('checkoutForm').addEventListener('submit', handleCheckoutSubmit);
    document.getElementById('staffLoginForm').addEventListener('submit', handleStaffLogin);
    document.getElementById('productForm').addEventListener('submit', handleProductSubmit);
    document.getElementById('aiChatForm').addEventListener('submit', handleAskAI);
    document.getElementById('settingsForm').addEventListener('submit', handleSettingsSubmit);

    document.getElementById('custSearchInput').addEventListener('input', renderStaffPelangganTable);
    document.getElementById('chkRepeatOnly').addEventListener('change', renderStaffPelangganTable);

    document.getElementById('staffTabs').addEventListener('click', (e) => {
      const tab = e.target.closest('.staff-tab');
      if (!tab) return;
      const target = tab.dataset.tab;
      state.staff.activeTab = target;
      document.querySelectorAll('.staff-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.staff-pane').forEach((p) => p.classList.remove('active'));
      document.getElementById(`pane-${target}`).classList.add('active');
    });

    document.getElementById('queueFilterTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.q-tab');
      if (!btn) return;
      document.querySelectorAll('.q-tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.staff.queueFilter = btn.dataset.status;
      renderKasirBoard();
    });

    // Tutup modal saat klik backdrop
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.remove('open');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', initApp);
})();
