/* Beranda (dipakai publik dan admin). */
(function (BT) {
  'use strict';
  var U = BT.U, DB = BT.DB, esc = BT.esc;

  /* ringkasan tunggal yang dipakai dashboard, supaya angka selalu konsisten */
  BT.ringkasan = function (S) {
    var bulan = U.hariIni().slice(0, 7);
    var cic = S.cicilan.filter(function (c) { return !c.dihapus; }).map(function (c) { return { c: c, h: DB.hitungCicilan(S, c) }; });
    var tab = S.tabungan.filter(function (t) { return !t.dihapus; }).map(function (t) { return { t: t, h: DB.hitungTabungan(S, t) }; });
    var sum = function (a, f) { return a.reduce(function (s, x) { return s + f(x); }, 0); };
    var trx = S.transaksi.filter(function (t) { return !t.batal; });
    var kas = function (jenis, awal) { return sum(trx.filter(function (t) { return jenis.indexOf(t.jenis) >= 0 && t.tanggal.indexOf(awal) === 0; }), function (t) { return t.nominal; }); };
    var aktif = {};
    cic.forEach(function (x) { if (x.h.sisa > 0) aktif[x.c.pelangganId] = 1; });
    tab.forEach(function (x) { if (x.h.saldo > 0 || !x.h.tercapai) aktif[x.t.pelangganId] = 1; });
    return {
      cic: cic, tab: tab, trx: trx, kas: kas,
      total: sum(cic, function (x) { return x.h.pokok; }),
      diterima: sum(cic, function (x) { return x.h.bayar; }),
      sisa: sum(cic, function (x) { return x.h.sisa; }),
      belumLunas: cic.filter(function (x) { return x.h.sisa > 0; }).length,
      lunas: cic.filter(function (x) { return x.h.sisa <= 0; }).length,
      telat: cic.filter(function (x) { return x.h.status === 'TERLAMBAT'; }),
      pelangganAktif: Object.keys(aktif).length,
      tabungan: sum(tab, function (x) { return x.h.saldo; }),
      masuk: kas(['dp', 'angsuran', 'masuk_lain'], bulan),
      keluar: kas(['operasional', 'keluar_lain'], bulan)
    };
  };

  function kartu(label, nilai, ket, warna) {
    return '<div class="card stat"><div class="mut">' + label + '</div><div class="big ' + (warna || '') + '">' + nilai + '</div>' + (ket ? '<small>' + ket + '</small>' : '') + '</div>';
  }

  BT.views.beranda = function () {
    var S = BT.S, R = BT.ringkasan(S), rp = U.rp, hari = U.hariIni();
    var bln = BT.Charts.bulanTerakhir(6);
    var masuk = bln.map(function (b) { return R.kas(['dp', 'angsuran', 'masuk_lain'], b.kunci); });
    var keluar = bln.map(function (b) { return R.kas(['operasional', 'keluar_lain'], b.kunci); });
    var angsuran = bln.map(function (b) { return R.kas(['angsuran'], b.kunci); });
    var saldo = bln.map(function (b) {
      return R.trx.reduce(function (s, t) {
        if (!t.tabunganId || t.tanggal.slice(0, 7) > b.kunci) return s;
        return s + (t.jenis === 'setoran' ? t.nominal : -t.nominal);
      }, 0);
    });

    var notif = [];
    R.cic.forEach(function (x) {
      var n = BT.orang(x.c.pelangganId), link = '#/cicilan/' + x.c.id;
      if (x.h.status === 'TERLAMBAT') notif.push(['r', n + ' terlambat ' + x.h.hariTelat + ' hari, ' + rp(x.h.nominalTelat), link]);
      else if (x.h.berikut && x.h.berikut.tempo === hari) notif.push(['y', 'Jatuh tempo hari ini: ' + n + ', ' + rp(x.h.berikut.kurang), link]);
      var baru = R.trx.filter(function (t) { return t.cicilanId === x.c.id && U.selisihHari(t.tanggal, hari) <= 7; });
      if (x.h.sisa <= 0 && baru.length) notif.push(['g', 'Cicilan lunas: ' + n + ' (' + x.c.barang + ')', link]);
    });
    R.tab.forEach(function (x) { if (x.h.tercapai) notif.push(['g', 'Target tabungan tercapai: ' + BT.orang(x.t.pelangganId), '#/tabungan/' + x.t.id]); });

    var dekat = R.cic.filter(function (x) { return x.h.berikut && x.h.berikut.tempo >= hari; })
      .sort(function (a, b) { return a.h.berikut.tempo.localeCompare(b.h.berikut.tempo); }).slice(0, 5);
    var terbaru = R.trx.filter(function (t) { return t.jenis === 'dp' || t.jenis === 'angsuran'; })
      .sort(function (a, b) { return b.tanggal.localeCompare(a.tanggal); }).slice(0, 5);

    var baris = function (kiri, sub, kanan, href) {
      return '<a class="li" href="' + href + '"><span><b>' + esc(kiri) + '</b><small>' + esc(sub) + '</small></span><b>' + kanan + '</b></a>';
    };
    var kosongData = !S.pelanggan.length && !S.transaksi.length;

    return '<div class="head">' + (S.settings.logo ? '<img class="logo-prev" src="' + esc(S.settings.logo) + '" alt="Logo usaha">' : '') + '<div class="grow"><h1>Dashboard</h1><div class="mut">' + BT.tanggal(hari) + (S.settings.namaUsaha ? ' · ' + esc(S.settings.namaUsaha) : '') + '</div></div>' +
      (BT.admin() ? BT.btn('+ Catat Pembayaran', 'bayar', '', 'pri') : '') + '</div>' +
      (kosongData ? BT.kosong('Belum ada data', BT.admin() ? 'Mulai dengan menambah pelanggan, lalu buat cicilan atau tabungan.' : 'Data belum dipublikasikan.', BT.admin() ? BT.btn('+ Tambah pelanggan', 'pelangganBaru', '', 'pri') : '') : '') +
      notif.slice(0, 5).map(function (n) { return '<a class="alert ' + n[0] + '" href="' + n[2] + '">' + esc(n[1]) + '</a>'; }).join('') +
      '<div class="cards">' +
      kartu('Total tagihan cicilan', rp(R.total), R.cic.length + ' cicilan, di luar DP') +
      kartu('Angsuran diterima', rp(R.diterima), R.total ? Math.round(R.diterima / R.total * 1000) / 10 + '% dari total' : '', 'em') +
      kartu('Sisa cicilan', rp(R.sisa), R.belumLunas + ' tagihan belum lunas', 'amb') +
      kartu('Saldo tabungan (titipan)', rp(R.tabungan), 'Terpisah dari uang usaha', 'blue') +
      '</div><div class="card mini">' +
      [['Pelanggan aktif', R.pelangganAktif], ['Cicilan lunas', R.lunas], ['Terlambat', R.telat.length], ['Pemasukan bulan ini', rp(R.masuk)], ['Pengeluaran bulan ini', rp(R.keluar)]]
        .map(function (m) { return '<div><small>' + m[0] + '</small><b>' + m[1] + '</b></div>'; }).join('') +
      '</div><div class="cols">' +
      '<section class="card"><h2>Pemasukan &amp; pengeluaran</h2><small><span class="em">● Pemasukan</span> &nbsp; <span class="amb">■ Pengeluaran</span></small>' +
      BT.Charts.garis(bln, [{ nama: 'Pemasukan', nilai: masuk, kelas: 'l-em' }, { nama: 'Pengeluaran', nilai: keluar, kelas: 'l-amb' }]) + '</section>' +
      '<section class="card"><h2>Angsuran per bulan</h2><small>6 bulan terakhir</small>' + BT.Charts.batang(bln, angsuran, 'Angsuran') + '</section>' +
      '<section class="card"><h2>Perkembangan tabungan</h2><small>Saldo akhir tiap bulan</small>' + BT.Charts.garis(bln, [{ nama: 'Saldo tabungan', nilai: saldo, kelas: 'l-blue' }]) + '</section>' +
      '</div><div class="cols two">' +
      '<section class="card"><h2>Jatuh tempo terdekat</h2>' + (dekat.map(function (x) {
        return baris(BT.orang(x.c.pelangganId), x.c.barang + ' · ' + BT.tanggal(x.h.berikut.tempo), rp(x.h.berikut.kurang), '#/cicilan/' + x.c.id);
      }).join('') || '<p class="mut">Tidak ada jadwal mendatang.</p>') + '</section>' +
      '<section class="card"><h2>Pembayaran terbaru</h2>' + (terbaru.map(function (t) {
        return baris(t.nama, DB.JENIS[t.jenis].label + ' · ' + BT.tanggal(t.tanggal), rp(t.nominal), '#/transaksi/' + t.id);
      }).join('') || '<p class="mut">Belum ada pembayaran.</p>') + '</section></div>';
  };
})(window.BT);
