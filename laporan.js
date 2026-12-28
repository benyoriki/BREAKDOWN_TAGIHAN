/* Pusat laporan. BT.laporan() menghasilkan satu struktur yang dipakai layar dan semua ekspor. */
(function (BT) {
  'use strict';
  var U = BT.U, DB = BT.DB, esc = BT.esc, rp = U.rp;

  var JENIS = {
    cicilan: 'Seluruh cicilan barang', pembayaran: 'Pembayaran per pelanggan', sisa: 'Sisa tagihan', lunas: 'Cicilan lunas', telat: 'Cicilan terlambat',
    tabungan: 'Tabungan uang', mutasi: 'Setoran dan penarikan', pemasukan: 'Pemasukan', pengeluaran: 'Pengeluaran', bersih: 'Pendapatan bersih (arus kas usaha)'
  };
  var KAT = {
    pembayaran: ['dp', 'angsuran'], mutasi: ['setoran', 'penarikan'], pemasukan: ['dp', 'angsuran', 'masuk_lain'],
    pengeluaran: ['operasional', 'keluar_lain'], bersih: ['dp', 'angsuran', 'masuk_lain', 'operasional', 'keluar_lain']
  };

  function kunciRekap(tgl, mode) {
    if (mode === 'harian') return tgl;
    if (mode === 'mingguan') return U.tambahHari(tgl, -((U.toDate(tgl).getDay() + 6) % 7));
    if (mode === 'bulanan') return tgl.slice(0, 7);
    return tgl.slice(0, 4);
  }

  BT.laporan = function (S, f) {
    var jenis = JENIS[f.jenis] ? f.jenis : 'cicilan';
    var dari = f.dari || '', sampai = f.sampai || '';
    var dalam = function (t) { return (!dari || t >= dari) && (!sampai || t <= sampai); };
    var R = BT.ringkasan(S);
    var nama = function (id) { var p = S.pelanggan.find(function (x) { return x.id === id; }); return p ? p.nama : ''; };
    var statusCic = {};
    R.cic.forEach(function (x) { statusCic[x.c.id] = x.h.status; });
    var periode = dari || sampai ? (dari ? BT.tanggal(dari) : 'awal') + ' s.d. ' + (sampai ? BT.tanggal(sampai) : 'sekarang') : 'Semua tanggal';
    var out = { jenis: jenis, judul: 'Laporan ' + JENIS[jenis], periode: periode, pelanggan: f.pelanggan ? nama(f.pelanggan) : 'Semua pelanggan', kolom: [], baris: [], ringkasan: [], catatan: '' };
    var k = function (l, t) { return { l: l, t: t || 'text' }; };
    var total = function (i) { return out.baris.reduce(function (s, b) { return s + (b[i] || 0); }, 0); };

    if (['cicilan', 'sisa', 'lunas', 'telat'].indexOf(jenis) >= 0) {
      var list = R.cic.filter(function (x) {
        return dalam(x.c.tglBeli) && (!f.pelanggan || x.c.pelangganId === f.pelanggan) && (!f.status || x.h.status === f.status) &&
          (jenis !== 'sisa' || x.h.sisa > 0) && (jenis !== 'lunas' || x.h.sisa <= 0) && (jenis !== 'telat' || x.h.status === 'TERLAMBAT');
      });
      out.kolom = [k('Tgl beli', 'date'), k('Pelanggan'), k('Barang'), k('Status'), k('Total cicilan', 'rp'), k('Dibayar', 'rp'), k('Sisa', 'rp')];
      out.baris = list.map(function (x) { return [x.c.tglBeli, nama(x.c.pelangganId), x.c.barang, x.h.status, x.h.pokok, x.h.bayar, x.h.sisa]; });
      out.ringkasan = [['Jumlah cicilan', String(list.length)], ['Total cicilan', rp(total(4))], ['Sudah dibayar', rp(total(5))], ['Sisa tagihan', rp(total(6))]];
      if (jenis === 'telat') out.ringkasan.push(['Nominal terlambat', rp(list.reduce(function (s, x) { return s + x.h.nominalTelat; }, 0))]);
      out.catatan = 'Filter tanggal memakai tanggal pembelian. Posisi per ' + BT.tanggal(U.hariIni()) + '.';
    } else if (jenis === 'tabungan') {
      var tabs = R.tab.filter(function (x) { return dalam(x.t.mulai) && (!f.pelanggan || x.t.pelangganId === f.pelanggan); });
      out.kolom = [k('Mulai', 'date'), k('Penabung'), k('Target', 'rp'), k('Setoran', 'rp'), k('Penarikan', 'rp'), k('Saldo', 'rp'), k('Status')];
      out.baris = tabs.map(function (x) { return [x.t.mulai, nama(x.t.pelangganId), x.t.target, x.h.setor, x.h.tarik, x.h.saldo, x.h.tercapai ? 'Tercapai' : Math.floor(x.h.persen) + '%']; });
      out.ringkasan = [['Jumlah tabungan', String(tabs.length)], ['Total setoran', rp(total(3))], ['Total penarikan', rp(total(4))], ['Total saldo titipan', rp(total(5))]];
      out.catatan = 'Filter tanggal memakai tanggal mulai tabungan.';
    } else {
      var trx = R.trx.filter(function (t) {
        return KAT[jenis].indexOf(t.jenis) >= 0 && dalam(t.tanggal) && (!f.pelanggan || t.pelangganId === f.pelanggan) &&
          (!f.kategori || t.jenis === f.kategori) && (!f.status || statusCic[t.cicilanId] === f.status);
      }).sort(function (a, b) { return a.tanggal.localeCompare(b.tanggal); });
      var tanda = function (t) { return (jenis === 'bersih' || jenis === 'mutasi') && DB.JENIS[t.jenis].arus === 'keluar' ? -t.nominal : t.nominal; };
      var arus = function (a) { return trx.reduce(function (s, t) { return DB.JENIS[t.jenis].arus === a ? s + t.nominal : s; }, 0); };
      if (f.rekap) {
        var grup = {};
        trx.forEach(function (t) {
          var g = kunciRekap(t.tanggal, f.rekap);
          if (!grup[g]) grup[g] = [0, 0, 0];
          grup[g][0] += 1;
          grup[g][DB.JENIS[t.jenis].arus === 'masuk' ? 1 : 2] += t.nominal;
        });
        out.judul += ' — rekap ' + f.rekap;
        out.kolom = [k(f.rekap === 'mingguan' ? 'Minggu mulai' : 'Periode', f.rekap === 'harian' || f.rekap === 'mingguan' ? 'date' : 'text'), k('Jumlah transaksi', 'num'), k('Masuk', 'rp'), k('Keluar', 'rp'), k('Selisih', 'rp')];
        out.baris = Object.keys(grup).sort().map(function (g) { return [g, grup[g][0], grup[g][1], grup[g][2], grup[g][1] - grup[g][2]]; });
      } else {
        out.kolom = [k('Tanggal', 'date'), k('Nama'), k('Kategori'), k('Metode'), k('Nominal', 'rp')];
        out.baris = trx.map(function (t) { return [t.tanggal, t.nama || '-', DB.JENIS[t.jenis].label, t.metode, tanda(t)]; });
      }
      out.ringkasan = [['Jumlah transaksi', String(trx.length)]];
      if (jenis === 'bersih') out.ringkasan.push(['Pemasukan', rp(arus('masuk'))], ['Pengeluaran', rp(arus('keluar'))], ['Pendapatan bersih', rp(arus('masuk') - arus('keluar'))]);
      else if (jenis === 'mutasi') out.ringkasan.push(['Setoran', rp(arus('masuk'))], ['Penarikan', rp(arus('keluar'))], ['Selisih', rp(arus('masuk') - arus('keluar'))]);
      else out.ringkasan.push(['Total', rp(arus(jenis === 'pengeluaran' ? 'keluar' : 'masuk'))]);
      if (jenis === 'bersih') out.catatan = 'Arus kas usaha, bukan laba barang. Tabungan titipan tidak dihitung.';
    }
    return out;
  };

  /* "Seluruh data": beberapa lembar untuk Excel */
  BT.lembarSemua = function (S) {
    return ['cicilan', 'tabungan', 'bersih', 'mutasi'].map(function (j) {
      var l = BT.laporan(S, { jenis: j });
      l.nama = { cicilan: 'Cicilan', tabungan: 'Tabungan', bersih: 'Kas Usaha', mutasi: 'Mutasi Tabungan' }[j];
      return l;
    });
  };

  function filter() {
    var s = BT.state;
    return { jenis: s.lj || 'cicilan', dari: s.ld, sampai: s.ls, pelanggan: s.lp, status: s.lt, kategori: s.lk, rekap: s.lr };
  }
  BT.laporanAktif = function () {
    var f = filter();
    if (f.dari && f.sampai && f.dari > f.sampai) throw new Error('Tanggal awal melebihi tanggal akhir.');
    if (!KAT[f.jenis]) f.rekap = f.kategori = '';
    else if (f.kategori && KAT[f.jenis].indexOf(f.kategori) < 0) f.kategori = '';
    if (f.jenis === 'tabungan') f.status = '';
    return BT.laporan(BT.S, f);
  };

  function sel(l, t) { return t === 'rp' ? rp(l) : t === 'date' ? BT.tanggal(l) : String(l); }
  BT.selTeks = sel;

  BT.views.laporan = function () {
    var f = filter(), pakaiTrx = !!KAT[f.jenis], L;
    try { L = BT.laporanAktif(); } catch (e) { L = null; }
    var tgl = function (n, label) { return '<label class="fil">' + label + '<input id="' + n + '" type="date" data-filter="' + n + '" value="' + esc(BT.state[n] || '') + '"></label>'; };
    var P = BT.pilih;
    var h = '<div class="head"><h1>Rekap &amp; Laporan</h1></div><div class="toolbar">' +
      P('lj', 'Jenis laporan', f.jenis, Object.keys(JENIS).map(function (k) { return [k, JENIS[k]]; })) + tgl('ld', 'Dari') + tgl('ls', 'Sampai') +
      P('lp', 'Pelanggan', f.pelanggan || '', [['', 'Semua pelanggan']].concat(BT.S.pelanggan.filter(function (p) { return !p.dihapus; }).map(function (p) { return [p.id, esc(p.nama)]; }))) +
      (f.jenis === 'tabungan' ? '' : P('lt', 'Status cicilan', f.status || '', [['', 'Semua status'], ['BERJALAN', 'Berjalan'], ['BELUM BAYAR', 'Belum bayar'], ['TERLAMBAT', 'Terlambat'], ['LUNAS', 'Lunas']])) +
      (pakaiTrx ? P('lk', 'Kategori', f.kategori || '', [['', 'Semua kategori']].concat(KAT[f.jenis].map(function (k) { return [k, DB.JENIS[k].label]; }))) +
        P('lr', 'Rekap', f.rekap || '', [['', 'Rincian'], ['harian', 'Harian'], ['mingguan', 'Mingguan'], ['bulanan', 'Bulanan'], ['tahunan', 'Tahunan']]) : '') + '</div>';
    if (!L) return h + '<div class="alert r">Tanggal awal melebihi tanggal akhir.</div>';
    h += '<div class="cards">' + L.ringkasan.map(function (r) { return '<div class="card stat"><div class="mut">' + r[0] + '</div><div class="big">' + r[1] + '</div></div>'; }).join('') + '</div>' +
      (L.catatan ? '<p class="mut">' + L.catatan + '</p>' : '') +
      '<div class="row">' + BT.btn('Export Excel', 'xlsx', '', 'pri') + BT.btn('Export PDF', 'pdf', '', 'navy') + BT.btn('Export JPG', 'jpg') + BT.btn('Excel seluruh data', 'xlsxSemua', '', 'out') + '</div>';
    if (!L.baris.length) return h + BT.kosong('Tidak ada data', 'Tidak ada baris untuk filter ini.');
    return h + '<section class="card"><table class="rtable"><thead><tr>' + L.kolom.map(function (k) { return '<th class="' + k.t + '">' + k.l + '</th>'; }).join('') + '</tr></thead><tbody>' +
      L.baris.map(function (b) { return '<tr>' + b.map(function (v, i) { return '<td data-l="' + L.kolom[i].l + '" class="' + L.kolom[i].t + '">' + esc(sel(v, L.kolom[i].t)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></section>';
  };
})(window.BT);
