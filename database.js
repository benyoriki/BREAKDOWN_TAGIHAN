/* Lapisan data BREAKDOWN TAGIHAN.
   Hanya file ini yang menyentuh penyimpanan data. Untuk migrasi ke Firebase,
   ganti objek Adapter (load/save) dan pertahankan fungsi publiknya. */
window.BT = window.BT || {};

(function (BT) {
  'use strict';
  var KEY = 'bt_db_v1';

  var Adapter = {
    load: function () { return localStorage.getItem(KEY); },
    save: function (text) { localStorage.setItem(KEY, text); }
  };

  var JENIS = {
    dp:          { label: 'Uang muka (DP)',           arus: 'masuk',  kas: 'usaha' },
    angsuran:    { label: 'Pembayaran cicilan',       arus: 'masuk',  kas: 'usaha' },
    masuk_lain:  { label: 'Pemasukan lainnya',        arus: 'masuk',  kas: 'usaha' },
    operasional: { label: 'Pengeluaran operasional',  arus: 'keluar', kas: 'usaha' },
    keluar_lain: { label: 'Pengeluaran lainnya',      arus: 'keluar', kas: 'usaha' },
    setoran:     { label: 'Setoran tabungan',         arus: 'masuk',  kas: 'tabungan' },
    penarikan:   { label: 'Penarikan tabungan',       arus: 'keluar', kas: 'tabungan' }
  };
  var METODE = ['Tunai', 'Transfer bank', 'E-Wallet', 'Lainnya'];
  var PERIODE = { harian: 'Harian', mingguan: 'Mingguan', bulanan: 'Bulanan', khusus: 'Periode khusus' };

  function kosong() {
    return {
      versi: 1,
      settings: { namaUsaha: '', wa: '', alamat: '', logo: '', formatTanggal: 'dd/mm/yyyy', samarkanNama: true },
      pelanggan: [], cicilan: [], tabungan: [], transaksi: [], aktivitas: []
    };
  }

  /* ---------- tanggal & uang ---------- */
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hariIni() { return iso(new Date()); }
  function toDate(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function tambahHari(s, n) { var d = toDate(s); d.setDate(d.getDate() + n); return iso(d); }
  function tambahBulan(s, n) {
    var d = toDate(s), t = new Date(d.getFullYear(), d.getMonth() + n, 1);
    var akhir = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    t.setDate(Math.min(d.getDate(), akhir));
    return iso(t);
  }
  function selisihHari(a, b) { return Math.round((toDate(b) - toDate(a)) / 86400000); }
  function validTanggal(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(toDate(s)) === s; }
  function rp(n) {
    n = Math.round(Number(n) || 0);
    return (n < 0 ? '-' : '') + 'Rp' + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  /* ---------- simpan & muat ---------- */
  var cache = null, cacheText = null;
  function db() {
    var text = Adapter.load();
    if (text !== cacheText || !cache) {
      cacheText = text;
      if (!text) cache = kosong();
      else {
        try { cache = Object.assign(kosong(), JSON.parse(text)); }
        catch (e) { throw new Error('Data tersimpan rusak. Pulihkan dari file backup.'); }
      }
    }
    return cache;
  }
  /* Setiap perubahan dikerjakan pada salinan; hanya disimpan bila seluruhnya berhasil. */
  function ubah(aksi, fn) {
    if (!BT.Auth || !BT.Auth.isAdmin()) throw new Error('Akses ditolak. Hanya Admin yang dapat mengubah data.');
    var d = JSON.parse(JSON.stringify(db()));
    var hasil = fn(d);
    d.aktivitas.unshift({ id: uid('AK'), waktu: new Date().toISOString(), oleh: BT.Auth.email(), aksi: aksi });
    d.aktivitas = d.aktivitas.slice(0, 500);
    var text = JSON.stringify(d);
    try { Adapter.save(text); }
    catch (e) { throw new Error('Gagal menyimpan: penyimpanan browser penuh atau diblokir.'); }
    cache = d; cacheText = text;
    return hasil;
  }

  function uid(awalan) {
    var a = new Uint32Array(2);
    crypto.getRandomValues(a);
    return awalan + '-' + Date.now().toString(36) + '-' + a[0].toString(36) + a[1].toString(36);
  }
  function cari(list, id, nama) {
    var x = list.find(function (i) { return i.id === id; });
    if (!x) throw new Error(nama + ' tidak ditemukan.');
    return x;
  }
  function angka(v, nama, bolehNol) {
    var n = Number(v);
    if (!Number.isSafeInteger(n) || n < 0 || (!bolehNol && n === 0)) throw new Error(nama + ' harus berupa angka bulat' + (bolehNol ? '.' : ' lebih dari 0.'));
    return n;
  }
  function teks(v, nama) {
    var t = String(v == null ? '' : v).trim();
    if (!t) throw new Error(nama + ' wajib diisi.');
    return t;
  }
  function tgl(v, nama) {
    if (!validTanggal(v)) throw new Error(nama + ' belum diisi dengan benar.');
    return v;
  }

  /* ---------- perhitungan (selalu diturunkan dari transaksi, tidak disimpan ganda) ---------- */
  function aktif(t) { return !t.batal; }
  function jumlahkan(list) { return list.reduce(function (s, t) { return s + t.nominal; }, 0); }

  function jadwalDasar(c, pokok) {
    var n = c.nominal ? Math.ceil(pokok / c.nominal) : c.jumlah;
    var out = [];
    for (var i = 1; i <= n; i++) {
      var nom = c.nominal ? Math.min(c.nominal, pokok - c.nominal * (i - 1))
                          : Math.floor(pokok * i / n) - Math.floor(pokok * (i - 1) / n);
      var tempo = c.periode === 'bulanan' ? tambahBulan(c.mulai, i - 1)
        : tambahHari(c.mulai, (i - 1) * (c.periode === 'harian' ? 1 : c.periode === 'mingguan' ? 7 : c.intervalHari));
      out.push({ ke: i, tempo: tempo, nominal: nom });
    }
    return out;
  }

  function hitungCicilan(d, c, hari) {
    hari = hari || hariIni();
    var trx = d.transaksi.filter(function (t) { return t.cicilanId === c.id && aktif(t); });
    var dp = jumlahkan(trx.filter(function (t) { return t.jenis === 'dp'; }));
    var bayar = jumlahkan(trx.filter(function (t) { return t.jenis === 'angsuran'; }));
    var pokok = c.harga - dp;
    var sisaAlokasi = bayar;
    var jadwal = jadwalDasar(c, pokok).map(function (j) {
      var terbayar = Math.min(j.nominal, sisaAlokasi);
      sisaAlokasi -= terbayar;
      var status = terbayar >= j.nominal ? 'lunas' : j.tempo < hari ? 'terlambat' : terbayar > 0 ? 'sebagian' : 'menunggu';
      return Object.assign(j, { terbayar: terbayar, kurang: j.nominal - terbayar, status: status });
    });
    var sisa = pokok - bayar;
    var telat = jadwal.filter(function (j) { return j.status === 'terlambat'; });
    var berikut = jadwal.find(function (j) { return j.kurang > 0; }) || null;
    var status = sisa <= 0 ? 'LUNAS' : telat.length ? 'TERLAMBAT' : bayar === 0 ? 'BELUM BAYAR' : 'BERJALAN';
    var lunasKe = jadwal.filter(function (j) { return j.status === 'lunas'; }).length;
    return {
      dp: dp, pokok: pokok, bayar: bayar, sisa: sisa, jadwal: jadwal, status: status,
      kali: jadwal.length, sudah: lunasKe, belum: jadwal.length - lunasKe,
      persen: pokok > 0 ? Math.min(100, Math.round(bayar / pokok * 1000) / 10) : 100,
      berikut: berikut,
      nominalTelat: telat.reduce(function (s, j) { return s + j.kurang; }, 0),
      hariTelat: telat.length ? selisihHari(telat[0].tempo, hari) : 0,
      tempoTelat: telat.length ? telat[0].tempo : null
    };
  }

  function hitungTabungan(d, tb) {
    var trx = d.transaksi.filter(function (t) { return t.tabunganId === tb.id && aktif(t); });
    var setor = jumlahkan(trx.filter(function (t) { return t.jenis === 'setoran'; }));
    var tarik = jumlahkan(trx.filter(function (t) { return t.jenis === 'penarikan'; }));
    var saldo = setor - tarik;
    return {
      setor: setor, tarik: tarik, saldo: saldo,
      sisa: Math.max(0, tb.target - saldo),
      persen: Math.min(100, Math.round(saldo / tb.target * 1000) / 10),
      tercapai: saldo >= tb.target
    };
  }

  /* Pemeriksaan konsistensi sebelum simpan: tidak boleh lebih bayar / saldo minus. */
  function periksa(d) {
    d.cicilan.forEach(function (c) {
      var h = hitungCicilan(d, c);
      var nama = 'Cicilan "' + c.barang + '"';
      if (h.pokok < 0) throw new Error(nama + ': DP melebihi harga barang.');
      if (h.sisa < 0) throw new Error(nama + ': pembayaran melebihi sisa tagihan.');
    });
    d.tabungan.forEach(function (tb) {
      if (hitungTabungan(d, tb).saldo < 0) throw new Error('Saldo tabungan tidak boleh minus. Periksa penarikan.');
    });
  }

  /* ---------- pelanggan ---------- */
  function simpanPelanggan(data, id) {
    var nama = teks(data.nama, 'Nama pelanggan');
    return ubah((id ? 'Mengubah' : 'Menambah') + ' pelanggan ' + nama, function (d) {
      var isi = { nama: nama, wa: String(data.wa || '').trim(), email: String(data.email || '').trim(), catatan: String(data.catatan || '').trim(), diubah: new Date().toISOString() };
      if (id) return Object.assign(cari(d.pelanggan, id, 'Pelanggan'), isi);
      var p = Object.assign({ id: uid('PL'), dibuat: isi.diubah }, isi);
      d.pelanggan.push(p);
      return p;
    });
  }
  function hapusPelanggan(id) {
    var p = cari(db().pelanggan, id, 'Pelanggan');
    return ubah('Menghapus pelanggan ' + p.nama, function (d) {
      var masih = d.cicilan.some(function (c) { return c.pelangganId === id && !c.dihapus && hitungCicilan(d, c).sisa > 0; });
      if (masih) throw new Error('Pelanggan masih punya cicilan belum lunas.');
      var saldo = d.tabungan.some(function (t) { return t.pelangganId === id && !t.dihapus && hitungTabungan(d, t).saldo > 0; });
      if (saldo) throw new Error('Pelanggan masih punya saldo tabungan. Catat penarikan lebih dulu.');
      cari(d.pelanggan, id, 'Pelanggan').dihapus = new Date().toISOString();
    });
  }

  /* ---------- transaksi ---------- */
  function buatTrx(d, data) {
    var j = JENIS[data.jenis];
    if (!j) throw new Error('Kategori transaksi tidak dikenal.');
    var kini = new Date().toISOString();
    var t = {
      id: uid('TR'), jenis: data.jenis, tanggal: tgl(data.tanggal, 'Tanggal'),
      nominal: angka(data.nominal, 'Nominal'),
      metode: METODE.indexOf(data.metode) >= 0 ? data.metode : 'Tunai',
      nama: String(data.nama || '').trim(), ket: String(data.ket || '').trim(), bukti: String(data.bukti || '').trim(),
      pelangganId: data.pelangganId || null, cicilanId: data.cicilanId || null, tabunganId: data.tabunganId || null,
      batal: null, riwayat: [], dibuat: kini, diubah: kini
    };
    if (data.jenis === 'dp' || data.jenis === 'angsuran') {
      var c = cari(d.cicilan, t.cicilanId, 'Cicilan');
      t.pelangganId = c.pelangganId;
    }
    if (j.kas === 'tabungan') t.pelangganId = cari(d.tabungan, t.tabunganId, 'Tabungan').pelangganId;
    if (t.pelangganId) t.nama = cari(d.pelanggan, t.pelangganId, 'Pelanggan').nama;
    d.transaksi.push(t);
    return t;
  }
  function catatTransaksi(data) {
    return ubah('Mencatat ' + (JENIS[data.jenis] || {}).label + ' ' + rp(data.nominal), function (d) {
      var t = buatTrx(d, data);
      periksa(d);
      return t;
    });
  }
  function ubahDalam(d, t, data, alasan) {
    var sebelum = { tanggal: t.tanggal, nominal: t.nominal, metode: t.metode, ket: t.ket, bukti: t.bukti };
    var baru = {
      tanggal: tgl(data.tanggal, 'Tanggal'), nominal: angka(data.nominal, 'Nominal'),
      metode: METODE.indexOf(data.metode) >= 0 ? data.metode : t.metode,
      ket: String(data.ket || '').trim(), bukti: String(data.bukti || '').trim()
    };
    t.riwayat.push({ waktu: new Date().toISOString(), oleh: BT.Auth.email(), alasan: alasan || '', sebelum: sebelum });
    Object.assign(t, baru, { diubah: new Date().toISOString() });
  }
  function ubahTransaksi(id, data) {
    return ubah('Mengubah transaksi ' + id, function (d) {
      var t = cari(d.transaksi, id, 'Transaksi');
      if (t.batal) throw new Error('Transaksi yang dibatalkan tidak dapat diubah.');
      ubahDalam(d, t, data, data.alasan);
      periksa(d);
    });
  }
  function batalkanTransaksi(id, alasan) {
    var a = teks(alasan, 'Alasan pembatalan');
    return ubah('Membatalkan transaksi ' + id + ': ' + a, function (d) {
      var t = cari(d.transaksi, id, 'Transaksi');
      if (t.batal) throw new Error('Transaksi sudah dibatalkan.');
      t.batal = { waktu: new Date().toISOString(), alasan: a, oleh: BT.Auth.email() };
      t.diubah = t.batal.waktu;
      periksa(d);
    });
  }

  /* ---------- cicilan ---------- */
  function simpanCicilan(data, id) {
    var barang = teks(data.barang, 'Nama barang');
    return ubah((id ? 'Mengubah' : 'Menambah') + ' cicilan ' + barang, function (d) {
      var harga = angka(data.harga, 'Harga barang');
      var dp = angka(data.dp || 0, 'Uang muka', true);
      if (dp >= harga) throw new Error('Uang muka harus lebih kecil dari harga barang.');
      var periode = PERIODE[data.periode] ? data.periode : 'bulanan';
      var nominal = data.nominal ? angka(data.nominal, 'Nominal per angsuran') : 0;
      var jumlah = nominal ? Math.ceil((harga - dp) / nominal) : angka(data.jumlah, 'Jumlah angsuran');
      if (jumlah > 1000) throw new Error('Jumlah angsuran maksimal 1000 kali.');
      if (jumlah > harga - dp) throw new Error('Jumlah angsuran terlalu banyak untuk nilai sebesar itu.');
      var isi = {
        pelangganId: cari(d.pelanggan, data.pelangganId, 'Pelanggan').id,
        barang: barang, ket: String(data.ket || '').trim(), catatan: String(data.catatan || '').trim(),
        tglBeli: tgl(data.tglBeli, 'Tanggal pembelian'), harga: harga,
        hargaModal: data.hargaModal ? angka(data.hargaModal, 'Harga modal', true) : 0,
        nominal: nominal, jumlah: jumlah, periode: periode,
        intervalHari: periode === 'khusus' ? angka(data.intervalHari, 'Jarak hari') : 0,
        mulai: tgl(data.mulai, 'Jatuh tempo pertama'), diubah: new Date().toISOString()
      };
      var c;
      if (id) c = Object.assign(cari(d.cicilan, id, 'Cicilan'), isi);
      else { c = Object.assign({ id: uid('CB'), dibuat: isi.diubah }, isi); d.cicilan.push(c); }

      var trxDp = d.transaksi.filter(function (t) { return t.cicilanId === c.id && t.jenis === 'dp' && aktif(t); })[0];
      if (trxDp) {
        if (dp === 0) trxDp.batal = { waktu: isi.diubah, alasan: 'DP diubah menjadi 0', oleh: BT.Auth.email() };
        else if (dp !== trxDp.nominal || isi.tglBeli !== trxDp.tanggal) ubahDalam(d, trxDp, Object.assign({}, trxDp, { nominal: dp, tanggal: isi.tglBeli }), 'Data cicilan diubah');
      } else if (dp > 0) {
        buatTrx(d, { jenis: 'dp', tanggal: isi.tglBeli, nominal: dp, metode: data.metode, cicilanId: c.id, ket: 'Uang muka ' + barang });
      }
      d.transaksi.forEach(function (t) { if (t.cicilanId === c.id) { t.pelangganId = c.pelangganId; t.nama = cari(d.pelanggan, c.pelangganId, 'Pelanggan').nama; } });
      periksa(d);
      return c;
    });
  }
  function hapusCicilan(id) {
    var c = cari(db().cicilan, id, 'Cicilan');
    return ubah('Menghapus cicilan ' + c.barang, function (d) { cari(d.cicilan, id, 'Cicilan').dihapus = new Date().toISOString(); });
  }

  /* ---------- tabungan ---------- */
  function simpanTabungan(data, id) {
    return ubah((id ? 'Mengubah' : 'Menambah') + ' tabungan', function (d) {
      var isi = {
        pelangganId: cari(d.pelanggan, data.pelangganId, 'Penabung').id,
        target: angka(data.target, 'Target tabungan'),
        nominal: angka(data.nominal || 0, 'Nominal setoran', true),
        mulai: tgl(data.mulai, 'Tanggal mulai'),
        selesai: data.selesai ? tgl(data.selesai, 'Target selesai') : '',
        periode: PERIODE[data.periode] ? data.periode : 'bulanan',
        ket: String(data.ket || '').trim(), diubah: new Date().toISOString()
      };
      if (isi.selesai && isi.selesai < isi.mulai) throw new Error('Target selesai tidak boleh sebelum tanggal mulai.');
      if (id) {
        var nm = cari(d.pelanggan, isi.pelangganId, 'Penabung').nama;
        d.transaksi.forEach(function (t) { if (t.tabunganId === id) { t.pelangganId = isi.pelangganId; t.nama = nm; } });
        return Object.assign(cari(d.tabungan, id, 'Tabungan'), isi);
      }
      var tb = Object.assign({ id: uid('TB'), dibuat: isi.diubah }, isi);
      d.tabungan.push(tb);
      return tb;
    });
  }
  function hapusTabungan(id) {
    return ubah('Menghapus tabungan ' + id, function (d) {
      var tb = cari(d.tabungan, id, 'Tabungan');
      if (hitungTabungan(d, tb).saldo > 0) throw new Error('Saldo masih ada. Catat penarikan lebih dulu.');
      tb.dihapus = new Date().toISOString();
    });
  }

  /* ---------- pengaturan, backup, restore ---------- */
  function simpanSettings(data) {
    return ubah('Mengubah pengaturan aplikasi', function (d) { Object.assign(d.settings, data); });
  }
  function backup() {
    if (!BT.Auth.isAdmin()) throw new Error('Akses ditolak.');
    return JSON.stringify({ aplikasi: 'BREAKDOWN TAGIHAN', dibuat: new Date().toISOString(), data: db() }, null, 1);
  }
  function bacaBackup(text) {
    var obj;
    try { obj = JSON.parse(text); } catch (e) { throw new Error('File bukan JSON yang valid.'); }
    var x = obj && obj.data;
    if (!obj || obj.aplikasi !== 'BREAKDOWN TAGIHAN' || !x || x.versi !== 1) throw new Error('Ini bukan file backup BREAKDOWN TAGIHAN.');
    ['pelanggan', 'cicilan', 'tabungan', 'transaksi', 'aktivitas'].forEach(function (k) {
      if (!Array.isArray(x[k])) throw new Error('File backup tidak lengkap (' + k + ').');
    });
    x.transaksi.forEach(function (t) {
      if (!t || !JENIS[t.jenis] || !Number.isSafeInteger(t.nominal) || !validTanggal(t.tanggal) || !Array.isArray(t.riwayat)) throw new Error('File backup berisi transaksi yang rusak.');
    });
    var idAman = function (v) { return v == null || /^[A-Za-z0-9-]{1,60}$/.test(v); };
    var bulat = function (v) { return v == null || (Number.isSafeInteger(v) && v >= 0); };
    var rusak = function () { throw new Error('File backup berisi data yang rusak.'); };
    ['pelanggan', 'cicilan', 'tabungan', 'transaksi'].forEach(function (k) {
      x[k].forEach(function (o) { if (!o || !o.id || !['id', 'pelangganId', 'cicilanId', 'tabunganId'].every(function (f) { return idAman(o[f]); })) rusak(); });
    });
    x.cicilan.forEach(function (c) {
      if (![c.harga, c.nominal, c.jumlah, c.intervalHari, c.hargaModal].every(bulat) || !(c.nominal > 0 ? c.harga / c.nominal <= 1000 : c.jumlah > 0 && c.jumlah <= 1000) || !validTanggal(c.mulai) || !validTanggal(c.tglBeli) || !PERIODE[c.periode]) rusak();
    });
    x.tabungan.forEach(function (t) {
      if (!(t.target > 0 && bulat(t.target)) || !bulat(t.nominal) || !validTanggal(t.mulai) || (t.selesai && !validTanggal(t.selesai)) || !PERIODE[t.periode]) rusak();
    });
    var bersih = Object.assign(kosong(), x);
    bersih.settings = Object.assign(kosong().settings, x.settings);
    if (bersih.settings.logo && !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(bersih.settings.logo)) bersih.settings.logo = '';
    periksa(bersih);
    return bersih;
  }
  function restore(text) {
    var baru = bacaBackup(text);
    return ubah('Memulihkan data dari backup', function (d) {
      Object.keys(baru).forEach(function (k) { d[k] = baru[k]; });
    });
  }

  /* ---------- tampilan publik: buang semua informasi pribadi ---------- */
  function samarkan(nama) {
    return String(nama).split(/\s+/).map(function (k) { return k.slice(0, 2) + '***'; }).join(' ');
  }
  function publik(sumber) {
    var d = sumber || db();
    var s = d.settings;
    var nm = function (n) { return s.samarkanNama && n ? samarkan(n) : n; };
    var hidupC = {}, hidupT = {};
    var out = kosong();
    out.settings = { namaUsaha: s.namaUsaha, formatTanggal: s.formatTanggal, samarkanNama: s.samarkanNama, wa: '', alamat: '', logo: '' };
    out.pelanggan = d.pelanggan.filter(function (p) { return !p.dihapus; }).map(function (p) { return { id: p.id, nama: nm(p.nama) }; });
    out.cicilan = d.cicilan.filter(function (c) { return !c.dihapus; }).map(function (c) {
      hidupC[c.id] = 1;
      return { id: c.id, pelangganId: c.pelangganId, barang: c.barang, tglBeli: c.tglBeli, harga: c.harga, nominal: c.nominal, jumlah: c.jumlah, periode: c.periode, intervalHari: c.intervalHari, mulai: c.mulai };
    });
    out.tabungan = d.tabungan.filter(function (t) { return !t.dihapus; }).map(function (t) {
      hidupT[t.id] = 1;
      return { id: t.id, pelangganId: t.pelangganId, target: t.target, nominal: t.nominal, mulai: t.mulai, selesai: t.selesai, periode: t.periode };
    });
    out.transaksi = d.transaksi.filter(aktif).map(function (t) {
      return { id: t.id, jenis: t.jenis, tanggal: t.tanggal, nominal: t.nominal, metode: t.metode, nama: t.pelangganId ? nm(t.nama) : '', ket: '', bukti: '',
        pelangganId: t.pelangganId, cicilanId: hidupC[t.cicilanId] ? t.cicilanId : null, tabunganId: hidupT[t.tabunganId] ? t.tabunganId : null, batal: null, riwayat: [] };
    });
    return out;
  }

  BT.DB = {
    KEY: KEY, JENIS: JENIS, METODE: METODE, PERIODE: PERIODE,
    data: db, kosong: kosong, publik: publik, bacaBackup: bacaBackup,
    hitungCicilan: hitungCicilan, hitungTabungan: hitungTabungan,
    simpanPelanggan: simpanPelanggan, hapusPelanggan: hapusPelanggan,
    simpanCicilan: simpanCicilan, hapusCicilan: hapusCicilan,
    simpanTabungan: simpanTabungan, hapusTabungan: hapusTabungan,
    catatTransaksi: catatTransaksi, ubahTransaksi: ubahTransaksi, batalkanTransaksi: batalkanTransaksi,
    simpanSettings: simpanSettings, backup: backup, restore: restore
  };
  BT.U = { rp: rp, hariIni: hariIni, tambahHari: tambahHari, tambahBulan: tambahBulan, selisihHari: selisihHari, toDate: toDate, iso: iso };
})(window.BT);
