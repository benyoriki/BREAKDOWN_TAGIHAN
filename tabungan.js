/* Daftar & detail tabungan. Saldo tabungan tidak pernah dicampur dengan uang usaha. */
(function (BT) {
  'use strict';
  var U = BT.U, DB = BT.DB, esc = BT.esc, rp = U.rp;

  BT.views.tabungan = function (id) {
    if (id) return detail(id);
    var R = BT.ringkasan(BT.S), q = (BT.state.qt || '').toLowerCase();
    var list = R.tab.filter(function (x) { return BT.orang(x.t.pelangganId).toLowerCase().indexOf(q) >= 0; })
      .sort(function (a, b) { return b.h.saldo - a.h.saldo; });
    return '<div class="head"><div><h1>Tabungan Cicilan Uang</h1><div class="mut">Total saldo titipan <b class="blue">' + rp(R.tabungan) + '</b></div></div>' +
      (BT.admin() ? BT.btn('+ Tabungan Baru', 'tabunganForm', '', 'pri') : '') + '</div>' +
      '<div class="toolbar"><label class="fil grow">Cari penabung<input id="qt" type="search" data-filter="qt" value="' + esc(BT.state.qt || '') + '"></label></div>' +
      (list.length ? '<div class="tiles">' + list.map(function (x) {
        return '<a class="card tile" href="#/tabungan/' + x.t.id + '"><div class="row between"><b class="nm">' + esc(BT.orang(x.t.pelangganId)) + '</b>' + (x.h.tercapai ? '<span class="badge g">Target tercapai</span>' : '<b>' + Math.floor(x.h.persen) + '%</b>') + '</div>' +
          '<div class="big">' + rp(x.h.saldo) + '</div>' + BT.bar(x.h.persen) + '<small>dari ' + rp(x.t.target) + ' · kurang ' + rp(x.h.sisa) + '</small></a>';
      }).join('') + '</div>' : BT.kosong('Tidak ada tabungan', 'Belum ada tabungan yang cocok.'));
  };

  function detail(id) {
    var S = BT.S, t = S.tabungan.find(function (x) { return x.id === id && !x.dihapus; });
    if (!t) return BT.kosong('Tidak ditemukan', 'Tabungan ini tidak ada atau sudah dihapus.');
    var h = DB.hitungTabungan(S, t), a = BT.admin();
    var trx = S.transaksi.filter(function (x) { return x.tabunganId === id; }).sort(function (x, y) { return y.tanggal.localeCompare(x.tanggal); });
    var daftar = function (judul, jenis) {
      var l = trx.filter(function (x) { return x.jenis === jenis; });
      return '<section class="card"><h2>' + judul + '</h2>' + (l.map(function (x) {
        return '<a class="li' + (x.batal ? ' void' : '') + '" href="#/transaksi/' + x.id + '"><span><b>' + BT.tanggal(x.tanggal) + '</b><small>' + esc(x.metode) + (x.batal ? ' · DIBATALKAN' : '') + '</small></span><b class="' + (jenis === 'setoran' ? 'em' : 'red') + '">' + (jenis === 'setoran' ? '+' : '−') + rp(x.nominal) + '</b></a>';
      }).join('') || '<p class="mut">Belum ada catatan.</p>') + '</section>';
    };
    return '<div class="head"><h1>' + esc(BT.orang(t.pelangganId)) + '</h1>' + (h.tercapai ? '<span class="badge g">Target tercapai</span>' : '<span class="badge y">Belum tercapai</span>') + '</div>' +
      '<div class="card ringrow">' + BT.Charts.cincin(h.persen) + '<div><div class="big">' + rp(h.saldo) + '</div><div class="mut">dari ' + rp(t.target) + '<br>Kurang ' + rp(h.sisa) + '</div></div></div>' +
      (a ? '<div class="row">' + BT.btn('+ Setor', 'setor', id, 'pri') + BT.btn('Tarik', 'tarik', id, 'out') + BT.btn('Edit', 'tabunganForm', id) + BT.btn('Hapus', 'tabunganHapus', id, 'dangerline') + '</div>' : '') +
      '<div class="card mini">' + [['Mulai', BT.tanggal(t.mulai)], ['Target selesai', BT.tanggal(t.selesai)], ['Periode', DB.PERIODE[t.periode]], ['Setoran rencana', t.nominal ? rp(t.nominal) : '-'], ['Total setoran', rp(h.setor)], ['Total penarikan', rp(h.tarik)]]
        .concat(a && t.ket ? [['Keterangan', t.ket]] : []).map(function (x) { return '<div><small>' + x[0] + '</small><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
      '<div class="cols two">' + daftar('Riwayat setoran', 'setoran') + daftar('Riwayat penarikan', 'penarikan') + '</div>';
  }
})(window.BT);
