# Nilai Santri

Aplikasi web untuk mengelola nilai santri pondok pesantren: input nilai bulanan per kelas dan mata pelajaran, persetujuan admin, pengajuan perubahan nilai, data santri, kenaikan kelas, ranking, rekap, dan jejak audit.

Dibangun dengan **React + TypeScript + Vite** dan **Supabase** (Postgres, Auth, Edge Function). Antarmuka berbahasa Indonesia dan responsif.

---

## Fitur

### Admin
- Mengelola tahun ajaran: menutup dan memfinalisasi tahun aktif, membuat tahun baru, menyalin daftar kelas, dan menaikkan santri aktif.
- Mengelola akun pengguna: membuat akun guru, wali kelas, dan pimpinan; reset kata sandi; menonaktifkan atau mengaktifkan kembali akun.
- Mengelola kelas, wali kelas, mata pelajaran, dan pemetaan guru ke kelas–mapel.
- Memproses semua pengajuan: nilai bulanan, perubahan nilai, dan permintaan santri (tambah, edit, hapus).
- Mengelola data santri aktif maupun nonaktif, termasuk riwayat perubahan status.
- Impor dan ekspor data santri (CSV/Excel) dengan template dan pemeriksaan NIS ganda.
- Melihat ranking, rekap, dan riwayat perubahan.

### Guru
- Hanya dapat menginput nilai untuk kelas dan mapel yang dipetakan admin.
- Nilai 0–100, hanya untuk tes bulanan.
- Menyimpan draf lalu mengirim satu pengajuan per kelas–mapel–bulan.
- Melihat alasan penolakan dan mengirim ulang pengajuan yang ditolak.
- Mengajukan perubahan nilai yang sudah disetujui dengan menampilkan nilai lama, nilai baru, dan alasan. Perubahan baru berlaku setelah admin menyetujui.

### Wali Kelas
- Melihat ranking kelas yang diampu.
- Mengajukan tambah, edit, atau hapus santri di kelasnya. Semua perubahan menunggu persetujuan admin.
- Melihat daftar dan status permintaan yang pernah diajukan.

### Pimpinan
- Akses baca saja: ranking dan rekap, status persetujuan, data santri, dan riwayat perubahan.
- Tidak ada tombol untuk menyetujui, menolak, mengubah, atau menghapus data.

### Aturan utama
- Nilai yang menunggu atau ditolak tidak masuk ranking dan rekap.
- Ranking dan rekap hanya memakai nilai yang sudah disetujui dan santri berstatus aktif.
- Ranking tahunan memakai rata-rata bulan yang memiliki nilai; bulan kosong tidak dihitung nol.
- Nilai sama mendapat peringkat yang sama, dan peringkat setelahnya melompat sesuai aturan ranking kompetisi.
- Tahun ajaran yang sudah ditutup bersifat final: nilai tidak dapat diubah, tetapi arsip ranking dan rekap tetap dapat dilihat.
- Kenaikan kelas menyimpan data santri dan nilai tahun lama; ranking tahun lama tidak berubah.

---

## Mode data lokal (tanpa Supabase)

Jika `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` belum diisi, aplikasi otomatis berjalan dalam **mode data lokal**. Data contoh disimpan di `localStorage` browser dan badge di bagian atas bertuliskan **Data Lokal**.

Akun demo:

| Role | Email | Kata sandi |
|---|---|---|
| Admin | `admin@nilaisantri.test` | `admin123` |

Di halaman login, tersedia tombol masuk cepat untuk akun demo admin. Untuk mengembalikan data contoh, buka **Petunjuk menghubungkan Supabase → Kembalikan data contoh**, atau bersihkan `localStorage` browser.

Data contoh kini bersih: hanya akun admin, tanpa kelas, mapel, santri, nilai, pengajuan, atau catatan audit. Akun guru, wali kelas, dan pimpinan dapat dibuat dari menu **Akun Pengguna** setelah masuk sebagai admin.

---

## Menjalankan aplikasi

Kebutuhan: Node.js 18+ dan npm.

```bash
cd nilai-santri
npm install
npm run dev
```

Aplikasi berjalan di `http://localhost:3004`.

Perintah lain:

```bash
npm run build      # cek tipe TypeScript lalu build produksi ke dist/
npm run preview    # menjalankan hasil build
npm run typecheck  # cek tipe saja
```

> Panel preview Freebuff memakai hostname preview. Server sudah membaca variabel `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` melalui `vite.config.ts`, jadi hostname preview yang diberikan cukup diteruskan lewat environment saat menjalankan server. Jangan mengaktifkan `allowedHosts: true`.

---

## Menghubungkan ke Supabase

Persiapan: project Supabase (paket gratis cukup), Supabase CLI untuk deploy Edge Function, dan Node.js.

### 1. Buat project dan jalankan skema

1. Buat project di [supabase.com](https://supabase.com).
2. Buka **SQL Editor**, tempel seluruh isi `supabase/schema.sql`, lalu jalankan sekali.
3. File SQL membuat tabel, constraint, index, trigger, RLS, fungsi bantu, dan RPC. Di bagian bawah file juga ada petunjuk pembuatan admin pertama.

Skema mencakup:
- `profiles`, `academic_years`, `classes`, `subjects`, `teaching_assignments`
- `santri`, `santri_enrollments`, `santri_status_history`, `santri_requests`
- `grade_submissions`, `grade_entries`, `grades`, `grade_change_requests`, `grade_change_items`
- `audit_logs`

### 2. Buat admin pertama

1. Buka **Authentication → Users → Add user**.
2. Isi email dan kata sandi, lalu aktifkan **Auto Confirm User** (atau konfirmasi email).
3. Salin UUID user dari daftar Users.
4. Jalankan perintah berikut di SQL Editor setelah mengganti UUID, nama, dan email:

```sql
insert into public.profiles (id, nama, username, email, role)
values ('GANTI-DENGAN-UUID-USER', 'Nama Admin', 'admin@contoh.sch.id', 'admin');
```

Setelah admin dapat masuk, akun guru, wali kelas, dan pimpinan dibuat dari menu **Akun Pengguna** di aplikasi.

### 3. Deploy Edge Function `admin-users`

Edge Function ini membuat akun Auth, mereset kata sandi, dan mengaktifkan/menonaktifkan akun. Service role key hanya dipakai di sisi server.

```bash
supabase login
supabase link --project-ref <project-ref>
supabase functions deploy admin-users
```

Fungsi membaca `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` dari environment yang disediakan Supabase untuk Edge Function. Tidak perlu menaruh service role key di file `.env` frontend. Fungsi memeriksa JWT pemanggil dan hanya mengizinkan admin aktif.

### 4. Isi `.env` frontend

Salin `.env.example` menjadi `.env`, lalu isi dari **Project Settings → API**:

```env
VITE_SUPABASE_URL=https://xxxxxxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9....
```

Aturan keamanan:
- Gunakan **anon key** saja di frontend.
- Jangan pernah menaruh **service_role key** di `.env`, kode React, atau repositori.
- Nilai `VITE_` ditanam saat build. Setelah mengubah `.env`, jalankan ulang `npm run dev` atau `npm run build`.

### 5. Jalankan ulang aplikasi

Jalankan `npm run dev` atau `npm run build`, lalu muat ulang halaman. Badge mode di bagian atas akan berubah dari **Data Lokal** menjadi **Supabase**. Jika masih lokal, periksa isi `.env` dan pastikan server dijalankan ulang.

---

## Keamanan dan aturan data

- **RLS membaca saja**: pengguna terautentikasi hanya dapat membaca data sesuai role-nya. Tidak ada kebijakan tulis langsung ke tabel.
- **Semua perubahan data lewat RPC `SECURITY DEFINER`**: fungsi memeriksa role, tahun ajaran aktif, kepemilikan kelas atau penugasan, validasi nilai 0–100, dan aturan persetujuan sebelum menulis.
- **Pimpinan** hanya mendapat akses baca, baik di UI maupun di RLS/RPC.
- **Wali kelas** hanya dapat mengajukan perubahan untuk santri di kelas yang diampu.
- **Guru** hanya dapat mengirim nilai untuk kelas dan mapel yang dipetakan.
- **NIS** dinormalisasi ke huruf kapital dan unik tanpa membedakan huruf besar/kecil.
- **Soft delete** santri memakai `deleted_at`; data enrollment, nilai, riwayat, dan audit tetap tersimpan.
- **Finalisasi tahun ajaran** ditolak bila masih ada pengajuan menunggu. Setelah ditutup, semua RPC nilai menolak perubahan.
- **Jejak audit** mencatat pelaku, waktu, data lama, data baru, hasil, dan alasan untuk perubahan nilai, data santri, akun, tahun ajaran, kelas, mapel, dan pemetaan guru.

Kumpulan RPC mencakup antara lain:

`save_grade_submission`, `admin_decide_grade_submission`, `submit_grade_change`, `admin_decide_grade_change`, `submit_santri_request`, `admin_decide_santri_request`, `admin_save_student`, `admin_delete_student`, `admin_save_class`, `admin_delete_class`, `admin_save_subject`, `admin_delete_subject`, `admin_save_teaching_assignment`, `admin_delete_teaching_assignment`, `admin_close_academic_year`, `admin_create_academic_year`, `admin_promote_students`, dan `admin_set_profile_active`.

Edge Function `admin-users` menerima aksi: `create`, `reset_password`, dan `set_active`.

---

## Impor dan ekspor data santri

- Tombol **Impor Data** menyediakan unduhan template Excel dan unggahan file CSV/XLSX.
- Kolom: `NIS`, `Nama`, `Kelas`, `Status` (`aktif`, `lulus`, `keluar`, atau `pindah`).
- Baris diperiksa sebelum diimpor: NIS ganda (di data atau di dalam file), nama kosong, kelas tidak dikenal, dan status tidak valid ditandai sebagai bermasalah. Hanya baris valid yang diimpor.
- Tombol **Excel** dan **CSV** mengekspor data santri tahun ajaran yang sedang dipilih di halaman Data Santri.

---

## Struktur folder

```text
nilai-santri/
├─ src/
│  ├─ components/       # Layout, komponen UI, tampilan ranking
│  ├─ context/          # AppContext: sesi, workspace, notifikasi, reset demo
│  ├─ lib/
│  │  ├─ api.ts             # memilih backend lokal atau Supabase
│  │  ├─ backend.ts         # antarmuka Backend bersama
│  │  ├─ backendLocal.ts    # backend demo localStorage
│  │  ├─ backendSupabase.ts # backend Supabase (RPC + select)
│  │  ├─ demoSeed.ts        # data contoh dan akun demo
│  │  ├─ ranking.ts         # ranking, rekap, aturan nilai kembar
│  │  └─ csv.ts             # template, impor, ekspor CSV/Excel
│  ├─ pages/            # halaman sesuai role
│  └─ styles.css        # desain responsif
├─ supabase/
│  ├─ schema.sql        # skema lengkap, RLS, RPC, petunjuk admin pertama
│  └─ functions/admin-users/index.ts
├─ .env.example
├─ package.json
└─ README.md
```

---

## Catatan pengujian

Alur aplikasi sudah diuji di browser memakai **mode data lokal**: login empat role, input dan persetujuan nilai, penolakan dan pengiriman ulang, perubahan nilai, permintaan santri (tambah/edit/hapus), data santri dan riwayat status, impor/ekspor, pemetaan guru, master kelas/mapel, akun pengguna, finalisasi tahun ajaran, pembuatan tahun baru, kenaikan kelas, ranking dengan nilai kembar, arsip tahun lama, audit, serta tampilan seluler.

**Belum diuji terhadap project Supabase nyata** karena kredensial Supabase belum tersedia di lingkungan pengembangan ini. Sebelum dipakai produksi, pemilik pondok perlu:
1. Membuat project Supabase dan menjalankan `supabase/schema.sql`.
2. Membuat user admin pertama dan mendaftarkan profilnya.
3. Men-deploy Edge Function `admin-users`.
4. Mengisi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` di `.env`.
5. Menguji login, RLS per role, RPC, dan Edge Function pada project tersebut.
