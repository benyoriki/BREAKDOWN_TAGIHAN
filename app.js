/* Inti aplikasi: router, komponen UI, form, login tersembunyi, tema, PWA. */
(function (BT) {
  'use strict';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var U = BT.U;

  BT.views = {};
  BT.actions = {};
  BT.S = null;            // data yang boleh dilihat saat ini
  BT.state = {};          // filter & pencarian per halaman

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function tanggal(s) {
    if (!s) return '-';
    var p = s.slice(0, 10).split('-'), f = (BT.S && BT.S.settings.formatTanggal) || 'dd/mm/yyyy';
    if (f === 'yyyy-mm-dd') return p.join('-');
    if (f === 'd mmm yyyy') return Number(p[2]) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][p[1] - 1] + ' ' + p[0];
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  var WARNA = { LUNAS: 'g', TERLAMBAT: 'r', BERJALAN: 'y', 'BELUM BAYAR': 'y', lunas: 'g', terlambat: 'r', sebagian: 'b', menunggu: 'y' };
  var LABEL = { lunas: 'Lunas', terlambat: 'Terlambat', sebagian: 'Sebagian', menunggu: 'Belum jatuh tempo' };
  function badge(s) { return '<span class="badge ' + WARNA[s] + '">' + (LABEL[s] || s) + '</span>'; }
  function bar(p) { return '<progress max="100" value="' + p + '">' + p + '%</progress>'; }
  function kosong(judul, isi, tombol) { return '<div class="empty"><b>' + esc(judul) + '</b><p>' + esc(isi) + '</p>' + (tombol || '') + '</div>'; }
  function btn(label, act, id, kelas) {
    return '<button type="button" class="btn ' + (kelas || '') + '" data-act="' + act + '"' + (id ? ' data-id="' + esc(id) + '"' : '') + '>' + label + '</button>';
  }
  function admin() { return BT.Auth.isAdmin(); }
  function orang(id) { var p = BT.S.pelanggan.find(function (x) { return x.id === id; }); return p ? p.nama : '(dihapus)'; }

  /* ---------- notifikasi & dialog ---------- */
  function toast(pesan, gagal) {
    var el = document.createElement('div');
    el.className = 'toast' + (gagal ? ' err' : '');
    el.setAttribute('role', gagal ? 'alert' : 'status');
    el.textContent = pesan;
    $('#toasts').appendChild(el);
    while ($('#toasts').children.length > 2) $('#toasts').firstChild.remove();
    setTimeout(function () { el.remove(); }, gagal ? 6000 : 3000);
  }
  function tutup() { var d = $('#dlg'); if (d.open) d.close(); d.innerHTML = ''; }
  function modal(judul, html) {
    var d = $('#dlg');
    d.innerHTML = '<div class="dlg-head"><h2>' + esc(judul) + '</h2><button type="button" class="x" data-act="tutup" aria-label="Tutup">×</button></div>' + html;
    if (!d.open) d.showModal();
    return d;
  }
  function field(f) {
    var id = 'f_' + f.n, v = f.v == null ? '' : f.v, req = f.req ? ' required' : '', ctl;
    if (f.t === 'select') {
      ctl = '<select id="' + id + '" name="' + f.n + '"' + req + '>' + f.opsi.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      }).join('') + '</select>';
    } else if (f.t === 'textarea') {
      ctl = '<textarea id="' + id + '" name="' + f.n + '" rows="' + (f.rows || 2) + '"' + req + '>' + esc(v) + '</textarea>';
    } else if (f.t === 'rp') {
      ctl = '<input id="' + id + '" name="' + f.n + '" data-rp inputmode="numeric" autocomplete="off" value="' + (v ? U.rp(v).slice(2) : '') + '"' + req + '>';
    } else {
      ctl = '<input id="' + id + '" name="' + f.n + '" type="' + (f.t || 'text') + '" value="' + esc(v) + '"' + req + (f.attr || '') + '>';
      if (f.t === 'password') ctl = '<span class="pw">' + ctl + '<button type="button" data-act="lihatPw">Lihat</button></span>';
    }
    return '<div class="fld' + (f.full ? ' full' : '') + '"><label for="' + id + '">' + esc(f.l) + '</label>' + ctl + (f.hint ? '<small>' + esc(f.hint) + '</small>' : '') + '</div>';
  }
  /* kirim(data) boleh async; kesalahan ditampilkan di dalam form */
  function form(judul, fields, label, kirim, catatan) {
    var d = modal(judul, '<form novalidate>' + (catatan ? '<p class="note">' + esc(catatan) + '</p>' : '') +
      '<div class="grid-f">' + fields.map(field).join('') + '</div><p class="err" role="alert"></p>' +
      '<button type="submit" class="btn pri wide">' + esc(label) + '</button></form>');
    var f = $('form', d);
    f.addEventListener('submit', async function (e) {
      e.preventDefault();
      var tbl = $('button[type=submit]', f), data = {};
      fields.forEach(function (x) {
        var el = f.elements[x.n];
        data[x.n] = x.t === 'rp' ? el.value.replace(/\D/g, '') : el.value;
      });
      tbl.disabled = true;
      try { await kirim(data); }
      catch (x) { $('.err', f).textContent = x.message; $('.err', f).scrollIntoView({ block: 'nearest' }); }
      tbl.disabled = false;
    });
    return f;
  }
  function konfirmasi(judul, pesan, label, ya) {
    modal(judul, '<p>' + esc(pesan) + '</p><p class="err" role="alert"></p><div class="row">' + btn('Batal', 'tutup') + '<button type="button" class="btn danger" id="ya">' + esc(label) + '</button></div>');
    $('#ya').addEventListener('click', function () {
      try { ya(); } catch (e) { $('#dlg .err').textContent = e.message; }
    });
  }
  function selesai(pesan) { tutup(); render(); toast(pesan); }

  /* ---------- router ---------- */
  var publikJarak = null; // data publik yang diunduh dari server
  var MENU = [['beranda', 'Beranda'], ['cicilan', 'Cicilan'], ['tabungan', 'Tabungan'], ['transaksi', 'Transaksi'], ['laporan', 'Laporan']];
  var MENU_ADMIN = [['pelanggan', 'Pelanggan'], ['pengaturan', 'Pengaturan'], ['aktivitas', 'Aktivitas']];

  function sumberData() {
    if (admin()) return BT.DB.data();
    var lokal = BT.DB.data();
    var adaLokal = lokal.pelanggan.length || lokal.transaksi.length;
    if (adaLokal) return BT.DB.publik(lokal);
    return publikJarak ? BT.DB.publik(publikJarak) : BT.DB.publik(lokal);
  }
  function rute() {
    var p = location.hash.replace(/^#\/?/, '').split('/');
    return { hal: p[0] || 'beranda', id: p[1] ? decodeURIComponent(p[1]) : null };
  }
  function nav() {
    var r = rute().hal, a = admin();
    var item = function (m) { return '<a href="#/' + m[0] + '"' + (r === m[0] ? ' aria-current="page"' : '') + '>' + m[1] + '</a>'; };
    $('#side-links').innerHTML = MENU.concat(a ? MENU_ADMIN : []).map(item).join('');
    $('#bottom').innerHTML = MENU.map(item).join('');
    $('#top-links').innerHTML = a ? MENU_ADMIN.map(item).join('') : '';
    $('#mode').innerHTML = a ? '<span class="badge g">Mode Admin</span> ' + btn('Logout', 'logout', '', 'small') : '';
    $('#cari-global').hidden = false;
  }
  function render() {
    var r = rute(), view = BT.views[r.hal];
    if (!view || (!admin() && MENU_ADMIN.some(function (m) { return m[0] === r.hal; }))) { view = BT.views.beranda; r = { hal: 'beranda' }; }
    try {
      BT.S = sumberData();
      nav();
      var el = document.activeElement, fokus = el && el.id && $('#view').contains(el) ? el.id : null;
      var pos = fokus && el.selectionStart;
      $('#view').innerHTML = (r.id ? '<a class="back" href="#/' + r.hal + '">← Kembali</a>' : '') + view(r.id);
      if (fokus && $('#' + fokus)) {
        $('#' + fokus).focus();
        if (pos != null && $('#' + fokus).setSelectionRange) try { $('#' + fokus).setSelectionRange(pos, pos); } catch (e) { /* tipe input tanpa kursor */ }
      }
    } catch (e) {
      $('#view').innerHTML = kosong('Terjadi kesalahan', e.message);
      console.error(e);
    }
  }

  /* ---------- login tersembunyi ---------- */
  var ketuk = [];
  function tapLogo() {
    var kini = Date.now();
    if (ketuk.length && kini - ketuk[ketuk.length - 1] > 700) ketuk = [];
    ketuk.push(kini);
    if (ketuk.length < 5) return;
    var cepat = kini - ketuk[0] <= 2500;
    ketuk = [];
    if (cepat && !admin()) layarLogin();
  }
  function layarLogin() {
    var baru = !BT.Auth.adaAkun();
    var f = [{ n: 'email', l: 'Email admin', t: 'email', req: 1, full: 1, attr: ' autocomplete="username"' },
      { n: 'pw', l: 'Password admin', t: 'password', req: 1, full: 1, hint: baru ? 'Minimal 8 karakter.' : '' }];
    if (baru) f.push({ n: 'pw2', l: 'Ulangi password', t: 'password', req: 1, full: 1 });
    form(baru ? 'Buat Akun Admin' : 'Login Admin', f, baru ? 'Buat akun & masuk' : 'Masuk', async function (d) {
      if (baru) {
        if (d.pw !== d.pw2) throw new Error('Ulangan password tidak sama.');
        await BT.Auth.buatAkun(d.email, d.pw);
      } else await BT.Auth.login(d.email, d.pw);
      location.hash = '#/beranda';
      selesai('Berhasil masuk sebagai Admin');
    }, baru ? 'Pengaturan awal. Akun ini hanya berlaku di perangkat dan browser ini.' : 'BREAKDOWN TAGIHAN');
  }

  /* ---------- tema ---------- */
  function tema(t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('bt_tema', t); } catch (e) { /* abaikan */ }
  }

  Object.assign(BT.actions, {
    tutup: tutup,
    logo: tapLogo,
    tema: function () { tema(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); },
    logout: function () { BT.Auth.logout(); tutup(); location.hash = '#/beranda'; render(); toast('Anda kembali ke mode publik'); },
    lihatPw: function (id, el) {
      var i = el.previousElementSibling, lihat = i.type === 'password';
      i.type = lihat ? 'text' : 'password';
      el.textContent = lihat ? 'Sembunyikan' : 'Lihat';
    },
    set: function (id) { var p = id.split(':'); BT.state[p[0]] = p[1]; render(); }
  });

  Object.assign(BT, { $: $, esc: esc, tanggal: tanggal, badge: badge, bar: bar, kosong: kosong, btn: btn, admin: admin, orang: orang,
    toast: toast, modal: modal, form: form, konfirmasi: konfirmasi, selesai: selesai, tutup: tutup, render: render, tema: tema });

  BT.mulai = function () {
    var t = null;
    try { t = localStorage.getItem('bt_tema'); } catch (e) { /* abaikan */ }
    tema(t || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var fn = BT.actions[el.dataset.act];
      if (!fn) return;
      BT.Auth.sentuh();
      try { fn(el.dataset.id, el); } catch (x) { toast(x.message, true); }
    });
    document.addEventListener('input', function (e) {
      var el = e.target;
      if (el.hasAttribute('data-rp')) {
        var v = el.value.replace(/\D/g, '').slice(0, 13);
        el.value = v ? U.rp(Number(v)).slice(2) : '';
      }
      if (el.dataset.filter) { BT.state[el.dataset.filter] = el.value; render(); }
    });
    $('#cari-global').addEventListener('submit', function (e) {
      e.preventDefault();
      BT.state.qc = e.target.q.value;
      BT.state.fs = 'SEMUA';
      if (rute().hal === 'cicilan' && !rute().id) render(); else location.hash = '#/cicilan';
    });
    window.addEventListener('hashchange', function () { tutup(); render(); window.scrollTo(0, 0); });
    window.addEventListener('storage', render);
    var jaringan = function () { $('#offline').hidden = navigator.onLine; };
    window.addEventListener('online', jaringan);
    window.addEventListener('offline', jaringan);
    jaringan();

    var janji = null;
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); janji = e; $('#pasang').hidden = false; });
    BT.actions.pasang = function () { if (janji) { janji.prompt(); janji = null; $('#pasang').hidden = true; } };

    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(function () {});

    /* sesi admin berakhir setelah 30 menit tanpa aktivitas */
    var sebelumnya = admin();
    setInterval(function () { if (sebelumnya && !admin()) { tutup(); render(); toast('Sesi Admin berakhir', true); } sebelumnya = admin(); }, 5000);

    render();
    fetch('./data-publik.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : null; }).then(function (txt) {
      if (!txt) return;
      publikJarak = BT.DB.bacaBackup(txt);
      if (!admin()) render();
    }).catch(function () { /* belum ada data publik */ });
  };
})(window.BT);
