/* Daftar & detail transaksi. */
(function (BT) {
  'use strict';
  var U = BT.U, DB = BT.DB, esc = BT.esc, rp = U.rp;

  function rentang(mode) {
    var h = U.hariIni(), d = U.toDate(h);
    if (mode === 'hari') return [h, h];
    if (mode === 'kemarin') { var k = U.tambahHari(h, -1); return [k, k]; }
    if (mode === 'minggu') { var s = U.tambahHari(h, -((d.getDay() + 6) % 7)); return [s, U.tambahHari(s, 6)]; }
    if (mode === 'bulan') return [h.slice(0, 7) + '-01', h.slice(0, 7) + '-31'];
    if (mode === 'tahun') return [h.slice(0, 4) + '-01-01', h.slice(0, 4) + '-12-31'];
    if (mode === 'khusus') return [BT.state.tdari || '0000-01-01', BT.state.tsampai || '9999-12-31'];
    return ['0000-01-01', '9999-12-31'];
  }

  BT.views.transaksi = function (id) {
    if (id) return detail(id);
    var mode = BT.state.tm || 'bulan', r = rentang(mode), kat = BT.state.tk || '', urut = BT.state.tu || 'baru';
    var list = BT.S.transaksi.filter(function (t) { return t.tanggal >= r[0] && t.tanggal <= r[1] && (!kat || t.jenis === kat); });
    list.sort({
      baru: function (a, b) { return b.tanggal.localeCompare(a.tanggal) || String(b.dibuat).localeCompare(String(a.dibuat)); },
      lama: function (a, b) { return a.tanggal.localeCompare(b.tanggal); },
      besar: function (a, b) { return b.nominal - a.nominal; },
      kecil: function (a, b) { return a.nominal - b.nominal; }
    }[urut]);
    var sum = function (kas, arus) { return list.reduce(function (s, t) { var j = DB.JENIS[t.jenis]; return !t.batal && j.kas === kas && j.arus === arus ? s + t.nominal : s; }, 0); };
    var chips = [['bulan', 'Bulan ini'], ['hari', 'Hari ini'], ['kemarin', 'Kemarin'], ['minggu', 'Minggu ini'], ['tahun', 'Tahun ini'], ['semua', 'Semua'], ['khusus', 'Pilih tanggal']].map(function (c) {
      return '<button type="button" class="chip" aria-pressed="' + (mode === c[0]) + '" data-act="set" data-id="tm:' + c[0] + '">' + c[1] + '</button>';
    }).join('');

    return '<div class="head"><h1>Transaksi</h1>' + (BT.admin() ? BT.btn('+ Transaksi', 'transaksiBaru', '', 'pri') : '') + '</div><div class="chips">' + chips + '</div>' +
      '<div class="toolbar">' + (mode === 'khusus' ? '<label class="fil">Dari<input id="tdari" type="date" data-filter="tdari" value="' + esc(BT.state.tdari || '') + '"></label><label class="fil">Sampai<input id="tsampai" type="date" data-filter="tsampai" value="' + esc(BT.state.tsampai || '') + '"></label>' : '') +
      BT.pilih('tk', 'Kategori', kat, [['', 'Semua kategori']].concat(Object.keys(DB.JENIS).map(function (k) { return [k, DB.JENIS[k].label]; }))) +
      BT.pilih('tu', 'Urutkan', urut, [['baru', 'Tanggal terbaru'], ['lama', 'Tanggal terlama'], ['besar', 'Nominal terbesar'], ['kecil', 'Nominal terkecil']]) + '</div>' +
      '<div class="card mini"><div><small>Uang usaha masuk</small><b class="em">' + rp(sum('usaha', 'masuk')) + '</b></div><div><small>Uang usaha keluar</small><b class="red">' + rp(sum('usaha', 'keluar')) + '</b></div>' +
      '<div><small>Tabungan disetor</small><b class="blue">' + rp(sum('tabungan', 'masuk')) + '</b></div><div><small>Tabungan ditarik</small><b>' + rp(sum('tabungan', 'keluar')) + '</b></div></div>' +
      (list.length ? '<section class="card">' + list.map(function (t) {
        var j = DB.JENIS[t.jenis];
        return '<a class="li' + (t.batal ? ' void' : '') + '" href="#/transaksi/' + t.id + '"><span><b>' + esc(t.nama || j.label) + '</b><small>' + BT.tanggal(t.tanggal) + ' · ' + j.label + ' · ' + esc(t.metode) + (t.batal ? ' · DIBATALKAN' : '') + '</small></span>' +
          '<b class="' + (j.kas === 'tabungan' && j.arus === 'masuk' ? 'blue' : j.arus === 'masuk' ? 'em' : 'red') + '">' + (j.arus === 'masuk' ? '+' : '−') + rp(t.nominal) + '</b></a>';
      }).join('') + '</section>' : BT.kosong('Tidak ada transaksi', 'Tidak ada transaksi pada periode ini.'));
  };

  function detail(id) {
    var t = BT.S.transaksi.find(function (x) { return x.id === id; });
    if (!t) return BT.kosong('Tidak ditemukan', 'Transaksi tidak tersedia.');
    var a = BT.admin();
    var baris = [['Tanggal', BT.tanggal(t.tanggal)], ['Kategori', DB.JENIS[t.jenis].label], ['Nama', t.nama || '-'], ['Metode', t.metode]];
    if (a) baris.push(['Keterangan', t.ket || '-'], ['Bukti / catatan', t.bukti || '-'], ['ID transaksi', t.id], ['Dibuat', new Date(t.dibuat).toLocaleString('id-ID')], ['Diubah', new Date(t.diubah).toLocaleString('id-ID')]);
    return '<div class="head"><h1>Detail Transaksi</h1>' + (t.batal ? '<span class="badge r">DIBATALKAN</span>' : '') + '</div>' +
      '<div class="hero"><small>Nominal</small><div class="huge">' + rp(t.nominal) + '</div></div>' +
      '<div class="card mini">' + baris.map(function (x) { return '<div><small>' + x[0] + '</small><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
      (a && !t.batal ? '<div class="row">' + BT.btn('Edit transaksi', 'transaksiEdit', id, 'pri') + BT.btn('Batalkan transaksi', 'transaksiBatal', id, 'dangerline') + '</div>' : '') +
      (a && t.batal ? '<div class="alert r">Alasan batal: ' + esc(t.batal.alasan) + '</div>' : '') +
      (a && t.riwayat.length ? '<section class="card"><h2>Riwayat perubahan</h2>' + t.riwayat.map(function (r) {
        return '<div class="li"><span><b>' + new Date(r.waktu).toLocaleString('id-ID') + '</b><small>Sebelumnya: ' + BT.tanggal(r.sebelum.tanggal) + ' · ' + rp(r.sebelum.nominal) + ' · ' + esc(r.sebelum.metode) + (r.alasan ? ' · ' + esc(r.alasan) : '') + '</small></span></div>';
      }).join('') + '</section>' : '');
  }
})(window.BT);
