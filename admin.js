/* Semua aksi pengelolaan. Perlindungan sebenarnya ada di database.js (ubah()). */
(function (BT) {
  'use strict';
  var U = BT.U, DB = BT.DB, esc = BT.esc, rp = U.rp;

  function wajib() { if (!BT.admin()) throw new Error('Akses ditolak. Silakan login sebagai Admin.'); return DB.data(); }
  function cariId(list, id) { return list.find(function (x) { return x.id === id; }); }
  function opsiOrang(d) {
    var l = d.pelanggan.filter(function (p) { return !p.dihapus; }).map(function (p) { return [p.id, p.nama + (p.wa ? ' (' + p.wa + ')' : '')]; });
    if (!l.length) throw new Error('Tambahkan pelanggan terlebih dahulu di menu Pelanggan.');
    return [['', 'Pilih pelanggan']].concat(l);
  }
  var metode = function (v) { return { n: 'metode', l: 'Metode pembayaran', t: 'select', v: v || 'Tunai', opsi: DB.METODE.map(function (m) { return [m, m]; }) }; };
  var periode = function (v) { return { n: 'periode', l: 'Periode', t: 'select', v: v || 'bulanan', opsi: Object.keys(DB.PERIODE).map(function (k) { return [k, DB.PERIODE[k]]; }) }; };

  function pelangganForm(id) {
    var p = (id && cariId(wajib().pelanggan, id)) || (wajib(), {});
    BT.form(id ? 'Edit Pelanggan' : 'Tambah Pelanggan', [
      { n: 'nama', l: 'Nama pelanggan', v: p.nama, req: 1, full: 1 }, { n: 'wa', l: 'Nomor WhatsApp', t: 'tel', v: p.wa },
      { n: 'email', l: 'Email (opsional)', t: 'email', v: p.email }, { n: 'catatan', l: 'Catatan pribadi', t: 'textarea', v: p.catatan, full: 1 }
    ], 'Simpan', function (x) { DB.simpanPelanggan(x, id); BT.selesai('Pelanggan disimpan'); });
  }

  function cicilanForm(id) {
    var d = wajib(), c = (id && cariId(d.cicilan, id)) || {}, h = id ? DB.hitungCicilan(d, c) : { dp: 0 };
    var hari = U.hariIni();
    BT.form(id ? 'Edit Cicilan' : 'Cicilan Baru', [
      { n: 'pelangganId', l: 'Pelanggan', t: 'select', v: c.pelangganId, opsi: opsiOrang(d), full: 1 },
      { n: 'barang', l: 'Nama barang', v: c.barang, req: 1 }, { n: 'tglBeli', l: 'Tanggal pembelian', t: 'date', v: c.tglBeli || hari },
      { n: 'harga', l: 'Harga barang (Rp)', t: 'rp', v: c.harga }, { n: 'dp', l: 'Uang muka / DP (Rp)', t: 'rp', v: h.dp },
      periode(c.periode), { n: 'intervalHari', l: 'Jarak hari (periode khusus)', t: 'number', v: c.intervalHari || '', attr: ' min="1"' },
      { n: 'jumlah', l: 'Jumlah angsuran (kali)', t: 'number', v: c.nominal ? '' : c.jumlah || '', attr: ' min="1"' },
      { n: 'nominal', l: 'Atau nominal per angsuran (Rp)', t: 'rp', v: c.nominal, hint: 'Kosongkan agar dibagi rata.' },
      { n: 'mulai', l: 'Jatuh tempo pertama', t: 'date', v: c.mulai || U.tambahBulan(hari, 1), hint: 'Jadwal berikutnya dihitung otomatis.' },
      metode(),
      { n: 'hargaModal', l: 'Harga modal (opsional)', t: 'rp', v: c.hargaModal, hint: 'Untuk menghitung margin. Tidak tampil ke publik.' },
      { n: 'ket', l: 'Keterangan barang (tidak tampil ke publik)', v: c.ket }, { n: 'catatan', l: 'Catatan tambahan', t: 'textarea', v: c.catatan, full: 1 }
    ], 'Simpan cicilan', function (x) {
      var baru = DB.simpanCicilan(x, id);
      location.hash = '#/cicilan/' + baru.id;
      BT.selesai('Cicilan disimpan');
    }, 'Sisa pokok = harga barang dikurangi DP.');
  }

  function bayar(id) {
    var d = wajib();
    var buka = d.cicilan.filter(function (c) { return !c.dihapus && DB.hitungCicilan(d, c).sisa > 0; });
    if (!buka.length) throw new Error('Tidak ada cicilan yang perlu dibayar.');
    var awal = cariId(buka, id), h = awal && DB.hitungCicilan(d, awal);
    var f = BT.form('Catat Pembayaran', [
      { n: 'cicilanId', l: 'Cicilan', t: 'select', v: id, full: 1, opsi: [['', 'Pilih cicilan']].concat(buka.map(function (c) { return [c.id, (cariId(d.pelanggan, c.pelangganId) || {}).nama + ' · ' + c.barang + ' · sisa ' + rp(DB.hitungCicilan(d, c).sisa)]; })) },
      { n: 'tanggal', l: 'Tanggal pembayaran', t: 'date', v: U.hariIni() },
      { n: 'nominal', l: 'Nominal dibayar (Rp)', t: 'rp', v: h && h.berikut.kurang, hint: 'Boleh sebagian, atau lebih dari satu angsuran sekaligus.' },
      metode(), { n: 'bukti', l: 'Bukti / nomor referensi' }, { n: 'ket', l: 'Keterangan', full: 1 }
    ], 'Simpan pembayaran', function (x) {
      x.jenis = 'angsuran';
      DB.catatTransaksi(x);
      var lunas = DB.hitungCicilan(DB.data(), cariId(DB.data().cicilan, x.cicilanId)).sisa === 0;
      BT.selesai(lunas ? 'Pembayaran berhasil. Cicilan LUNAS!' : 'Pembayaran berhasil dicatat');
    });
    f.elements.cicilanId.addEventListener('change', function () {
      var c = cariId(buka, this.value);
      f.elements.nominal.value = c ? rp(DB.hitungCicilan(d, c).berikut.kurang).slice(2) : '';
    });
  }

  function tabunganForm(id) {
    var d = wajib(), t = (id && cariId(d.tabungan, id)) || {};
    BT.form(id ? 'Edit Tabungan' : 'Tabungan Baru', [
      { n: 'pelangganId', l: 'Nama penabung', t: 'select', v: t.pelangganId, opsi: opsiOrang(d), full: 1 },
      { n: 'target', l: 'Target tabungan (Rp)', t: 'rp', v: t.target }, { n: 'nominal', l: 'Nominal setoran rencana (Rp)', t: 'rp', v: t.nominal },
      { n: 'mulai', l: 'Tanggal mulai', t: 'date', v: t.mulai || U.hariIni() }, { n: 'selesai', l: 'Target tanggal selesai', t: 'date', v: t.selesai },
      periode(t.periode), { n: 'ket', l: 'Keterangan', v: t.ket }
    ], 'Simpan tabungan', function (x) {
      var baru = DB.simpanTabungan(x, id);
      location.hash = '#/tabungan/' + baru.id;
      BT.selesai('Tabungan disimpan');
    }, 'Nomor WhatsApp diambil dari data pelanggan.');
  }

  function mutasi(id, jenis) {
    var d = wajib(), t = cariId(d.tabungan, id), h = DB.hitungTabungan(d, t), s = jenis === 'setoran';
    BT.form(s ? 'Tambah Setoran' : 'Catat Penarikan', [
      { n: 'tanggal', l: 'Tanggal', t: 'date', v: U.hariIni() }, { n: 'nominal', l: 'Nominal (Rp)', t: 'rp', v: s ? t.nominal : '' },
      metode(), { n: 'bukti', l: 'Bukti / nomor referensi' }, { n: 'ket', l: 'Keterangan', full: 1 }
    ], 'Simpan', function (x) {
      x.jenis = jenis; x.tabunganId = id;
      DB.catatTransaksi(x);
      var kini = DB.hitungTabungan(DB.data(), t);
      BT.selesai(s && kini.tercapai ? 'Setoran disimpan. Target tabungan tercapai!' : s ? 'Setoran disimpan' : 'Penarikan disimpan');
    }, 'Saldo saat ini ' + rp(h.saldo));
  }

  function transaksiBaru() {
    wajib();
    var opsi = ['masuk_lain', 'operasional', 'keluar_lain'].map(function (k) { return [k, DB.JENIS[k].label]; });
    BT.form('Transaksi Lainnya', [
      { n: 'jenis', l: 'Kategori', t: 'select', opsi: opsi, full: 1 }, { n: 'tanggal', l: 'Tanggal', t: 'date', v: U.hariIni() },
      { n: 'nominal', l: 'Nominal (Rp)', t: 'rp' }, { n: 'nama', l: 'Nama (opsional)' }, metode(),
      { n: 'ket', l: 'Keterangan', full: 1 }, { n: 'bukti', l: 'Bukti / catatan', full: 1 }
    ], 'Simpan', function (x) { DB.catatTransaksi(x); BT.selesai('Transaksi disimpan'); },
    'Pembayaran cicilan dicatat dari halaman Cicilan; setoran dan penarikan dari halaman Tabungan.');
  }

  function transaksiEdit(id) {
    var t = cariId(wajib().transaksi, id);
    BT.form('Edit Transaksi', [
      { n: 'tanggal', l: 'Tanggal', t: 'date', v: t.tanggal }, { n: 'nominal', l: 'Nominal (Rp)', t: 'rp', v: t.nominal },
      metode(t.metode), { n: 'bukti', l: 'Bukti / catatan', v: t.bukti }, { n: 'ket', l: 'Keterangan', v: t.ket, full: 1 },
      { n: 'alasan', l: 'Alasan perubahan', full: 1 }
    ], 'Simpan perubahan', function (x) { DB.ubahTransaksi(id, x); BT.selesai('Transaksi diperbarui'); }, 'Nilai lama tetap tersimpan di riwayat perubahan.');
  }

  function transaksiBatal(id) {
    wajib();
    BT.form('Batalkan Transaksi', [{ n: 'alasan', l: 'Alasan pembatalan', t: 'textarea', full: 1, req: 1 }], 'Batalkan transaksi',
      function (x) { DB.batalkanTransaksi(id, x.alasan); BT.selesai('Transaksi dibatalkan'); },
      'Transaksi tidak dihapus. Ia tetap tercatat, tetapi tidak dihitung lagi.');
  }

  function hapus(judul, pesan, fn, tujuan) {
    wajib();
    BT.konfirmasi(judul, pesan, 'Ya, hapus', function () { fn(); if (tujuan) location.hash = tujuan; BT.selesai('Data dihapus'); });
  }

  function ingatkan(id) {
    var d = wajib(), c = cariId(d.cicilan, id), h = DB.hitungCicilan(d, c), p = cariId(d.pelanggan, c.pelangganId);
    var nom = h.tempoTelat ? h.nominalTelat : h.berikut.kurang, tempo = h.tempoTelat || h.berikut.tempo;
    var pesan = 'Hallo ' + p.nama + ', kami ingin mengingatkan bahwa cicilan Anda sebesar ' + rp(nom) +
      (tempo <= U.hariIni() ? ' telah memasuki tanggal jatuh tempo ' : ' akan jatuh tempo pada ') + BT.tanggal(tempo) + '. Terima kasih.';
    BT.form('Pengingat WhatsApp', [{ n: 'wa', l: 'Nomor WhatsApp', t: 'tel', v: p.wa, full: 1 }, { n: 'pesan', l: 'Pesan (bisa diedit)', t: 'textarea', rows: 5, v: pesan, full: 1 }],
      'Buka WhatsApp', function (x) {
        var no = x.wa.replace(/\D/g, '').replace(/^0/, '62');
        if (no.length < 9) throw new Error('Nomor WhatsApp belum benar.');
        window.open('https://wa.me/' + no + '?text=' + encodeURIComponent(x.pesan), '_blank', 'noopener');
        BT.tutup();
      });
  }

  /* ---------- halaman khusus admin ---------- */
  BT.views.pelanggan = function (id) {
    var d = wajib(), R = BT.ringkasan(d);
    var rekap = function (pid) {
      var c = R.cic.filter(function (x) { return x.c.pelangganId === pid; }), t = R.tab.filter(function (x) { return x.t.pelangganId === pid; });
      var s = function (a, f) { return a.reduce(function (n, x) { return n + f(x); }, 0); };
      return { c: c, t: t, wajib: s(c, function (x) { return x.h.pokok; }), bayar: s(c, function (x) { return x.h.bayar; }), sisa: s(c, function (x) { return x.h.sisa; }), saldo: s(t, function (x) { return x.h.saldo; }) };
    };
    if (id) {
      var p = d.pelanggan.find(function (x) { return x.id === id && !x.dihapus; });
      if (!p) return BT.kosong('Tidak ditemukan', 'Pelanggan tidak tersedia.');
      var k = rekap(id);
      var trx = d.transaksi.filter(function (t) { return t.pelangganId === id; }).sort(function (a, b) { return b.tanggal.localeCompare(a.tanggal); });
      return '<div class="head"><div><h1>' + esc(p.nama) + '</h1><div class="mut">' + esc([p.wa, p.email].filter(Boolean).join(' · ')) + '</div></div></div>' +
        '<div class="row">' + BT.btn('Edit', 'pelangganForm', id, 'pri') + BT.btn('Hapus', 'pelangganHapus', id, 'dangerline') + '</div>' +
        '<div class="card mini">' + [['Total kewajiban', rp(k.wajib)], ['Total dibayar', rp(k.bayar)], ['Sisa kewajiban', rp(k.sisa)], ['Saldo tabungan', rp(k.saldo)], ['Catatan', p.catatan || '-']].map(function (x) { return '<div><small>' + x[0] + '</small><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
        '<div class="cols two"><section class="card"><h2>Cicilan &amp; tabungan</h2>' + (k.c.map(function (x) {
          return '<a class="li" href="#/cicilan/' + x.c.id + '"><span><b>' + esc(x.c.barang) + '</b><small>Cicilan · sisa ' + rp(x.h.sisa) + '</small></span>' + BT.badge(x.h.status) + '</a>';
        }).join('') + k.t.map(function (x) {
          return '<a class="li" href="#/tabungan/' + x.t.id + '"><span><b>Tabungan</b><small>Target ' + rp(x.t.target) + '</small></span><b>' + rp(x.h.saldo) + '</b></a>';
        }).join('') || '<p class="mut">Belum ada.</p>') + '</section><section class="card"><h2>Riwayat transaksi</h2>' + (trx.map(function (t) {
          return '<a class="li' + (t.batal ? ' void' : '') + '" href="#/transaksi/' + t.id + '"><span><b>' + BT.tanggal(t.tanggal) + '</b><small>' + DB.JENIS[t.jenis].label + '</small></span><b>' + rp(t.nominal) + '</b></a>';
        }).join('') || '<p class="mut">Belum ada.</p>') + '</section></div>';
    }
    var q = (BT.state.qp || '').toLowerCase();
    var list = d.pelanggan.filter(function (p) { return !p.dihapus && (p.nama + ' ' + p.wa).toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });
    return '<div class="head"><h1>Pelanggan</h1>' + BT.btn('+ Tambah Pelanggan', 'pelangganBaru', '', 'pri') + '</div>' +
      '<div class="toolbar"><label class="fil grow">Cari nama<input id="qp" type="search" data-filter="qp" value="' + esc(BT.state.qp || '') + '"></label></div>' +
      (list.length ? '<section class="card">' + list.map(function (p) {
        var k = rekap(p.id);
        return '<a class="li" href="#/pelanggan/' + p.id + '"><span><b>' + esc(p.nama) + '</b><small>' + esc(p.wa || 'Tanpa nomor') + ' · ' + k.c.length + ' cicilan · ' + k.t.length + ' tabungan</small></span><span class="right"><b>' + rp(k.sisa) + '</b><small>sisa kewajiban</small></span></a>';
      }).join('') + '</section>' : BT.kosong('Belum ada pelanggan', 'Tambahkan pelanggan untuk mulai mencatat.'));
  };

  BT.views.aktivitas = function () {
    var d = wajib();
    return '<div class="head"><h1>Riwayat Aktivitas</h1></div>' + (d.aktivitas.length ? '<section class="card">' + d.aktivitas.slice(0, 200).map(function (a) {
      return '<div class="li"><span><b>' + esc(a.aksi) + '</b><small>' + new Date(a.waktu).toLocaleString('id-ID') + ' · ' + esc(a.oleh) + '</small></span></div>';
    }).join('') + '</section>' : BT.kosong('Belum ada aktivitas', 'Perubahan data akan tercatat di sini.'));
  };

  BT.views.pengaturan = function () {
    var s = wajib().settings;
    var blok = function (j, ket, isi) { return '<section class="card"><h2>' + j + '</h2><p class="mut">' + ket + '</p><div class="row">' + isi + '</div></section>'; };
    return '<div class="head"><h1>Pengaturan</h1></div><div class="cols two">' +
      blok('Profil usaha', esc(s.namaUsaha || 'Nama usaha belum diisi') + '. Mata uang: Rupiah.' + (s.samarkanNama ? ' Nama di mode publik disamarkan.' : ' Nama di mode publik ditampilkan lengkap.'),
        BT.btn('Ubah profil', 'profil', '', 'pri') + '<label class="btn filebtn">Pilih logo usaha<input type="file" id="logoFile" accept="image/png,image/jpeg"></label>' + (s.logo ? '<img class="logo-prev" src="' + esc(s.logo) + '" alt="Logo usaha">' : '')) +
      blok('Akun Admin', esc(BT.Auth.email()), BT.btn('Ganti email / password', 'akun') + BT.btn('Logout', 'logout')) +
      blok('Tampilan', 'Mode terang atau gelap.', BT.btn('Ganti mode', 'tema')) +
      blok('Backup &amp; restore', 'Data tersimpan hanya di browser ini. Unduh backup secara rutin.', BT.btn('Unduh backup JSON', 'backup', '', 'pri') + '<label class="btn filebtn">Pulihkan dari backup<input type="file" id="restoreFile" accept=".json,application/json"></label>') +
      blok('Data publik', 'Unduh data-publik.json lalu unggah ke root repository agar pengunjung lain dapat melihat rekap. WhatsApp, email, dan catatan tidak disertakan.', BT.btn('Unduh data publik', 'dataPublik', '', 'out')) +
      '</div>';
  };

  function profil() {
    var s = wajib().settings;
    BT.form('Profil Usaha', [
      { n: 'namaUsaha', l: 'Nama usaha', v: s.namaUsaha, full: 1 }, { n: 'wa', l: 'Nomor WhatsApp usaha', t: 'tel', v: s.wa }, { n: 'alamat', l: 'Alamat usaha', v: s.alamat },
      { n: 'formatTanggal', l: 'Format tanggal', t: 'select', v: s.formatTanggal, opsi: [['dd/mm/yyyy', '28/12/2026'], ['d mmm yyyy', '28 Des 2026'], ['yyyy-mm-dd', '2026-12-28']] },
      { n: 'samarkanNama', l: 'Nama pelanggan di mode publik', t: 'select', v: s.samarkanNama ? '1' : '0', opsi: [['1', 'Disamarkan (Je***)'], ['0', 'Tampilkan lengkap']] }
    ], 'Simpan', function (x) { x.samarkanNama = x.samarkanNama === '1'; DB.simpanSettings(x); BT.selesai('Pengaturan disimpan'); });
  }
  function akun() {
    wajib();
    BT.form('Akun Admin', [{ n: 'lama', l: 'Password lama', t: 'password', full: 1 }, { n: 'email', l: 'Email', t: 'email', v: BT.Auth.email(), full: 1 }, { n: 'baru', l: 'Password baru', t: 'password', full: 1, hint: 'Minimal 8 karakter.' }],
      'Simpan', async function (x) { await BT.Auth.ganti(x.lama, x.email, x.baru); BT.selesai('Akun diperbarui'); });
  }

  document.addEventListener('change', function (e) {
    var el = e.target, file = el.files && el.files[0];
    if (!file) return;
    if (el.id === 'restoreFile') {
      file.text().then(function (txt) {
        wajib();
        var x = DB.bacaBackup(txt);
        BT.konfirmasi('Pulihkan data?', 'Data di perangkat ini akan diganti dengan isi backup: ' + x.pelanggan.length + ' pelanggan, ' + x.cicilan.length + ' cicilan, ' + x.transaksi.length + ' transaksi. Unduh backup data sekarang lebih dulu bila perlu.', 'Ya, pulihkan', function () {
          DB.restore(txt); BT.selesai('Data berhasil dipulihkan');
        });
      }).catch(function (x) { BT.toast(x.message, true); });
      el.value = '';
    }
    if (el.id === 'logoFile') {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        try { DB.simpanSettings({ logo: c.toDataURL('image/png') }); BT.selesai('Logo disimpan'); } catch (x) { BT.toast(x.message, true); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { BT.toast('Gambar tidak dapat dibaca.', true); };
      img.src = url;
    }
  });

  Object.assign(BT.actions, {
    pelangganBaru: function () { pelangganForm(); }, pelangganForm: pelangganForm,
    pelangganHapus: function (id) { hapus('Hapus pelanggan?', 'Pelanggan disembunyikan dari daftar. Riwayat transaksinya tetap tersimpan.', function () { DB.hapusPelanggan(id); }, '#/pelanggan'); },
    cicilanForm: cicilanForm,
    cicilanHapus: function (id) {
      var d = wajib(), h = DB.hitungCicilan(d, cariId(d.cicilan, id));
      hapus('Hapus cicilan?', 'Sisa tagihan ' + rp(h.sisa) + ' tidak akan ditagih lagi. Uang yang sudah diterima tetap tercatat di transaksi; batalkan transaksinya lebih dulu bila salah input.', function () { DB.hapusCicilan(id); }, '#/cicilan');
    },
    bayar: bayar, ingatkan: ingatkan, tabunganForm: tabunganForm,
    tabunganHapus: function (id) { hapus('Hapus tabungan?', 'Hanya bisa bila saldo sudah nol. Riwayat tetap tersimpan.', function () { DB.hapusTabungan(id); }, '#/tabungan'); },
    setor: function (id) { mutasi(id, 'setoran'); }, tarik: function (id) { mutasi(id, 'penarikan'); },
    transaksiBaru: transaksiBaru, transaksiEdit: transaksiEdit, transaksiBatal: transaksiBatal,
    profil: profil, akun: akun,
    backup: function () { BT.unduh(new Blob([DB.backup()], { type: 'application/json' }), 'breakdown-tagihan-backup-' + U.hariIni() + '.json'); BT.toast('Backup diunduh'); },
    dataPublik: function () {
      var d = wajib();
      BT.konfirmasi('Unduh data publik?', 'Jika file ini diunggah ke GitHub, siapa pun di internet dapat melihat barang, nominal, dan status tagihan' + (d.settings.samarkanNama ? ' (nama disamarkan).' : ' beserta NAMA LENGKAP pelanggan.'), 'Unduh', function () {
        var isi = { aplikasi: 'BREAKDOWN TAGIHAN', dibuat: new Date().toISOString(), data: DB.publik(DB.data()) };
        BT.unduh(new Blob([JSON.stringify(isi)], { type: 'application/json' }), 'data-publik.json');
        BT.tutup();
      });
    }
  });
})(window.BT);
