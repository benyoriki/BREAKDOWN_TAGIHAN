/* Autentikasi LOKAL untuk prototipe. Ini BUKAN keamanan sungguhan:
   siapa pun yang menguasai browser dapat membaca atau mengubah LocalStorage.
   Untuk data sungguhan, ganti isi BT.Auth dengan Firebase Authentication
   + Firestore Security Rules (nama fungsinya tetap). */
(function (BT) {
  'use strict';
  var AKUN = 'bt_admin_v1', SESI = 'bt_sesi_v1', GAGAL = 'bt_gagal_v1';
  var UMUR = 30 * 60 * 1000;

  function hex(buf) { return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
  async function hash(password, salt) {
    if (!crypto.subtle) throw new Error('Login memerlukan alamat https:// (mis. GitHub Pages) atau localhost.');
    var enc = new TextEncoder();
    var k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 150000, hash: 'SHA-256' }, k, 256));
  }
  function akun() { try { return JSON.parse(localStorage.getItem(AKUN)); } catch (e) { return null; } }
  function sesi() {
    try {
      var s = JSON.parse(sessionStorage.getItem(SESI)), a = akun();
      if (!s || !a || s.email !== a.email || Date.now() - s.aktif > UMUR) return null;
      return s;
    } catch (e) { return null; }
  }
  function mulai(email) { sessionStorage.setItem(SESI, JSON.stringify({ email: email, aktif: Date.now() })); }
  function validasi(email, pw) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Format email tidak benar.');
    if (String(pw).length < 8) throw new Error('Password minimal 8 karakter.');
  }
  async function simpanAkun(email, pw) {
    var s = hex(crypto.getRandomValues(new Uint8Array(16)));
    localStorage.setItem(AKUN, JSON.stringify({ email: email, salt: s, hash: await hash(pw, s) }));
  }

  BT.Auth = {
    adaAkun: function () { return !!akun(); },
    isAdmin: function () { return !!sesi(); },
    email: function () { var s = sesi(); return s ? s.email : ''; },
    sentuh: function () { var s = sesi(); if (s) mulai(s.email); },
    buatAkun: async function (email, pw) {
      if (akun()) throw new Error('Akun admin sudah ada di perangkat ini.');
      email = String(email).trim().toLowerCase();
      validasi(email, pw);
      await simpanAkun(email, pw);
      mulai(email);
    },
    login: async function (email, pw) {
      var g = JSON.parse(localStorage.getItem(GAGAL) || '{"n":0,"sampai":0}');
      if (Date.now() < g.sampai) throw new Error('Terlalu banyak percobaan. Tunggu ' + Math.ceil((g.sampai - Date.now()) / 1000) + ' detik.');
      var a = akun();
      email = String(email).trim().toLowerCase();
      var cocok = a && a.email === email && (await hash(pw, a.salt)) === a.hash;
      if (!cocok) {
        g.n += 1;
        if (g.n >= 5) { g.n = 0; g.sampai = Date.now() + 30000; }
        localStorage.setItem(GAGAL, JSON.stringify(g));
        throw new Error('Email atau password salah.');
      }
      localStorage.removeItem(GAGAL);
      mulai(email);
    },
    ganti: async function (pwLama, emailBaru, pwBaru) {
      var a = akun();
      if (!sesi()) throw new Error('Akses ditolak.');
      if ((await hash(pwLama, a.salt)) !== a.hash) throw new Error('Password lama salah.');
      emailBaru = String(emailBaru).trim().toLowerCase();
      validasi(emailBaru, pwBaru);
      await simpanAkun(emailBaru, pwBaru);
      mulai(emailBaru);
    },
    logout: function () { sessionStorage.removeItem(SESI); }
  };
})(window.BT);
