# BREAKDOWN TAGIHAN — Panduan

## Struktur folder

```
BREAKDOWN-TAGIHAN/
├── index.html
├── style.css, responsive.css
├── app.js        (router, form, login tersembunyi, tema, PWA)
├── mulai.js      (menjalankan aplikasi)
├── database.js   (data, perhitungan, izin ubah, backup)
├── auth.js       (login lokal)
├── admin.js      (semua pengelolaan)
├── public.js     (beranda)
├── cicilan.js, tabungan.js, transaksi.js, laporan.js
├── export.js     (XLSX, PDF, JPG)
├── charts.js
├── manifest.json, sw.js, favicon.ico
├── PANDUAN.md
└── assets/
    ├── logo.png
    └── icons/
```

## Upload ke GitHub Pages
1. Ekstrak file ZIP.
2. Di github.com buat repository bernama `BREAKDOWN-TAGIHAN` (Public).
3. Pilih **Add file → Upload files**. Seret **isi** folder (semua file beserta folder `assets`), bukan folder pembungkusnya. Lalu **Commit changes**.
4. Buka **Settings → Pages**. Source: *Deploy from a branch*, branch `main`, folder `/ (root)`, lalu **Save**.
5. Tunggu beberapa menit, lalu buka `https://benyoriki.github.io/BREAKDOWN-TAGIHAN/`.

## Membuka login Admin
Ketuk logo BREAKDOWN TAGIHAN 5 kali berturut-turut dengan cepat (dalam 2,5 detik).

## Mengatur email dan password
- Pertama kali di sebuah perangkat, 5 ketukan menampilkan **Buat Akun Admin**. Isi email dan password (minimal 8 karakter). **Lakukan ini segera setelah website online, di perangkat yang akan Anda pakai.**
- Ganti lewat **Pengaturan → Ganti email / password**.
- Lupa password: tidak ada reset lewat email. Menghapus data situs di browser juga menghapus SEMUA data, jadi simpan backup secara rutin. Bila paham DevTools, hapus hanya kunci `bt_admin_v1` di LocalStorage.
- Admin keluar otomatis setelah 30 menit tanpa aktivitas.

## Backup dan restore
- **Pengaturan → Unduh backup JSON.** Simpan di Google Drive atau kirim ke diri sendiri. File ini berisi data pribadi pelanggan, jadi jangan diunggah ke GitHub.
- **Pengaturan → Pulihkan dari backup**, pilih file, lalu konfirmasi. Data di perangkat diganti dengan isi backup.
- Pindah HP/PC: unduh backup di perangkat lama, buat akun Admin di perangkat baru, lalu pulihkan.

## Agar pengunjung lain melihat data
Data Anda hanya ada di browser Anda. Untuk menampilkannya ke orang lain:
1. **Pengaturan → Unduh data publik** (`data-publik.json`).
2. Unggah file itu ke root repository (timpa yang lama).
3. Ulangi setiap kali ingin memperbarui tampilan publik. Tidak otomatis.

File ini bisa dibaca siapa pun di internet, termasuk riwayatnya di GitHub. WhatsApp, email, catatan, dan keterangan tidak disertakan. Nama disamarkan kecuali Anda mematikannya. Nama barang tetap terlihat, jadi jangan tulis informasi pribadi di kolom itu.

## Batas keamanan (penting)
Login ini hanya untuk prototipe. Orang yang memegang perangkat Anda dan paham teknis dapat membaca atau mengubah data di browser. Sebelum dipakai untuk data keuangan sungguhan oleh lebih dari satu orang, pindahkan ke **Firebase Authentication + Firestore dengan Security Rules**. Yang diganti: `auth.js` dan lapisan `Adapter`/fungsi simpan di `database.js` (penyimpanan Firebase bersifat asinkron, sehingga pemanggilnya juga perlu sedikit disesuaikan). Desain tidak perlu dibuat ulang.

Saat migrasi: unduh backup dulu, impor ke Firebase, cocokkan totalnya, baru tinggalkan data lama.

## Sudah diuji (44 uji otomatis, browser Chromium, server lokal dengan alamat /BREAKDOWN-TAGIHAN/)
- Masuk mode publik; 5 ketukan (4 ketukan dan ketukan lambat ditolak); buat akun; login benar/salah; lihat password; logout
- Tambah, edit, hapus pelanggan
- Buat cicilan; bayar sebagian; bayar beberapa periode; tolak lebih bayar; pelunasan; status terlambat
- Ubah tanggal dengan riwayat; batalkan transaksi tanpa menghapus
- Tabungan: setor, tarik, tolak saldo minus
- Rekap otomatis; rekap bulanan; filter tanggal
- Data bertahan setelah refresh; backup dan restore
- Excel (dengan rumus total), PDF, JPG
- Publik tidak melihat data pribadi dan tidak bisa mengubah data; data publik terbaca di perangkat lain
- HP tanpa geser samping, tablet, mode gelap, jalan offline

## Belum diuji
Situs GitHub Pages yang asli, HP fisik, iPhone/Safari, pemasangan PWA, membuka tautan WhatsApp, dan membuka file di aplikasi Microsoft Excel.
