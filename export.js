/* Ekspor XLSX, PDF, dan JPG tanpa library luar, sehingga tetap jalan saat offline. */
(function (BT) {
  'use strict';
  var U = BT.U;
  var enc = new TextEncoder();

  function unduh(blob, nama) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  BT.unduh = unduh;
  function namaFile(L, ext) { return 'breakdown-tagihan-' + L.jenis + '-' + U.hariIni() + '.' + ext; }
  function totalKolom(L, i) { return L.baris.reduce(function (s, b) { return s + (b[i] || 0); }, 0); }
  function dibuat() { return BT.tanggal(U.hariIni()) + ' ' + new Date().toTimeString().slice(0, 5); }

  function profilUsaha() {
    var s = (BT.S && BT.S.settings) || {};
    return [s.namaUsaha, s.alamat, s.wa].filter(Boolean).join(' · ');
  }

  /* ================= XLSX ================= */
  var CRC = (function () {
    var t = [];
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function le(n, v) { var a = []; for (var i = 0; i < n; i++) a.push((v >>> (8 * i)) & 255); return a; }
  function zip(files) {
    var parts = [], pusat = [], off = 0;
    files.forEach(function (f) {
      var nama = enc.encode(f[0]), isi = enc.encode(f[1]), crc = crc32(isi);
      var umum = [].concat(le(2, 20), le(2, 0x0800), le(2, 0), le(2, 0), le(2, 0x21), le(4, crc), le(4, isi.length), le(4, isi.length), le(2, nama.length), le(2, 0));
      var lokal = new Uint8Array([].concat(le(4, 0x04034b50), umum));
      parts.push(lokal, nama, isi);
      pusat.push(new Uint8Array([].concat(le(4, 0x02014b50), le(2, 20), umum, le(2, 0), le(2, 0), le(2, 0), le(4, 0), le(4, off))), nama);
      off += lokal.length + nama.length + isi.length;
    });
    var besar = pusat.reduce(function (s, p) { return s + p.length; }, 0);
    var akhir = new Uint8Array([].concat(le(4, 0x06054b50), le(2, 0), le(2, 0), le(2, files.length), le(2, files.length), le(4, besar), le(4, off), le(2, 0)));
    return new Blob(parts.concat(pusat, [akhir]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function xml(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function kol(i) { return String.fromCharCode(65 + i); }
  /* sel teks selalu inlineStr, sehingga teks berawalan "=" tidak pernah dijalankan sebagai rumus */
  function selT(ref, v, s) { return '<c r="' + ref + '" t="inlineStr" s="' + (s || 0) + '"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>'; }
  function lembar(L) {
    var rows = [], r = 1;
    var tambah = function (isi) { rows.push('<row r="' + r + '">' + isi + '</row>'); r++; };
    tambah(selT('A1', 'BREAKDOWN TAGIHAN', 4));
    tambah(selT('A2', L.judul, 1));
    tambah(selT('A3', 'Periode: ' + L.periode + ' | ' + L.pelanggan + ' | Dibuat: ' + dibuat()));
    r++;
    var kepala = r;
    tambah(L.kolom.map(function (k, i) { return selT(kol(i) + r, k.l, 5); }).join(''));
    var awal = r;
    L.baris.forEach(function (b) {
      tambah(b.map(function (v, i) {
        var t = L.kolom[i].t, ref = kol(i) + r;
        if (t === 'rp') return '<c r="' + ref + '" s="2"><v>' + v + '</v></c>';
        if (t === 'num') return '<c r="' + ref + '"><v>' + v + '</v></c>';
        if (t === 'date') { var p = v.split('-'); return '<c r="' + ref + '" s="3"><v>' + (Date.UTC(p[0], p[1] - 1, p[2]) / 86400000 + 25569) + '</v></c>'; }
        return selT(ref, v);
      }).join(''));
    });
    var akhir = r - 1;
    if (L.baris.length) {
      tambah(L.kolom.map(function (k, i) {
        if (i === 0) return selT('A' + r, 'TOTAL', 1);
        if (k.t !== 'rp' && k.t !== 'num') return '';
        return '<c r="' + kol(i) + r + '" s="' + (k.t === 'rp' ? 6 : 1) + '"><f>SUM(' + kol(i) + awal + ':' + kol(i) + akhir + ')</f><v>' + totalKolom(L, i) + '</v></c>';
      }).join(''));
    }
    r++;
    L.ringkasan.forEach(function (x) { tambah(selT('A' + r, x[0], 1) + selT('B' + r, x[1])); });
    var lebar = L.kolom.map(function (k, i) {
      var m = L.baris.reduce(function (a, b) { return Math.max(a, String(BT.selTeks(b[i], k.t)).length); }, k.l.length);
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.min(45, Math.max(i < 2 ? 20 : 14, m + 4)) + '" customWidth="1"/>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="' + kepala + '" topLeftCell="A' + (kepala + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + lebar + '</cols><sheetData>' + rows.join('') + '</sheetData>' +
      (L.baris.length ? '<autoFilter ref="A' + kepala + ':' + kol(L.kolom.length - 1) + akhir + '"/>' : '') +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape"/></worksheet>';
  }
  function xlsx(sheets) {
    var NS = 'http://schemas.openxmlformats.org', D = '<?xml version="1.0" encoding="UTF-8"?>';
    var files = [
      ['[Content_Types].xml', D + '<Types xmlns="' + NS + '/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>'],
      ['_rels/.rels', D + '<Relationships xmlns="' + NS + '/package/2006/relationships"><Relationship Id="rId1" Type="' + NS + '/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', D + '<workbook xmlns="' + NS + '/spreadsheetml/2006/main" xmlns:r="' + NS + '/officeDocument/2006/relationships"><sheets>' +
        sheets.map(function (s, i) { return '<sheet name="' + xml(s.nama || 'Laporan') + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', D + '<Relationships xmlns="' + NS + '/package/2006/relationships">' +
        sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + NS + '/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + NS + '/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', D + '<styleSheet xmlns="' + NS + '/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;Rp&quot;#,##0;-&quot;Rp&quot;#,##0"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>' +
        '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF047857"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF12213D"/></patternFill></fill></fills>' +
        '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/><xf fontId="2" applyFont="1"/><xf fontId="3" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']
    ];
    sheets.forEach(function (s, i) { files.push(['xl/worksheets/sheet' + (i + 1) + '.xml', lembar(s)]); });
    return zip(files);
  }

  /* ================= PDF ================= */
  var LEBAR = { ' ': 278, '.': 278, ',': 278, '-': 333, '/': 278, ':': 278, 'R': 722, 'p': 556, '%': 889 };
  var ukur = document.createElement('canvas').getContext('2d');
  function lebarTeks(s, size, tebal) {
    if (/^[-Rp0-9.,/: %]*$/.test(s)) return s.split('').reduce(function (a, c) { return a + (LEBAR[c] || 556); }, 0) * size / 1000;
    ukur.font = (tebal ? 'bold ' : '') + '100px Helvetica, Arial, sans-serif';
    return ukur.measureText(s).width * size / 100;
  }
  function bungkus(s, maks, size, tebal) {
    var out = [], baris = '';
    String(s).split(/\s+/).forEach(function (kata) {
      var coba = baris ? baris + ' ' + kata : kata;
      if (lebarTeks(coba, size, tebal) <= maks) { baris = coba; return; }
      if (baris) out.push(baris);
      baris = '';
      for (var i = 0; i < kata.length; i++) {
        if (lebarTeks(baris + kata[i], size, tebal) > maks && baris) { out.push(baris); baris = ''; }
        baris += kata[i];
      }
    });
    if (baris) out.push(baris);
    return out.length ? out : [''];
  }
  function ansi(s) {
    return String(s).replace(/[—–]/g, '-').replace(/[−]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?').replace(/[\\()]/g, '\\$&');
  }
  var BOBOT = { date: 1, rp: 1.25, num: 0.8, text: 1.5 };
  function pdf(L) {
    var W = 842, H = 595, M = 36, pages = [], ops, y;
    var teks = function (s, x, yy, size, tebal, warna, kanan) {
      if (kanan) x -= lebarTeks(s, size, tebal);
      ops.push((warna || '0.07 0.14 0.25') + ' rg BT /' + (tebal ? 'F2' : 'F1') + ' ' + size + ' Tf ' + x.toFixed(2) + ' ' + (H - yy).toFixed(2) + ' Td (' + ansi(s) + ') Tj ET');
    };
    var kotak = function (x, yy, w, h, warna) { ops.push(warna + ' rg ' + x.toFixed(2) + ' ' + (H - yy - h).toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f'); };
    var bobot = L.kolom.reduce(function (s, k) { return s + BOBOT[k.t]; }, 0);
    var lw = L.kolom.map(function (k) { return (W - 2 * M) * BOBOT[k.t] / bobot; });
    var isiBaris = function (sel, tebal, warna) {
      var pecah = sel.map(function (v, i) { return L.kolom[i].t === 'rp' ? [v] : bungkus(v, lw[i] - 10, 9, tebal); });
      var n = Math.max.apply(null, pecah.map(function (p) { return p.length; }));
      return { pecah: pecah, tinggi: n * 12 + 8, tebal: tebal, warna: warna };
    };
    var gambar = function (b) {
      var x = M;
      b.pecah.forEach(function (p, i) {
        var kanan = L.kolom[i].t === 'rp' || L.kolom[i].t === 'num';
        p.forEach(function (s, j) { teks(s, kanan ? x + lw[i] - 5 : x + 5, y + 13 + j * 12, 9, b.tebal, b.warna, kanan); });
        x += lw[i];
      });
      y += b.tinggi;
      kotak(M, y, W - 2 * M, 0.6, '0.86 0.88 0.91');
    };
    var kepalaTabel = function () {
      var b = isiBaris(L.kolom.map(function (k) { return k.l; }), true, '1 1 1');
      kotak(M, y, W - 2 * M, b.tinggi, '0.07 0.13 0.24');
      gambar(b);
    };
    var baru = function () { ops = []; pages.push(ops); y = M; };

    baru();
    teks('BREAKDOWN TAGIHAN', M, y + 18, 20, true, '0.02 0.47 0.34');
    teks('Dibuat: ' + dibuat(), W - M, y + 14, 9, false, '0.33 0.38 0.48', true);
    y += 38;
    teks(L.judul, M, y, 13, true); y += 15;
    teks('Periode: ' + L.periode + '   |   ' + L.pelanggan, M, y, 9, false, '0.33 0.38 0.48'); y += 14;
    var usaha = profilUsaha();
    if (usaha) { teks(usaha, M, y, 9, false, '0.33 0.38 0.48'); y += 14; }
    var lebarKartu = (W - 2 * M) / Math.max(4, L.ringkasan.length);
    L.ringkasan.forEach(function (r, i) {
      var x = M + i * lebarKartu;
      kotak(x, y, lebarKartu - 8, 40, '0.95 0.96 0.98');
      teks(r[0], x + 8, y + 15, 8, false, '0.33 0.38 0.48');
      teks(r[1], x + 8, y + 31, 11, true);
    });
    y += 52;
    kepalaTabel();
    var semua = L.baris.map(function (b) { return isiBaris(b.map(function (v, i) { return BT.selTeks(v, L.kolom[i].t); })); });
    if (L.baris.length) {
      semua.push(isiBaris(L.kolom.map(function (k, i) { return i === 0 ? 'TOTAL' : k.t === 'rp' ? U.rp(totalKolom(L, i)) : k.t === 'num' ? String(totalKolom(L, i)) : ''; }), true));
    } else { teks('Tidak ada data untuk filter ini.', M + 5, y + 16, 9); y += 24; }
    semua.forEach(function (b) {
      if (y + b.tinggi > H - M - 20) { baru(); kepalaTabel(); }
      gambar(b);
    });
    if (L.catatan) { if (y + 24 > H - M - 10) baru(); teks(L.catatan, M, y + 18, 8, false, '0.33 0.38 0.48'); }
    pages.forEach(function (p, i) { ops = p; teks('Halaman ' + (i + 1) + ' dari ' + pages.length, W - M, H - 20, 8, false, '0.33 0.38 0.48', true); });

    var obj = [];
    obj[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    obj[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    obj[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    var kids = [];
    pages.forEach(function (p, i) {
      var n = 5 + i * 2, isi = p.join('\n');
      kids.push(n + ' 0 R');
      obj[n] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (n + 1) + ' 0 R >>';
      obj[n + 1] = '<< /Length ' + isi.length + ' >>\nstream\n' + isi + '\nendstream';
    });
    obj[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pages.length + ' >>';
    var out = '%PDF-1.4\n', off = [];
    for (var n = 1; n < obj.length; n++) { off[n] = out.length; out += n + ' 0 obj\n' + obj[n] + '\nendobj\n'; }
    var xref = out.length;
    out += 'xref\n0 ' + obj.length + '\n0000000000 65535 f \n';
    for (var m = 1; m < obj.length; m++) out += String(off[m]).padStart(10, '0') + ' 00000 n \n';
    out += 'trailer\n<< /Size ' + obj.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    var u8 = new Uint8Array(out.length);
    for (var c = 0; c < out.length; c++) u8[c] = out.charCodeAt(c) & 255;
    return new Blob([u8], { type: 'application/pdf' });
  }

  /* ================= JPG ================= */
  var PER_GAMBAR = 30;
  function jpg(L) {
    var bagian = [];
    for (var i = 0; i < Math.max(1, L.baris.length); i += PER_GAMBAR) bagian.push(L.baris.slice(i, i + PER_GAMBAR));
    return bagian.map(function (baris, idx) {
      var W = 1200, M = 48, c = document.createElement('canvas'), g = c.getContext('2d');
      var bobot = L.kolom.reduce(function (s, k) { return s + BOBOT[k.t]; }, 0);
      var lw = L.kolom.map(function (k) { return (W - 2 * M) * BOBOT[k.t] / bobot; });
      var font = function (size, tebal) { g.font = (tebal ? '700 ' : '400 ') + size + 'px system-ui, Arial, sans-serif'; };
      var muat = function (s, maks) {
        s = String(s);
        if (g.measureText(s).width <= maks) return s;
        while (s.length > 1 && g.measureText(s + '…').width > maks) s = s.slice(0, -1);
        return s + '…';
      };
      var barisKartu = Math.ceil(L.ringkasan.length / 3);
      var H = 190 + barisKartu * 104 + 60 + (baris.length + 2) * 46 + 100;
      c.width = W; c.height = H;
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#12213D'; g.fillRect(0, 0, W, 156);
      font(42, true); g.fillStyle = '#FFFFFF'; g.fillText('BREAKDOWN ', M, 66);
      g.fillStyle = '#34D399'; g.fillText('TAGIHAN', M + g.measureText('BREAKDOWN ').width, 66);
      font(24, true); g.fillStyle = '#FFFFFF'; g.fillText(muat(L.judul, W - 2 * M), M, 104);
      if (profilUsaha()) { font(18); g.fillStyle = '#C5D0E6'; g.textAlign = 'right'; g.fillText(muat(profilUsaha(), 560), W - M, 60); g.textAlign = 'left'; }
      font(19); g.fillStyle = '#C5D0E6'; g.fillText(muat(L.periode + ' · ' + L.pelanggan + ' · dibuat ' + dibuat(), W - 2 * M), M, 134);
      var y = 180, lk = (W - 2 * M - 32) / 3;
      L.ringkasan.forEach(function (r, i) {
        var x = M + (i % 3) * (lk + 16), yy = y + Math.floor(i / 3) * 104;
        g.fillStyle = '#F4F6F9'; g.fillRect(x, yy, lk, 90);
        font(18); g.fillStyle = '#55627A'; g.fillText(r[0], x + 18, yy + 32);
        font(30, true); g.fillStyle = '#13233F'; g.fillText(muat(r[1], lk - 36), x + 18, yy + 70);
      });
      y += barisKartu * 104 + 24;
      var tulis = function (sel, tebal, warna) {
        var x = M;
        sel.forEach(function (s, i) {
          var t = L.kolom[i].t, kanan = t === 'rp' || t === 'num', uk = 19;
          font(uk, tebal);
          while ((t === 'rp' || t === 'date') && uk > 12 && g.measureText(s).width > lw[i] - 16) font(--uk, tebal);
          g.fillStyle = warna; g.textAlign = kanan ? 'right' : 'left';
          g.fillText(muat(s, lw[i] - 14), kanan ? x + lw[i] - 8 : x + 8, y + 30);
          x += lw[i];
        });
        g.textAlign = 'left';
      };
      g.fillStyle = '#047857'; g.fillRect(M, y, W - 2 * M, 46);
      tulis(L.kolom.map(function (k) { return k.l; }), true, '#FFFFFF'); y += 46;
      baris.forEach(function (b, n) {
        if (n % 2) { g.fillStyle = '#F4F6F9'; g.fillRect(M, y, W - 2 * M, 46); }
        tulis(b.map(function (v, i) { return BT.selTeks(v, L.kolom[i].t); }), false, '#13233F'); y += 46;
      });
      if (baris.length && idx === bagian.length - 1) {
        g.fillStyle = '#E3F5EE'; g.fillRect(M, y, W - 2 * M, 46);
        tulis(L.kolom.map(function (k, i) { return i === 0 ? 'TOTAL' : k.t === 'rp' ? U.rp(totalKolom(L, i)) : k.t === 'num' ? String(totalKolom(L, i)) : ''; }), true, '#13233F'); y += 46;
      }
      if (!baris.length) { font(19); g.fillStyle = '#55627A'; g.fillText('Tidak ada data untuk filter ini.', M + 8, y + 30); }
      font(17); g.fillStyle = '#55627A';
      g.fillText(muat(L.catatan || '', W - 2 * M - 180), M, H - 36);
      g.textAlign = 'right'; g.fillText('Gambar ' + (idx + 1) + ' dari ' + bagian.length, W - M, H - 36);
      return c;
    });
  }

  Object.assign(BT.actions, {
    xlsx: function () { var L = BT.laporanAktif(); unduh(xlsx([L]), namaFile(L, 'xlsx')); BT.toast('File Excel dibuat'); },
    xlsxSemua: function () { unduh(xlsx(BT.lembarSemua(BT.S)), 'breakdown-tagihan-semua-' + U.hariIni() + '.xlsx'); BT.toast('File Excel dibuat'); },
    pdf: function () { var L = BT.laporanAktif(); unduh(pdf(L), namaFile(L, 'pdf')); BT.toast('File PDF dibuat'); },
    jpg: function () {
      var L = BT.laporanAktif(), semua = jpg(L);
      BT.toast('Membuat gambar…');
      semua.forEach(function (c, i) {
        setTimeout(function () {
          c.toBlob(function (b) {
            if (!b) return BT.toast('Gagal membuat gambar.', true);
            unduh(b, namaFile(L, 'jpg').replace('.jpg', (semua.length > 1 ? '-' + (i + 1) : '') + '.jpg'));
          }, 'image/jpeg', 0.93);
        }, i * 400);
      });
    }
  });
})(window.BT);
