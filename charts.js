/* Grafik SVG ringan tanpa library. */
(function (BT) {
  'use strict';
  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function bulanTerakhir(n) {
    var h = new Date(), out = [];
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date(h.getFullYear(), h.getMonth() - i, 1);
      out.push({ kunci: BT.U.iso(d).slice(0, 7), label: BULAN[d.getMonth()] });
    }
    return out;
  }
  function ringkas(n) {
    if (n >= 1e9) return +(n / 1e9).toFixed(1) + ' M';
    if (n >= 1e6) return +(n / 1e6).toFixed(1) + ' jt';
    if (n >= 1e3) return Math.round(n / 1e3) + ' rb';
    return String(n);
  }
  function bingkai(label, maks, isi, aria) {
    var x = label.map(function (l, i) { return '<text x="' + (48 + i * 50) + '" y="142" text-anchor="middle">' + l.label + '</text>'; }).join('');
    var y = [0, 0.5, 1].map(function (f) {
      var yy = 122 - f * 108;
      return '<path class="grid" d="M34 ' + yy + 'H320"/><text x="30" y="' + (yy + 3) + '" text-anchor="end">' + ringkas(maks * f) + '</text>';
    }).join('');
    return '<svg class="chart" viewBox="0 0 320 148" role="img" aria-label="' + aria + '">' + y + isi + x + '</svg>';
  }
  function titik(nilai, maks) {
    return nilai.map(function (v, i) { return (48 + i * 50) + ',' + (122 - v / maks * 108).toFixed(1); }).join(' ');
  }
  function aria(judul, label, nilai) {
    return judul + ': ' + label.map(function (l, i) { return l.label + ' ' + BT.U.rp(nilai[i]); }).join(', ');
  }
  function puncak(a) { return Math.max.apply(null, a.concat([1])); }

  BT.Charts = {
    bulanTerakhir: bulanTerakhir,
    garis: function (label, seri) {
      var maks = puncak([].concat.apply([], seri.map(function (s) { return s.nilai; })));
      var isi = seri.map(function (s) {
        var p = titik(s.nilai, maks);
        return '<polyline class="' + s.kelas + '" points="' + p + '"/>' + p.split(' ').map(function (q) {
          var c = q.split(',');
          return '<circle class="' + s.kelas + '" cx="' + c[0] + '" cy="' + c[1] + '" r="3"/>';
        }).join('');
      }).join('');
      return bingkai(label, maks, isi, seri.map(function (s) { return aria(s.nama, label, s.nilai); }).join('. '));
    },
    batang: function (label, nilai, judul) {
      var maks = puncak(nilai);
      var isi = nilai.map(function (v, i) {
        var t = v / maks * 108;
        return '<rect class="bar" x="' + (34 + i * 50) + '" y="' + (122 - t) + '" width="28" height="' + t + '" rx="4"/>';
      }).join('');
      return bingkai(label, maks, isi, aria(judul, label, nilai));
    },
    cincin: function (persen) {
      var k = 263.9;
      return '<svg class="ring" viewBox="0 0 100 100" role="img" aria-label="' + persen + ' persen tercapai"><circle class="trk" cx="50" cy="50" r="42"/>' +
        '<circle class="val" cx="50" cy="50" r="42" stroke-dasharray="' + (k * persen / 100) + ' ' + k + '" transform="rotate(-90 50 50)"/>' +
        '<text x="50" y="57" text-anchor="middle">' + Math.floor(persen) + '%</text></svg>';
    }
  };
})(window.BT);
