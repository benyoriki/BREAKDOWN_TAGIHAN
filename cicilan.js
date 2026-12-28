/* Daftar & detail cicilan barang. */
(function (BT) {
  'use strict';
  var U = BT.U, DB = BT.DB, esc = BT.esc, rp = U.rp;

  function pilih(n, label, nilai, opsi) {
    return '<label class="fil">' + label + '<select id="' + n + '" data-filter="' + n + '">' + opsi.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === nilai ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('') + '</select></label>';
  }
  BT.pilih = pilih;

  BT.views.cicilan = function (id) {
    if (id) return detail(id);
    var S = BT.S, q = (BT.state.qc || '').toLowerCase(), fs = BT.state.fs || 'SEMUA', urut = BT.state.urut || 'tempo';
    var semua = BT.ringkasan(S).cic;
    var list = semua.filter(function (x) {
      var p = S.pelanggan.find(function (o) { return o.id === x.c.pelangganId; }) || {};
      var teks = (BT.orang(x.c.pelangganId) + ' ' + x.c.barang + ' ' + (p.wa || '')).toLowerCase();
      return teks.indexOf(q) >= 0 && (fs === 'SEMUA' || x.h.status === fs);
    });
    var akhir = '9999-12-31';
    var tempo = function (x) { return x.h.berikut ? x.h.berikut.tempo : akhir; };
    list.sort({
      tempo: function (a, b) { return tempo(a).localeCompare(tempo(b)); },
      sisa: function (a, b) { return b.h.sisa - a.h.sisa; },
      sisaKecil: function (a, b) { return a.h.sisa - b.h.sisa; },
      baru: function (a, b) { return b.c.tglBeli.localeCompare(a.c.tglBeli); },
      lama: function (a, b) { return a.c.tglBeli.localeCompare(b.c.tglBeli); }
    }[urut]);

    var chip = ['SEMUA', 'BERJALAN', 'BELUM BAYAR', 'TERLAMBAT', 'LUNAS'].map(function (s) {
      var n = s === 'SEMUA' ? semua.length : semua.filter(function (x) { return x.h.status === s; }).length;
      return '<button type="button" class="chip" aria-pressed="' + (fs === s) + '" data-act="set" data-id="fs:' + s + '">' + s.charAt(0) + s.slice(1).toLowerCase() + ' ' + n + '</button>';
    }).join('');

    return '<div class="head"><h1>Cicilan Barang</h1>' + (BT.admin() ? BT.btn('+ Cicilan Baru', 'cicilanForm', '', 'pri') : '') + '</div>' +
      '<div class="toolbar"><label class="fil grow">Cari pelanggan<input id="qc" type="search" data-filter="qc" value="' + esc(BT.state.qc || '') + '" placeholder="Nama atau barang"></label>' +
      pilih('urut', 'Urutkan', urut, [['tempo', 'Jatuh tempo terdekat'], ['sisa', 'Sisa terbesar'], ['sisaKecil', 'Sisa terkecil'], ['baru', 'Pembelian terbaru'], ['lama', 'Pembelian terlama']]) +
      '</div><div class="chips">' + chip + '</div>' +
      (list.length ? '<div class="tiles">' + list.map(function (x) {
        return '<a class="card tile" href="#/cicilan/' + x.c.id + '"><div class="row between"><div><b class="nm">' + esc(BT.orang(x.c.pelangganId)) + '</b><div class="mut">' + esc(x.c.barang) + '</div></div>' + BT.badge(x.h.status) + '</div>' +
          '<div><small>Sisa tagihan</small><div class="big">' + rp(x.h.sisa) + '</div></div>' + BT.bar(x.h.persen) +
          '<div class="row between"><small>' + x.h.sudah + ' dari ' + x.h.kali + ' dibayar</small><small>' + (x.h.berikut ? 'Tempo ' + BT.tanggal(x.h.berikut.tempo) : 'Selesai') + '</small></div></a>';
      }).join('') + '</div>' : BT.kosong('Tidak ada cicilan', semua.length ? 'Ubah pencarian atau filter.' : 'Belum ada cicilan yang tercatat.'));
  };

  function detail(id) {
    var S = BT.S;
    var c = S.cicilan.find(function (x) { return x.id === id && !x.dihapus; });
    if (!c) return BT.kosong('Tidak ditemukan', 'Cicilan ini tidak ada atau sudah dihapus.');
    var h = DB.hitungCicilan(S, c), a = BT.admin();
    var trx = S.transaksi.filter(function (t) { return t.cicilanId === id; }).sort(function (x, y) { return y.tanggal.localeCompare(x.tanggal); });
    var p = S.pelanggan.find(function (o) { return o.id === c.pelangganId; }) || {};
    var info = [['Harga barang', rp(c.harga)], ['Uang muka', rp(h.dp)], ['Total cicilan', rp(h.pokok)], ['Sudah dibayar', rp(h.bayar)],
      ['Angsuran masuk', h.sudah + ' kali'], ['Belum dibayar', h.belum + ' kali'], ['Periode', DB.PERIODE[c.periode] + (c.periode === 'khusus' ? ' (' + c.intervalHari + ' hari)' : '')], ['Tanggal beli', BT.tanggal(c.tglBeli)]];
    var pribadi = a ? [['WhatsApp', p.wa], ['Email', p.email], ['Keterangan', c.ket], ['Catatan', c.catatan], ['Harga modal', c.hargaModal ? rp(c.hargaModal) : ''], ['Margin', c.hargaModal ? rp(c.harga - c.hargaModal) : '']].filter(function (x) { return x[1]; }) : [];

    return '<div class="head"><div><h1>' + esc(BT.orang(c.pelangganId)) + '</h1><div class="mut">' + esc(c.barang) + '</div></div>' + BT.badge(h.status) + '</div>' +
      '<div class="hero"><small>Sisa tagihan</small><div class="huge">' + rp(h.sisa) + '</div>' + BT.bar(h.persen) + '<small>' + rp(h.bayar) + ' dari ' + rp(h.pokok) + ' dibayar (' + h.persen + '%)</small></div>' +
      (a ? '<div class="row">' + (h.sisa > 0 ? BT.btn('Catat Pembayaran', 'bayar', id, 'pri') + BT.btn('Ingatkan lewat WhatsApp', 'ingatkan', id, 'out') : '') + BT.btn('Edit', 'cicilanForm', id) + BT.btn('Hapus', 'cicilanHapus', id, 'dangerline') + '</div>' : '') +
      '<div class="card mini">' + info.concat(pribadi).map(function (x) { return '<div><small>' + x[0] + '</small><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
      '<div class="cols two"><section class="card"><h2>Jadwal pembayaran</h2>' + h.jadwal.map(function (j) {
        return '<div class="li"><span><b>' + BT.tanggal(j.tempo) + '</b><small>Angsuran ' + j.ke + (j.terbayar && j.kurang ? ' · dibayar ' + rp(j.terbayar) : '') + '</small></span><span class="right"><b>' + rp(j.nominal) + '</b>' + BT.badge(j.status) + '</span></div>';
      }).join('') + '</section><section class="card"><h2>Riwayat pembayaran</h2>' + (trx.map(function (t) {
        return '<a class="li' + (t.batal ? ' void' : '') + '" href="#/transaksi/' + t.id + '"><span><b>' + BT.tanggal(t.tanggal) + '</b><small>' + DB.JENIS[t.jenis].label + ' · ' + esc(t.metode) + (t.batal ? ' · DIBATALKAN' : t.riwayat.length ? ' · pernah diubah' : '') + '</small></span><b>' + rp(t.nominal) + '</b></a>';
      }).join('') || '<p class="mut">Belum ada pembayaran.</p>') + '</section></div>';
  }
})(window.BT);
