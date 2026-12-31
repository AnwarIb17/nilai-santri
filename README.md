# Nilai Santri

Aplikasi web input nilai santri **Pondok Tajalliddin**. Aplikasi ini dipakai untuk mencatat nilai ulangan bulanan per kelas dan mata pelajaran, mengajukan persetujuan ke admin, mengajukan perubahan nilai, mengelola data santri, mengurus kenaikan kelas, melihat ranking dan rekap, serta menyimpan jejak audit.

Aplikasi memiliki empat peran: **admin**, **guru**, **wali kelas**, dan **pimpinan**. Antarmuka berbahasa Indonesia dan responsif untuk ponsel maupun desktop.

Kode aplikasi ada di folder [`nilai-santri/`](nilai-santri/). README lengkap yang sama juga ada di [`nilai-santri/README.md`](nilai-santri/README.md).

---

## Link akses

| Tujuan | Alamat |
|---|---|
| Produksi GitHub Pages | <https://anwarib17.github.io/nilai-santri/> |
| Produksi Freebuff | <https://nilai-santri-chgw47.freebuff.site> |
| Preview/demo Freebuff | <https://nilai-santri-chgw47-preview.freebuff.site> |

Catatan: preview Freebuff masih aktif saat README ini diperbarui (31 Desember 2026). Preview dapat berubah atau berhenti kapan saja. Untuk mencoba tanpa bergantung pada preview, jalankan aplikasi di komputer lokal (lihat bagian [Menjalankan di komputer lokal](#menjalankan-di-komputer-lokal)).

Saat ini ketiga alamat berjalan dalam **mode data lokal**. Artinya data disimpan di browser masing-masing pengunjung, bukan di server. Data yang Anda buat di satu browser tidak terlihat di browser atau perangkat lain.

---

## Cara mencoba

### Akun demo

| Peran | Username | Kata sandi | Nama |
|---|---|---|---|
| Admin | `admin` | `admin123` | Ustadz Hasan Basri |

Di halaman login juga tersedia tombol **masuk cepat** untuk akun demo admin. Login memakai **username**, bukan email. Di belakang layar, username diubah menjadi email internal `<username>@nilaisantri.local`.

### Data demo disimpan di browser

Data contoh disimpan di `localStorage` browser dengan kunci `nilai-santri.store.v3`. Data contoh sengaja dibuat bersih: hanya berisi akun admin, tanpa tahun ajaran, kelas, mapel, santri, nilai, atau pengajuan. Dengan begitu Anda dapat mencoba alur dari awal. Badge **Data Lokal** di bagian atas layar menandakan aplikasi berjalan tanpa Supabase.

Untuk mengembalikan data ke kondisi awal, klik badge **Data Lokal**, lalu pilih **Kembalikan data contoh**. Cara lain: bersihkan data situs (localStorage) di browser.

### Langkah singkat mencoba alur nilai

Karena data contoh masih kosong, siapkan data dasar dulu. Semua langkah di bawah dikerjakan di browser yang sama.

1. **Masuk sebagai admin** dengan username `admin` dan kata sandi `admin123` (Ustadz Hasan Basri).
2. Buka menu **Tahun Ajaran**, lalu klik **Buat Tahun Ajaran Baru** dan isi nama, misalnya `2026-2027`.
3. Buka menu **Kelas & Mapel**.
   - Klik **Tambah Kelas**, isi nama, misalnya `7A`.
   - Klik **Tambah Mapel**, isi nama, misalnya `Matematika`.
4. Buka menu **Akun Pengguna**, klik **Tambah Akun**, pilih role **Guru**, lalu isi nama, username (misalnya `guru`), dan kata sandi. Catat kata sandi ini.
5. Buka menu **Pemetaan Guru**. Pilih kelas `7A`, mapel `Matematika`, dan guru yang baru dibuat, lalu klik **Tambah Pemetaan**. Guru hanya dapat mengisi nilai untuk kelas dan mapel yang dipetakan di sini.
6. Buka menu **Data Santri**, klik **Tambah Santri**, lalu isi NIS (harus unik), nama, kelas `7A`, dan status `aktif`. Tambahkan beberapa santri, atau gunakan **Impor Data** dengan template Excel/CSV.
7. **Keluar** dari akun admin, lalu **masuk sebagai guru** tadi.
8. Buka menu **Input Nilai**. Pilih kelas `7A`, mapel `Matematika`, dan bulan. Isi nilai tiap santri (0–100), lalu klik **Kirim ke Admin**. Satu pengajuan berlaku untuk satu kelas, satu mapel, dan satu bulan.
9. **Keluar** dari akun guru, lalu **masuk kembali sebagai admin**.
10. Buka menu **Pusat Persetujuan**, periksa nilai yang dikirim guru, lalu klik **Setujui**. Nilai yang masih menunggu atau ditolak belum masuk ranking dan rekap.
11. Buka menu **Ranking & Rekap**. Pilih tahun ajaran dan kelas `7A`, lalu lihat **Ranking Tahunan** atau **Ranking Bulanan**.

Opsional, untuk mencoba peran lain:

- **Wali kelas**: buat akun dengan role Wali Kelas di **Akun Pengguna**, lalu tunjuk sebagai wali kelas `7A` lewat **Edit Kelas** di menu **Kelas & Mapel**. Wali kelas dapat melihat ranking kelasnya, mengajukan tambah/edit/hapus santri (menunggu persetujuan admin), dan mengajukan **kenaikan kelas** ke admin.
- **Pimpinan**: buat akun dengan role Pimpinan. Akun ini hanya dapat melihat ranking, rekap, status persetujuan, data santri, dan riwayat tanpa tombol perubahan.
- **Perubahan nilai**: setelah nilai disetujui, guru membuka **Perubahan Nilai** (atau tombol **Ajukan Perubahan Nilai** di halaman Input Nilai) dan mengisi nilai baru beserta alasan. Perubahan berlaku setelah admin menyetujui.

---

## Menjalankan di komputer lokal

Kebutuhan: Node.js 18 atau lebih baru dan npm. Jalankan dari akar repo:

```bash
cd nilai-santri
npm install
npm run dev
```

Buka <http://localhost:3004> di browser.

Perintah lain (dijalankan di folder `nilai-santri`):

```bash
npm run build      # cek tipe TypeScript lalu build produksi ke dist/
npm run preview    # menjalankan hasil build di http://localhost:3004
npm run typecheck  # cek tipe saja
```

> Panel preview Freebuff memakai hostname preview. Server membaca `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` melalui `vite.config.ts`, jadi hostname preview cukup diteruskan lewat environment. Jangan mengaktifkan `allowedHosts: true`.

---

## Aturan yang perlu diketahui

### Nilai dan persetujuan

- Nilai hanya untuk **tes bulanan**, berupa angka **0 sampai 100**.
- Guru mengisi nilai per **kelas, mapel, dan bulan**, lalu mengirim satu pengajuan per kombinasi tersebut.
- Guru dapat menyimpan **draf** dan melengkapi nilai sebelum dikirim.
- Setiap pengajuan diperiksa admin di **Pusat Persetujuan**.
- Jika ditolak, guru melihat alasannya dan dapat mengirim ulang.
- Nilai yang sudah disetujui dikunci. Perubahan nilai harus diajukan lewat **Perubahan Nilai** dengan menampilkan nilai lama, nilai baru, dan alasan. Perubahan baru berlaku setelah admin menyetujui.
- Nilai yang menunggu atau ditolak **tidak** masuk ranking dan rekap.

### Tahun ajaran

- Admin membuat tahun ajaran, misalnya `2026-2027`. Tahun ajaran tidak harus 12 bulan; sesuaikan dengan durasi belajar pondok.
- Admin dapat **menutup dan memfinalisasi** tahun ajaran aktif. Penutupan ditolak bila masih ada pengajuan yang menunggu.
- Tahun ajaran yang sudah ditutup bersifat **final**: nilai tidak dapat diubah, tetapi arsip ranking, rekap, dan data santri tetap dapat dilihat.
- Sebelum membuat tahun ajaran baru, tahun aktif harus ditutup. Saat membuat tahun baru, admin dapat menyalin daftar kelas dari tahun sebelumnya.

### Santri

- Setiap santri memiliki **NIS yang unik**. Pemeriksaan NIS tidak membedakan huruf besar/kecil dan menyimpan NIS dalam huruf kapital.
- Status santri: **aktif**, **lulus**, **keluar**, atau **pindah**. Setiap perubahan status tercatat di riwayat status.
- Santri yang dihapus disimpan dengan penanda hapus (soft delete); data enrollment, nilai, riwayat, dan audit tetap tersimpan.
- Admin dapat menambah, mengubah, dan menghapus data santri langsung, atau lewat **Impor Data** CSV/Excel.
- Wali kelas tidak mengubah data santri langsung. Ia mengajukan **tambah, edit, atau hapus**, dan admin yang memutuskan.

### Kenaikan kelas

- Kenaikan kelas **tidak otomatis** menaikkan semua santri.
- Wali kelas memilih santri dari kelas yang diampu di tahun ajaran yang sudah ditutup, memilih kelas tujuan di tahun ajaran aktif, lalu mengirim permintaan kenaikan kelas ke admin.
- Santri baru naik kelas setelah admin menyetujui permintaan tersebut.
- Kenaikan kelas menyimpan data santri dan nilai tahun lama; ranking tahun lama tidak berubah.

### Ranking dan rekap

- Ranking dan rekap hanya memakai nilai yang **sudah disetujui** dan santri berstatus **aktif**.
- Tersedia ranking **tahunan** dan **bulanan** per tahun ajaran dan kelas.
- Ranking tahunan memakai rata-rata bulan yang memiliki nilai; bulan kosong tidak dihitung nol.
- Nilai sama mendapat peringkat yang sama, dan peringkat berikutnya melompat sesuai aturan ranking kompetisi (misalnya 1, 2, 2, 4).
- Ranking dapat dilihat menurut kelas dan tahun ajaran, termasuk arsip tahun ajaran yang sudah ditutup.

### Hak tiap peran

| Peran | Hak utama |
|---|---|
| **Admin** | Mengelola tahun ajaran dan finalisasi, kelas, mapel, wali kelas, pemetaan guru, dan akun pengguna (guru, wali kelas, pimpinan). Memproses persetujuan nilai, perubahan nilai, permintaan santri, dan permintaan kenaikan kelas. Mengelola data santri, impor/ekspor, ranking, rekap, dan riwayat. Admin tidak mengisi nilai; nilai diisi oleh guru yang dipetakan. |
| **Guru** | Mengisi nilai hanya untuk kelas dan mapel yang dipetakan admin. Menyimpan draf, mengirim pengajuan, mengirim ulang pengajuan yang ditolak, dan mengajukan perubahan nilai dengan alasan. |
| **Wali Kelas** | Melihat ranking kelas yang diampu. Mengajukan tambah/edit/hapus santri dan kenaikan kelas ke admin. Melihat status permintaannya. |
| **Pimpinan** | Akses baca saja: ranking, rekap, status persetujuan, data santri, dan riwayat perubahan. Tidak ada tombol untuk menyetujui, menolak, mengubah, atau menghapus data. |

### Keamanan akun

- Admin membuat akun guru, wali kelas, dan pimpinan dari menu **Akun Pengguna**, termasuk mengatur ulang kata sandi dan menonaktifkan/mengaktifkan akun.
- Username terdiri dari 3–30 karakter: huruf kecil, angka, titik, garis bawah, atau garis.
- Admin dapat mengubah nama, username, dan kata sandi akun. Role admin tidak dibuat dari halaman Akun Pengguna.

---

## Teknologi

- **React 18** + **TypeScript**
- **Vite 5** sebagai alat pengembangan dan build
- **React Router** untuk navigasi halaman
- **PWA**: manifest dan service worker (`public/manifest.json`, `public/sw.js`) agar aplikasi dapat dipasang dan dibuka kembali saat offline
- **Supabase** (Postgres, Auth, Edge Function, RPC) untuk mode server. **Saat ini belum tersambung**; aplikasi berjalan dengan backend lokal di browser
- **xlsx** untuk impor dan ekspor Excel/CSV
- **lucide-react** untuk ikon
- Tanpa framework CSS tambahan; gaya ada di `src/styles.css` (tema Finora)

---

## Struktur folder

```text
repo/
├─ .github/workflows/deploy-pages.yml  # build dan deploy otomatis ke GitHub Pages (base /nilai-santri/)
├─ deploy.json                         # manifest situs Freebuff
├─ README.md                           # README yang tampil di halaman utama repo
└─ nilai-santri/
   ├─ public/
   │  ├─ manifest.json                 # manifest PWA
   │  ├─ sw.js                         # service worker
   │  └─ icon.png                      # ikon aplikasi
   ├─ src/
   │  ├─ components/                   # Layout, komponen UI, tampilan ranking, grafik
   │  ├─ context/                      # AppContext: sesi, data workspace, notifikasi, reset demo
   │  ├─ lib/
   │  │  ├─ api.ts                     # memilih backend lokal atau Supabase
   │  │  ├─ backend.ts                 # antarmuka Backend bersama
   │  │  ├─ backendLocal.ts            # backend lokal (localStorage)
   │  │  ├─ backendSupabase.ts         # backend Supabase (RPC + select)
   │  │  ├─ demoSeed.ts                # data contoh dan akun demo
   │  │  ├─ ranking.ts                 # ranking, rekap, aturan nilai kembar
   │  │  ├─ csv.ts                     # template, impor, ekspor CSV/Excel
   │  │  └─ supabaseClient.ts          # klien Supabase dari variabel env
   │  ├─ pages/                        # halaman per fitur dan per role
   │  ├─ App.tsx                       # rute dan pembatasan akses per role
   │  ├─ main.tsx                      # titik masuk dan registrasi service worker
   │  └─ styles.css                    # desain responsif
   ├─ supabase/
   │  ├─ schema.sql                    # skema lengkap: tabel, constraint, RLS, RPC, petunjuk admin pertama
   │  └─ functions/
   │     └─ admin-users/index.ts       # Edge Function: buat akun, reset kata sandi, aktif/nonaktif
   ├─ index.html
   ├─ vite.config.ts
   ├─ tsconfig.json
   ├─ package.json
   ├─ .env.example
   └─ README.md                        # README lengkap (sama dengan file ini)
```

File penting untuk backend Supabase:

- **`nilai-santri/supabase/schema.sql`**: jalankan sekali di SQL Editor Supabase. File ini membuat tabel, constraint, index, trigger, kebijakan RLS, fungsi bantu, dan RPC.
- **`nilai-santri/supabase/functions/admin-users/index.ts`**: Edge Function untuk membuat akun Auth, mereset kata sandi, dan mengaktifkan/menonaktifkan akun. Hanya admin aktif yang diizinkan memanggilnya.

---

## Catatan Supabase: belum tersambung

Saat ini aplikasi memakai **data lokal** di browser. Backend Supabase sudah tersedia di kode, tetapi belum diuji dan belum dihubungkan ke project Supabase nyata karena kredensial belum tersedia. Aplikasi otomatis memilih mode:

- Jika `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` **kosong**, aplikasi berjalan dalam mode lokal (`localStorage`, badge **Data Lokal**).
- Jika keduanya **terisi**, aplikasi berjalan dalam mode Supabase (badge **Supabase**).

### Cara menyambungkan

1. Buat project di [supabase.com](https://supabase.com) (paket gratis cukup).
2. Buka **SQL Editor**, tempel seluruh isi `nilai-santri/supabase/schema.sql`, lalu jalankan sekali.
3. Buat admin pertama:
   1. Buka **Authentication → Users → Add user**.
   2. Isi email dan kata sandi. Aplikasi login memakai username dan mengubahnya menjadi email `<username>@nilaisantri.local`, jadi buat email dengan pola itu, misalnya `admin@nilaisantri.local`. Aktifkan **Auto Confirm User** (atau konfirmasi email).
   3. Salin UUID user dari daftar Users.
   4. Jalankan perintah berikut di SQL Editor setelah mengganti UUID dan nama:

      ```sql
      insert into public.profiles (id, nama, username, email, role)
      values ('GANTI-DENGAN-UUID-USER', 'Nama Admin', 'admin', 'admin@nilaisantri.local', 'admin');
      ```

   Setelah admin dapat masuk, akun guru, wali kelas, dan pimpinan dibuat dari menu **Akun Pengguna** di aplikasi.
4. Deploy Edge Function `admin-users` (perlu Supabase CLI):

   ```bash
   supabase login
   supabase link --project-ref <project-ref>
   supabase functions deploy admin-users
   ```

   Fungsi membaca `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` dari environment yang disediakan Supabase untuk Edge Function. Service role key tidak perlu ditaruh di `.env` frontend.
5. Salin `.env.example` menjadi `.env` di folder `nilai-santri`, lalu isi dari **Project Settings → API**:

   ```env
   VITE_SUPABASE_URL=https://xxxxxxxxxxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9....
   ```

6. Jalankan ulang `npm run dev` atau `npm run build`. Variabel `VITE_` ditanam saat build, jadi server perlu dijalankan ulang setiap kali `.env` berubah.

Aturan keamanan:

- Gunakan **anon key** saja di frontend.
- Jangan pernah menaruh **service_role key** di `.env`, kode React, atau repositori.
- Untuk produksi, isi variabel yang sama di pengaturan environment situs Freebuff (dan rahasia GitHub Actions bila ingin deploy Pages ikut memakai Supabase).

### Keamanan data di mode Supabase

- **RLS membaca saja**: pengguna terautentikasi hanya dapat membaca data sesuai role-nya. Tidak ada kebijakan tulis langsung ke tabel.
- **Semua perubahan data lewat RPC `SECURITY DEFINER`**: fungsi memeriksa role, tahun ajaran aktif, kepemilikan kelas atau penugasan, validasi nilai 0–100, dan aturan persetujuan sebelum menulis.
- **Pimpinan** hanya mendapat akses baca, baik di UI maupun di RLS/RPC.
- **Wali kelas** hanya dapat mengajukan perubahan untuk santri di kelas yang diampu.
- **Guru** hanya dapat mengirim nilai untuk kelas dan mapel yang dipetakan.
- **Soft delete** santri memakai `deleted_at`; data enrollment, nilai, riwayat, dan audit tetap tersimpan.
- **Finalisasi tahun ajaran** ditolak bila masih ada pengajuan menunggu. Setelah ditutup, semua RPC nilai menolak perubahan.
- **Jejak audit** mencatat pelaku, waktu, data lama, data baru, hasil, dan alasan untuk perubahan nilai, data santri, akun, tahun ajaran, kelas, mapel, dan pemetaan guru.

Kumpulan RPC mencakup antara lain:

`save_grade_submission`, `admin_decide_grade_submission`, `submit_grade_change`, `admin_decide_grade_change`, `submit_santri_request`, `admin_decide_santri_request`, `admin_save_student`, `admin_delete_student`, `admin_save_class`, `admin_delete_class`, `admin_save_subject`, `admin_delete_subject`, `admin_save_teaching_assignment`, `admin_delete_teaching_assignment`, `admin_close_academic_year`, `admin_create_academic_year`, `admin_promote_students`, dan `admin_set_profile_active`.

Edge Function `admin-users` menerima aksi: `create`, `reset_password`, dan `set_active`.

---

## Impor dan ekspor data santri

- Tombol **Impor Data** menyediakan unduhan template Excel dan CSV serta unggahan file CSV/XLSX.
- Kolom: `NIS`, `Nama`, `Kelas`, `Status` (`aktif`, `lulus`, `keluar`, atau `pindah`).
- Baris diperiksa sebelum diimpor: NIS ganda (di data atau di dalam file), nama kosong, kelas tidak dikenal, dan status tidak valid ditandai sebagai bermasalah. Hanya baris valid yang diimpor.
- Tombol **Excel** dan **CSV** mengekspor data santri tahun ajaran yang sedang dipilih di halaman Data Santri.

---

## Deploy

- **GitHub Pages**: workflow `.github/workflows/deploy-pages.yml` menjalankan build dengan `VITE_BASE_PATH=/nilai-santri/`, lalu mendorong hasil build ke cabang `gh-pages`. Aplikasi terbit di <https://anwarib17.github.io/nilai-santri/>.
- **Freebuff**: situs statis dari folder `nilai-santri/dist` dengan `deploy.json` (base path `/`, SPA). Alamat produksi: <https://nilai-santri-chgw47.freebuff.site>.

---

## Lisensi

Belum ada lisensi khusus untuk proyek ini (tidak ada file `LICENSE` di repositori). Repositori bersifat publik; hubungi pemilik repositori sebelum memakai atau mendistribusikan ulang kode.
