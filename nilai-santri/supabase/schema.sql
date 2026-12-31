-- =====================================================================
-- NILAI SANTRI — Skema Supabase lengkap
-- Jalankan SEKALI di Supabase Dashboard > SQL Editor (sebagai postgres).
-- Berisi: tabel, relasi, index, RLS 4 role, fungsi internal, dan RPC.
--
-- Setelah menjalankan file ini, buat user admin pertama lewat
-- Authentication > Users > Add user, lalu jalankan baris di bagian
-- paling bawah file ini (ganti UUID dan email).
-- =====================================================================

create extension if not exists pgcrypto;

-- =====================================================================
-- 1. TABEL
-- =====================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nama text not null check (length(btrim(nama)) > 0),
  username text not null unique,
  email text not null unique,
  role text not null check (role in ('admin', 'guru', 'wali_kelas', 'pimpinan')),
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique check (length(btrim(nama)) > 0),
  status text not null default 'aktif' check (status in ('aktif', 'ditutup')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references public.profiles(id)
);
create unique index if not exists academic_years_satu_aktif
  on public.academic_years ((status)) where status = 'aktif';

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  nama text not null check (length(btrim(nama)) > 0),
  wali_kelas_id uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (academic_year_id, nama)
);
create unique index if not exists classes_satu_wali_per_tahun
  on public.classes (academic_year_id, wali_kelas_id)
  where wali_kelas_id is not null;

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique check (kode = upper(btrim(kode)) and length(kode) > 0),
  nama text not null check (length(btrim(nama)) > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.teaching_assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  guru_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (class_id, subject_id)
);

create table if not exists public.santri (
  id uuid primary key default gen_random_uuid(),
  nis text not null check (nis = upper(btrim(nis)) and length(nis) > 0),
  nama text not null check (length(btrim(nama)) > 0),
  status text not null default 'aktif' check (status in ('aktif', 'lulus', 'keluar', 'pindah')),
  class_id uuid references public.classes(id) on delete set null,
  deleted_at timestamptz,
  deleted_by uuid references public.profiles(id),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'aktif' or class_id is not null)
);
create unique index if not exists santri_nis_unik on public.santri (upper(nis));

create table if not exists public.santri_enrollments (
  id uuid primary key default gen_random_uuid(),
  santri_id uuid not null references public.santri(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (santri_id, academic_year_id)
);
create index if not exists santri_enrollments_kelas_idx
  on public.santri_enrollments (academic_year_id, class_id);

create table if not exists public.santri_status_history (
  id uuid primary key default gen_random_uuid(),
  santri_id uuid not null references public.santri(id) on delete cascade,
  status_lama text check (status_lama is null or status_lama in ('aktif', 'lulus', 'keluar', 'pindah')),
  status_baru text not null check (status_baru in ('aktif', 'lulus', 'keluar', 'pindah')),
  catatan text,
  diubah_oleh uuid references public.profiles(id),
  diubah_pada timestamptz not null default now(),
  academic_year_id uuid references public.academic_years(id) on delete set null,
  sumber text not null default 'langsung' check (sumber in ('langsung', 'request', 'import', 'sistem'))
);
create index if not exists santri_status_history_santri_idx
  on public.santri_status_history (santri_id, diubah_pada desc);

create table if not exists public.grade_submissions (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  bulan smallint not null check (bulan between 1 and 12),
  guru_id uuid not null references public.profiles(id),
  status text not null default 'draft' check (status in ('draft', 'menunggu', 'disetujui', 'ditolak')),
  catatan text,
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  alasan_penolakan text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, subject_id, bulan)
);

create table if not exists public.grade_entries (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.grade_submissions(id) on delete cascade,
  santri_id uuid not null references public.santri(id) on delete cascade,
  nilai numeric(5, 2) not null check (nilai >= 0 and nilai <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (submission_id, santri_id)
);
create index if not exists grade_entries_submission_idx on public.grade_entries (submission_id);

create table if not exists public.grades (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  bulan smallint not null check (bulan between 1 and 12),
  santri_id uuid not null references public.santri(id) on delete cascade,
  nilai numeric(5, 2) not null check (nilai >= 0 and nilai <= 100),
  submission_id uuid references public.grade_submissions(id) on delete set null,
  diinput_oleh uuid references public.profiles(id),
  diperbarui_oleh uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (santri_id, subject_id, bulan, academic_year_id)
);
create index if not exists grades_rekap_idx
  on public.grades (academic_year_id, class_id, subject_id, bulan);
create index if not exists grades_santri_idx on public.grades (santri_id, academic_year_id);

create table if not exists public.grade_change_requests (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  bulan smallint not null check (bulan between 1 and 12),
  guru_id uuid not null references public.profiles(id),
  status text not null default 'menunggu' check (status in ('menunggu', 'disetujui', 'ditolak')),
  alasan text not null check (length(btrim(alasan)) >= 5),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  alasan_penolakan text,
  created_at timestamptz not null default now()
);
create unique index if not exists grade_change_satu_menunggu
  on public.grade_change_requests (class_id, subject_id, bulan)
  where status = 'menunggu';

create table if not exists public.grade_change_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.grade_change_requests(id) on delete cascade,
  santri_id uuid not null references public.santri(id) on delete cascade,
  nilai_lama numeric(5, 2) not null check (nilai_lama >= 0 and nilai_lama <= 100),
  nilai_baru numeric(5, 2) not null check (nilai_baru >= 0 and nilai_baru <= 100),
  unique (request_id, santri_id),
  check (nilai_lama <> nilai_baru)
);

create table if not exists public.santri_requests (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  request_type text not null check (request_type in ('tambah', 'edit', 'hapus', 'naik_kelas')),
  santri_id uuid references public.santri(id) on delete set null,
  class_id uuid not null references public.classes(id) on delete cascade,
  diajukan_oleh uuid not null references public.profiles(id),
  status text not null default 'menunggu' check (status in ('menunggu', 'disetujui', 'ditolak')),
  payload jsonb not null default '{}'::jsonb,
  data_lama jsonb,
  alasan text,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  alasan_penolakan text
);
create index if not exists santri_requests_status_idx on public.santri_requests (status, submitted_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_nama text not null,
  actor_role text,
  aksi text not null,
  entitas text not null,
  entitas_id uuid,
  santri_id uuid,
  academic_year_id uuid,
  ringkasan text not null,
  data_lama jsonb,
  data_baru jsonb,
  hasil text not null,
  keterangan text
);
create index if not exists audit_logs_waktu_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_santri_idx on public.audit_logs (santri_id);

-- =====================================================================
-- 2. TRIGGER updated_at
-- =====================================================================

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists santri_updated_at on public.santri;
create trigger santri_updated_at before update on public.santri
  for each row execute function public.set_updated_at();
drop trigger if exists grade_submissions_updated_at on public.grade_submissions;
create trigger grade_submissions_updated_at before update on public.grade_submissions
  for each row execute function public.set_updated_at();
drop trigger if exists grade_entries_updated_at on public.grade_entries;
create trigger grade_entries_updated_at before update on public.grade_entries
  for each row execute function public.set_updated_at();
drop trigger if exists grades_updated_at on public.grades;
create trigger grades_updated_at before update on public.grades
  for each row execute function public.set_updated_at();

-- =====================================================================
-- 3. FUNGSI INTERNAL (tidak dipanggil langsung dari frontend)
-- =====================================================================

create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = public as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.aktif = true;
$$;

create or replace function public.assert_role(p_roles text[])
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_role text := public.current_user_role();
begin
  if v_role is null or not (v_role = any(p_roles)) then
    raise exception 'Akses ditolak: peran Anda tidak diizinkan untuk tindakan ini.' using errcode = '42501';
  end if;
  return v_role;
end;
$$;

create or replace function public.assert_active_year(p_year uuid)
returns public.academic_years language plpgsql stable security definer set search_path = public as $$
declare
  v_year public.academic_years%rowtype;
begin
  select * into v_year from public.academic_years where id = p_year;
  if not found then
    raise exception 'Tahun ajaran tidak ditemukan.';
  end if;
  if v_year.status <> 'aktif' then
    raise exception 'Tahun ajaran % sudah ditutup. Nilai dan data tidak dapat diubah lagi.', v_year.nama;
  end if;
  return v_year;
end;
$$;

create or replace function public.santri_snapshot_json(p_santri_id uuid, p_year uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id,
    'nis', s.nis,
    'nama', s.nama,
    'kelas', coalesce(c.nama, c2.nama),
    'status', s.status
  )
  from public.santri s
  left join public.santri_enrollments e
    on e.santri_id = s.id and e.academic_year_id = p_year
  left join public.classes c on c.id = e.class_id
  left join public.classes c2 on c2.id = s.class_id
  where s.id = p_santri_id;
$$;

create or replace function public.audit_write(
  p_aksi text,
  p_entitas text,
  p_entitas_id uuid,
  p_santri_id uuid,
  p_academic_year_id uuid,
  p_ringkasan text,
  p_data_lama jsonb,
  p_data_baru jsonb,
  p_hasil text,
  p_keterangan text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_nama text;
  v_role text;
begin
  select nama, role into v_nama, v_role from public.profiles where id = auth.uid();
  insert into public.audit_logs (
    actor_id, actor_nama, actor_role, aksi, entitas, entitas_id, santri_id,
    academic_year_id, ringkasan, data_lama, data_baru, hasil, keterangan
  ) values (
    auth.uid(), coalesce(v_nama, 'Sistem'), v_role, p_aksi, p_entitas, p_entitas_id, p_santri_id,
    p_academic_year_id, p_ringkasan, p_data_lama, p_data_baru, p_hasil, p_keterangan
  );
end;
$$;

-- =====================================================================
-- 4. RPC — TAHUN AJARAN
-- =====================================================================

create or replace function public.admin_create_academic_year(p_nama text, p_copy_from uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_nama text := btrim(coalesce(p_nama, ''));
  v_jumlah integer := 0;
begin
  perform public.assert_role(array['admin']);
  if v_nama = '' then
    raise exception 'Nama tahun ajaran wajib diisi.';
  end if;
  if exists (select 1 from public.academic_years where lower(nama) = lower(v_nama)) then
    raise exception 'Tahun ajaran % sudah ada.', v_nama;
  end if;
  if exists (select 1 from public.academic_years where status = 'aktif') then
    raise exception 'Tutup/finalisasi tahun ajaran aktif terlebih dahulu sebelum membuat tahun ajaran baru.';
  end if;

  insert into public.academic_years (nama, status, created_by)
  values (v_nama, 'aktif', auth.uid()) returning id into v_id;

  if p_copy_from is not null and exists (select 1 from public.academic_years where id = p_copy_from) then
    insert into public.classes (academic_year_id, nama, wali_kelas_id)
    select v_id, c.nama, null from public.classes c where c.academic_year_id = p_copy_from;
    get diagnostics v_jumlah = row_count;
  end if;

  perform public.audit_write(
    'tahun_ajaran.dibuat', 'tahun_ajaran', v_id, null, v_id,
    format('Membuat tahun ajaran %s%s', v_nama, case when v_jumlah > 0 then format(' dan menyalin %s kelas', v_jumlah) else '' end),
    null,
    jsonb_build_object('nama', v_nama, 'status', 'aktif', 'kelas_disalin', v_jumlah),
    'selesai', null
  );
  return v_id;
end;
$$;

create or replace function public.admin_close_academic_year(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_year public.academic_years%rowtype;
  v_nilai integer;
  v_perubahan integer;
  v_santri integer;
  v_total integer;
begin
  perform public.assert_role(array['admin']);
  select * into v_year from public.academic_years where id = p_id for update;
  if not found then raise exception 'Tahun ajaran tidak ditemukan.'; end if;
  if v_year.status <> 'aktif' then raise exception 'Tahun ajaran % sudah ditutup.', v_year.nama; end if;

  select count(*) into v_nilai from public.grade_submissions where academic_year_id = p_id and status = 'menunggu';
  select count(*) into v_perubahan from public.grade_change_requests where academic_year_id = p_id and status = 'menunggu';
  select count(*) into v_santri from public.santri_requests where academic_year_id = p_id and status = 'menunggu';
  v_total := v_nilai + v_perubahan + v_santri;
  if v_total > 0 then
    raise exception 'Masih ada % pengajuan menunggu (% nilai, % perubahan nilai, % permintaan santri). Setujui atau tolak semuanya sebelum menutup tahun ajaran.', v_total, v_nilai, v_perubahan, v_santri;
  end if;

  update public.academic_years set status = 'ditutup', closed_at = now(), closed_by = auth.uid() where id = p_id;
  perform public.audit_write(
    'tahun_ajaran.ditutup', 'tahun_ajaran', p_id, null, p_id,
    format('Menutup dan memfinalisasi tahun ajaran %s', v_year.nama),
    jsonb_build_object('status', 'aktif'),
    jsonb_build_object('status', 'ditutup', 'ditutup_pada', now()),
    'selesai', null
  );
end;
$$;

-- =====================================================================
-- 5. RPC — KELAS, MAPEL, PEMETAAN
-- =====================================================================

create or replace function public.admin_save_class(
  p_id uuid, p_academic_year_id uuid, p_nama text, p_wali_kelas_id uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := p_id;
  v_kelas public.classes%rowtype;
  v_nama text := btrim(coalesce(p_nama, ''));
  v_wali public.profiles%rowtype;
  v_bentrok text;
  v_lama jsonb;
begin
  perform public.assert_role(array['admin']);
  perform public.assert_active_year(p_academic_year_id);
  if v_nama = '' then raise exception 'Nama kelas wajib diisi.'; end if;
  if exists (
    select 1 from public.classes c
    where c.academic_year_id = p_academic_year_id and lower(c.nama) = lower(v_nama) and c.id is distinct from p_id
  ) then
    raise exception 'Kelas % sudah ada di tahun ajaran ini.', v_nama;
  end if;

  if p_wali_kelas_id is not null then
    select * into v_wali from public.profiles where id = p_wali_kelas_id and role = 'wali_kelas' and aktif = true;
    if not found then raise exception 'Wali kelas yang dipilih tidak valid atau tidak aktif.'; end if;
    select c.nama into v_bentrok from public.classes c
      where c.academic_year_id = p_academic_year_id and c.wali_kelas_id = p_wali_kelas_id and c.id is distinct from p_id
      limit 1;
    if v_bentrok is not null then
      raise exception '% sudah menjadi wali kelas % di tahun ajaran ini.', v_wali.nama, v_bentrok;
    end if;
  end if;

  if p_id is not null then
    select * into v_kelas from public.classes where id = p_id for update;
    if not found then raise exception 'Kelas tidak ditemukan.'; end if;
    if v_kelas.academic_year_id <> p_academic_year_id then raise exception 'Tahun ajaran kelas tidak boleh dipindahkan.'; end if;
    v_lama := jsonb_build_object(
      'nama', v_kelas.nama,
      'wali_kelas_id', v_kelas.wali_kelas_id,
      'wali', (select nama from public.profiles where id = v_kelas.wali_kelas_id)
    );
    update public.classes set nama = v_nama, wali_kelas_id = p_wali_kelas_id where id = p_id;
    perform public.audit_write(
      'kelas.diubah', 'kelas', p_id, null, p_academic_year_id,
      format('Mengubah kelas %s menjadi %s%s', v_kelas.nama, v_nama,
        case when p_wali_kelas_id is not null then format(', wali kelas %s', (select nama from public.profiles where id = p_wali_kelas_id)) else '' end),
      v_lama,
      jsonb_build_object('nama', v_nama, 'wali_kelas_id', p_wali_kelas_id, 'wali', (select nama from public.profiles where id = p_wali_kelas_id)),
      'selesai', null
    );
  else
    insert into public.classes (academic_year_id, nama, wali_kelas_id)
    values (p_academic_year_id, v_nama, p_wali_kelas_id) returning id into v_id;
    perform public.audit_write(
      'kelas.ditambah', 'kelas', v_id, null, p_academic_year_id,
      format('Menambah kelas %s%s', v_nama,
        case when p_wali_kelas_id is not null then format(' dengan wali %s', (select nama from public.profiles where id = p_wali_kelas_id)) else '' end),
      null,
      jsonb_build_object('nama', v_nama, 'wali', (select nama from public.profiles where id = p_wali_kelas_id)),
      'selesai', null
    );
  end if;
  return v_id;
end;
$$;

create or replace function public.admin_delete_class(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_kelas public.classes%rowtype;
  v_jumlah integer;
begin
  perform public.assert_role(array['admin']);
  select * into v_kelas from public.classes where id = p_id for update;
  if not found then raise exception 'Kelas tidak ditemukan.'; end if;
  perform public.assert_active_year(v_kelas.academic_year_id);
  select count(*) into v_jumlah from public.santri_enrollments where class_id = p_id;
  if v_jumlah > 0 then
    raise exception 'Kelas % masih memiliki % data santri. Pindahkan santri terlebih dahulu.', v_kelas.nama, v_jumlah;
  end if;
  delete from public.teaching_assignments where class_id = p_id;
  delete from public.classes where id = p_id;
  perform public.audit_write(
    'kelas.dihapus', 'kelas', p_id, null, v_kelas.academic_year_id,
    format('Menghapus kelas %s', v_kelas.nama),
    jsonb_build_object('nama', v_kelas.nama, 'wali', (select nama from public.profiles where id = v_kelas.wali_kelas_id)),
    null, 'selesai', null
  );
end;
$$;

create or replace function public.admin_save_subject(p_id uuid, p_kode text, p_nama text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := p_id;
  v_kode text := upper(btrim(coalesce(p_kode, '')));
  v_nama text := btrim(coalesce(p_nama, ''));
  v_mapel public.subjects%rowtype;
begin
  perform public.assert_role(array['admin']);
  if v_kode = '' then raise exception 'Kode mapel wajib diisi.'; end if;
  if v_nama = '' then raise exception 'Nama mapel wajib diisi.'; end if;
  if exists (select 1 from public.subjects where kode = v_kode and id is distinct from p_id) then
    raise exception 'Kode mapel % sudah digunakan.', v_kode;
  end if;
  if p_id is not null then
    select * into v_mapel from public.subjects where id = p_id for update;
    if not found then raise exception 'Mata pelajaran tidak ditemukan.'; end if;
    update public.subjects set kode = v_kode, nama = v_nama where id = p_id;
    perform public.audit_write(
      'mapel.diubah', 'mapel', p_id, null, null,
      format('Mengubah mata pelajaran %s — %s menjadi %s — %s', v_mapel.kode, v_mapel.nama, v_kode, v_nama),
      jsonb_build_object('kode', v_mapel.kode, 'nama', v_mapel.nama),
      jsonb_build_object('kode', v_kode, 'nama', v_nama), 'selesai', null
    );
  else
    insert into public.subjects (kode, nama) values (v_kode, v_nama) returning id into v_id;
    perform public.audit_write(
      'mapel.ditambah', 'mapel', v_id, null, null,
      format('Menambah mata pelajaran %s — %s', v_kode, v_nama),
      null, jsonb_build_object('kode', v_kode, 'nama', v_nama), 'selesai', null
    );
  end if;
  return v_id;
end;
$$;

create or replace function public.admin_delete_subject(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_mapel public.subjects%rowtype;
begin
  perform public.assert_role(array['admin']);
  select * into v_mapel from public.subjects where id = p_id for update;
  if not found then raise exception 'Mata pelajaran tidak ditemukan.'; end if;
  if exists (select 1 from public.teaching_assignments where subject_id = p_id)
     or exists (select 1 from public.grade_submissions where subject_id = p_id)
     or exists (select 1 from public.grades where subject_id = p_id)
     or exists (select 1 from public.grade_change_requests where subject_id = p_id) then
    raise exception 'Mapel % sudah dipakai pada pemetaan atau nilai. Hapus pemetaan dan pastikan tidak ada nilai yang memakainya.', v_mapel.nama;
  end if;
  delete from public.subjects where id = p_id;
  perform public.audit_write(
    'mapel.dihapus', 'mapel', p_id, null, null,
    format('Menghapus mata pelajaran %s — %s', v_mapel.kode, v_mapel.nama),
    jsonb_build_object('kode', v_mapel.kode, 'nama', v_mapel.nama), null, 'selesai', null
  );
end;
$$;

create or replace function public.admin_save_teaching_assignment(p_class_id uuid, p_subject_id uuid, p_guru_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_kelas public.classes%rowtype;
  v_mapel public.subjects%rowtype;
  v_guru public.profiles%rowtype;
  v_id uuid;
  v_bentrok uuid;
begin
  perform public.assert_role(array['admin']);
  select * into v_kelas from public.classes where id = p_class_id;
  if not found then raise exception 'Kelas tidak ditemukan.'; end if;
  perform public.assert_active_year(v_kelas.academic_year_id);
  select * into v_mapel from public.subjects where id = p_subject_id;
  if not found then raise exception 'Mata pelajaran tidak ditemukan.'; end if;
  select * into v_guru from public.profiles where id = p_guru_id and role = 'guru' and aktif = true;
  if not found then raise exception 'Akun guru tidak valid atau tidak aktif.'; end if;
  select id into v_bentrok from public.teaching_assignments where class_id = p_class_id and subject_id = p_subject_id;
  if v_bentrok is not null then
    raise exception '% di kelas % sudah dipetakan ke guru lain. Hapus pemetaan lama sebelum menggantinya.', v_mapel.nama, v_kelas.nama;
  end if;
  insert into public.teaching_assignments (class_id, subject_id, guru_id)
  values (p_class_id, p_subject_id, p_guru_id) returning id into v_id;
  perform public.audit_write(
    'pemetaan.ditambah', 'pemetaan', v_id, null, v_kelas.academic_year_id,
    format('Memetakan %s mengajar %s di kelas %s', v_guru.nama, v_mapel.nama, v_kelas.nama),
    null, jsonb_build_object('guru', v_guru.nama, 'mapel', v_mapel.nama, 'kelas', v_kelas.nama), 'selesai', null
  );
  return v_id;
end;
$$;

create or replace function public.admin_delete_teaching_assignment(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ta public.teaching_assignments%rowtype;
  v_kelas public.classes%rowtype;
  v_guru public.profiles%rowtype;
  v_mapel public.subjects%rowtype;
begin
  perform public.assert_role(array['admin']);
  select * into v_ta from public.teaching_assignments where id = p_id for update;
  if not found then raise exception 'Pemetaan tidak ditemukan.'; end if;
  select * into v_kelas from public.classes where id = v_ta.class_id;
  if found then perform public.assert_active_year(v_kelas.academic_year_id); end if;
  if exists (select 1 from public.grade_submissions where class_id = v_ta.class_id and subject_id = v_ta.subject_id)
     or exists (select 1 from public.grades where class_id = v_ta.class_id and subject_id = v_ta.subject_id)
     or exists (select 1 from public.grade_change_requests where class_id = v_ta.class_id and subject_id = v_ta.subject_id) then
    raise exception 'Pemetaan tidak dapat dihapus karena sudah ada pengajuan atau nilai untuk kelas dan mapel ini.';
  end if;
  select * into v_guru from public.profiles where id = v_ta.guru_id;
  select * into v_mapel from public.subjects where id = v_ta.subject_id;
  delete from public.teaching_assignments where id = p_id;
  perform public.audit_write(
    'pemetaan.dihapus', 'pemetaan', p_id, null, v_kelas.academic_year_id,
    format('Menghapus pemetaan %s — %s kelas %s', v_guru.nama, v_mapel.nama, v_kelas.nama),
    jsonb_build_object('guru', v_guru.nama, 'mapel', v_mapel.nama, 'kelas', v_kelas.nama),
    null, 'selesai', null
  );
end;
$$;

-- =====================================================================
-- 6. RPC — NILAI (GURU)
-- =====================================================================

create or replace function public.save_grade_submission(
  p_year uuid, p_class uuid, p_subject uuid, p_bulan smallint, p_entries jsonb, p_mode text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_kelas public.classes%rowtype;
  v_mapel public.subjects%rowtype;
  v_sub public.grade_submissions%rowtype;
  v_id uuid;
  v_entries jsonb := coalesce(p_entries, '[]'::jsonb);
  v_old jsonb;
  v_new jsonb;
  v_status text;
  v_count integer;
  v_jumlah_aktif integer;
  v_ada boolean := false;
begin
  perform public.assert_role(array['guru']);
  if p_mode not in ('draft', 'kirim') then raise exception 'Mode pengajuan tidak dikenal.'; end if;
  if p_bulan is null or p_bulan < 1 or p_bulan > 12 then raise exception 'Bulan tidak valid.'; end if;
  if jsonb_typeof(v_entries) <> 'array' then raise exception 'Format rincian nilai tidak valid.'; end if;

  select * into v_kelas from public.classes where id = p_class;
  if not found or v_kelas.academic_year_id <> p_year then raise exception 'Kelas tidak ditemukan pada tahun ajaran ini.'; end if;
  perform public.assert_active_year(p_year);
  select * into v_mapel from public.subjects where id = p_subject;
  if not found then raise exception 'Mata pelajaran tidak ditemukan.'; end if;
  if not exists (
    select 1 from public.teaching_assignments
    where class_id = p_class and subject_id = p_subject and guru_id = auth.uid()
  ) then
    raise exception 'Akses ditolak: Anda tidak mengajar mata pelajaran ini di kelas tersebut.';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_entries) e
    group by e->>'santri_id' having count(*) > 1
  ) then
    raise exception 'Santri yang sama muncul lebih dari satu kali.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_entries) e
    where coalesce(e->>'nilai', '') !~ '^[0-9]+(\.[0-9]+)?$'
       or (e->>'nilai')::numeric > 100
  ) then
    raise exception 'Nilai harus berupa angka 0 sampai 100.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_entries) e
    where not exists (
      select 1 from public.santri_enrollments se
      join public.santri s on s.id = se.santri_id
      where se.academic_year_id = p_year and se.class_id = p_class
        and se.santri_id::text = e->>'santri_id'
        and s.status = 'aktif' and s.deleted_at is null
    )
  ) then
    raise exception 'Ada santri yang tidak terdaftar aktif di kelas ini.';
  end if;

  select count(*) into v_jumlah_aktif
  from public.santri_enrollments se join public.santri s on s.id = se.santri_id
  where se.academic_year_id = p_year and se.class_id = p_class and s.status = 'aktif' and s.deleted_at is null;

  if p_mode = 'kirim' then
    if v_jumlah_aktif = 0 then raise exception 'Belum ada santri aktif di kelas ini.'; end if;
    if jsonb_array_length(v_entries) < v_jumlah_aktif then
      raise exception 'Masih ada % santri yang belum diisi nilainya. Lengkapi semua nilai sebelum mengirim.', v_jumlah_aktif - jsonb_array_length(v_entries);
    end if;
  end if;

  select * into v_sub from public.grade_submissions
    where class_id = p_class and subject_id = p_subject and bulan = p_bulan for update;
  v_ada := found;

  if v_ada and v_sub.status in ('disetujui', 'menunggu') then
    if v_sub.status = 'disetujui' then
      raise exception 'Nilai untuk mapel dan bulan ini sudah disetujui. Gunakan fitur Perubahan Nilai.';
    else
      raise exception 'Pengajuan untuk mapel dan bulan ini sedang menunggu persetujuan admin.';
    end if;
  end if;

  if v_ada then
    select coalesce(jsonb_agg(jsonb_build_object('santri_id', ge.santri_id, 'nama', s.nama, 'nilai', ge.nilai) order by s.nama), '[]'::jsonb)
      into v_old
    from public.grade_entries ge left join public.santri s on s.id = ge.santri_id
    where ge.submission_id = v_sub.id;
  end if;

  v_status := case when p_mode = 'kirim' then 'menunggu' else 'draft' end;

  if not v_ada then
    insert into public.grade_submissions (academic_year_id, class_id, subject_id, bulan, guru_id, status, submitted_at)
    values (p_year, p_class, p_subject, p_bulan, auth.uid(), v_status, case when p_mode = 'kirim' then now() else null end)
    returning id into v_id;
  else
    v_id := v_sub.id;
    update public.grade_submissions
      set guru_id = auth.uid(), status = v_status,
          submitted_at = case when p_mode = 'kirim' then now() else null end,
          reviewed_by = null, reviewed_at = null, alasan_penolakan = null, updated_at = now()
      where id = v_id;
  end if;

  delete from public.grade_entries where submission_id = v_id;
  insert into public.grade_entries (submission_id, santri_id, nilai)
  select v_id, (e->>'santri_id')::uuid, round((e->>'nilai')::numeric, 2)
  from jsonb_array_elements(v_entries) e;

  select coalesce(jsonb_agg(jsonb_build_object('santri_id', ge.santri_id, 'nama', s.nama, 'nilai', ge.nilai) order by s.nama), '[]'::jsonb)
    into v_new
  from public.grade_entries ge left join public.santri s on s.id = ge.santri_id
  where ge.submission_id = v_id;

  perform public.audit_write(
    case when p_mode = 'kirim' then 'nilai.diajukan' else 'nilai.draf_disimpan' end,
    'nilai', v_id, null, p_year,
    format('%s nilai %s kelas %s bulan %s',
      case when p_mode = 'kirim' then 'Mengajukan' else 'Menyimpan draf' end,
      v_mapel.nama, v_kelas.nama, p_bulan),
    case when v_old is not null then v_old else null end,
    jsonb_build_object('status', v_status, 'status_sebelumnya', case when v_ada then v_sub.status else null end, 'entries', v_new),
    case when p_mode = 'kirim' then 'menunggu' else 'draft' end,
    null
  );

  select count(*) into v_count from public.grade_entries where submission_id = v_id;
  return v_id;
end;
$$;

create or replace function public.submit_grade_change(
  p_year uuid, p_class uuid, p_subject uuid, p_bulan smallint, p_alasan text, p_items jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_kelas public.classes%rowtype;
  v_mapel public.subjects%rowtype;
  v_alasan text := btrim(coalesce(p_alasan, ''));
  v_items jsonb := coalesce(p_items, '[]'::jsonb);
  v_req uuid := gen_random_uuid();
  v_item jsonb;
  v_sid uuid;
  v_lama numeric(5, 2);
  v_baru numeric(5, 2);
  v_current numeric(5, 2);
  v_old jsonb;
  v_new jsonb;
begin
  perform public.assert_role(array['guru']);
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'Tidak ada nilai yang diubah.';
  end if;
  if length(v_alasan) < 5 then raise exception 'Alasan perubahan wajib diisi (minimal 5 karakter).'; end if;
  if p_bulan is null or p_bulan < 1 or p_bulan > 12 then raise exception 'Bulan tidak valid.'; end if;

  select * into v_kelas from public.classes where id = p_class;
  if not found or v_kelas.academic_year_id <> p_year then raise exception 'Kelas tidak ditemukan pada tahun ajaran ini.'; end if;
  perform public.assert_active_year(p_year);
  select * into v_mapel from public.subjects where id = p_subject;
  if not found then raise exception 'Mata pelajaran tidak ditemukan.'; end if;
  if not exists (
    select 1 from public.teaching_assignments where class_id = p_class and subject_id = p_subject and guru_id = auth.uid()
  ) then
    raise exception 'Akses ditolak: Anda tidak mengajar mata pelajaran ini di kelas tersebut.';
  end if;
  if exists (
    select 1 from public.grade_change_requests
    where class_id = p_class and subject_id = p_subject and bulan = p_bulan and status = 'menunggu'
  ) then
    raise exception 'Masih ada pengajuan perubahan yang menunggu untuk mapel dan bulan ini.';
  end if;

  insert into public.grade_change_requests (id, academic_year_id, class_id, subject_id, bulan, guru_id, alasan)
  values (v_req, p_year, p_class, p_subject, p_bulan, auth.uid(), v_alasan);

  for v_item in select value from jsonb_array_elements(v_items) loop
    if coalesce(v_item->>'nilai_lama', '') !~ '^[0-9]+(\.[0-9]+)?$'
       or coalesce(v_item->>'nilai_baru', '') !~ '^[0-9]+(\.[0-9]+)?$' then
      raise exception 'Nilai harus berupa angka 0 sampai 100.';
    end if;
    v_lama := round((v_item->>'nilai_lama')::numeric, 2);
    v_baru := round((v_item->>'nilai_baru')::numeric, 2);
    if v_baru < 0 or v_baru > 100 or v_lama < 0 or v_lama > 100 then
      raise exception 'Nilai harus berupa angka 0 sampai 100.';
    end if;
    begin
      v_sid := (v_item->>'santri_id')::uuid;
    exception when others then
      raise exception 'Data santri pada rincian perubahan tidak valid.';
    end;
    if exists (select 1 from public.grade_change_items where request_id = v_req and santri_id = v_sid) then
      raise exception 'Santri yang sama muncul lebih dari satu kali.';
    end if;
    select nilai into v_current from public.grades
      where academic_year_id = p_year and class_id = p_class and subject_id = p_subject and bulan = p_bulan and santri_id = v_sid
      for update;
    if not found then
      raise exception 'Ada santri yang belum memiliki nilai disetujui untuk mapel dan bulan ini.';
    end if;
    if v_current <> v_lama then
      raise exception 'Nilai lama % tidak sesuai dengan data terbaru. Muat ulang halaman.', (select nama from public.santri where id = v_sid);
    end if;
    if v_current = v_baru then
      raise exception 'Nilai baru % sama dengan nilai lama.', (select nama from public.santri where id = v_sid);
    end if;
    insert into public.grade_change_items (request_id, santri_id, nilai_lama, nilai_baru)
    values (v_req, v_sid, v_lama, v_baru);
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('santri_id', i.santri_id, 'nama', s.nama, 'nilai', i.nilai_lama) order by s.nama), '[]'::jsonb)
    into v_old
  from public.grade_change_items i join public.santri s on s.id = i.santri_id where i.request_id = v_req;
  select coalesce(jsonb_agg(jsonb_build_object('santri_id', i.santri_id, 'nama', s.nama, 'nilai', i.nilai_baru) order by s.nama), '[]'::jsonb)
    into v_new
  from public.grade_change_items i join public.santri s on s.id = i.santri_id where i.request_id = v_req;

  perform public.audit_write(
    'nilai.perubahan_diajukan', 'nilai', v_req, null, p_year,
    format('Mengajukan perubahan nilai %s kelas %s bulan %s (%s santri)', v_mapel.nama, v_kelas.nama, p_bulan, jsonb_array_length(v_items)),
    jsonb_build_object('items', v_old), jsonb_build_object('items', v_new), 'menunggu', v_alasan
  );
  return v_req;
end;
$$;

-- =====================================================================
-- 7. RPC — APPROVAL NILAI (ADMIN)
-- =====================================================================

create or replace function public.admin_decide_grade_submission(p_id uuid, p_decision text, p_alasan text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_sub public.grade_submissions%rowtype;
  v_kelas text;
  v_mapel text;
  v_entries jsonb;
  v_catatan text := btrim(coalesce(p_alasan, ''));
begin
  perform public.assert_role(array['admin']);
  if p_decision not in ('setujui', 'tolak') then raise exception 'Keputusan tidak dikenal.'; end if;
  select * into v_sub from public.grade_submissions where id = p_id for update;
  if not found then raise exception 'Pengajuan nilai tidak ditemukan.'; end if;
  perform public.assert_active_year(v_sub.academic_year_id);
  if v_sub.status <> 'menunggu' then raise exception 'Pengajuan ini sudah diproses.'; end if;
  select nama into v_kelas from public.classes where id = v_sub.class_id;
  select nama into v_mapel from public.subjects where id = v_sub.subject_id;

  select coalesce(jsonb_agg(jsonb_build_object('santri_id', ge.santri_id, 'nama', s.nama, 'nilai', ge.nilai) order by s.nama), '[]'::jsonb)
    into v_entries
  from public.grade_entries ge left join public.santri s on s.id = ge.santri_id
  where ge.submission_id = v_sub.id;

  if p_decision = 'tolak' then
    if length(v_catatan) < 3 then raise exception 'Alasan penolakan wajib diisi.'; end if;
    update public.grade_submissions
      set status = 'ditolak', reviewed_by = auth.uid(), reviewed_at = now(),
          alasan_penolakan = v_catatan, updated_at = now()
      where id = p_id;
    perform public.audit_write(
      'nilai.ditolak', 'nilai', p_id, null, v_sub.academic_year_id,
      format('Menolak nilai %s kelas %s bulan %s', v_mapel, v_kelas, v_sub.bulan),
      jsonb_build_object('status', 'menunggu', 'entries', v_entries),
      jsonb_build_object('status', 'ditolak'), 'ditolak', v_catatan
    );
  else
    if jsonb_array_length(v_entries) = 0 then raise exception 'Pengajuan tidak memiliki rincian nilai.'; end if;
    update public.grade_submissions
      set status = 'disetujui', reviewed_by = auth.uid(), reviewed_at = now(),
          alasan_penolakan = null, updated_at = now()
      where id = p_id;
    insert into public.grades (academic_year_id, class_id, subject_id, bulan, santri_id, nilai, submission_id, diinput_oleh)
    select v_sub.academic_year_id, v_sub.class_id, v_sub.subject_id, v_sub.bulan, ge.santri_id, ge.nilai, v_sub.id, v_sub.guru_id
    from public.grade_entries ge where ge.submission_id = v_sub.id
    on conflict (santri_id, subject_id, bulan, academic_year_id) do update
      set nilai = excluded.nilai, class_id = excluded.class_id, submission_id = excluded.submission_id,
          diinput_oleh = excluded.diinput_oleh, updated_at = now();
    perform public.audit_write(
      'nilai.disetujui', 'nilai', p_id, null, v_sub.academic_year_id,
      format('Menyetujui nilai %s kelas %s bulan %s', v_mapel, v_kelas, v_sub.bulan),
      jsonb_build_object('status', 'menunggu', 'entries', v_entries),
      jsonb_build_object('status', 'disetujui', 'entries', v_entries), 'disetujui', null
    );
  end if;
end;
$$;

create or replace function public.admin_decide_grade_change(p_id uuid, p_decision text, p_alasan text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_req public.grade_change_requests%rowtype;
  v_kelas text;
  v_mapel text;
  v_catatan text := btrim(coalesce(p_alasan, ''));
  v_item public.grade_change_items%rowtype;
  v_grade public.grades%rowtype;
  v_nama text;
  v_old jsonb;
  v_new jsonb;
begin
  perform public.assert_role(array['admin']);
  if p_decision not in ('setujui', 'tolak') then raise exception 'Keputusan tidak dikenal.'; end if;
  select * into v_req from public.grade_change_requests where id = p_id for update;
  if not found then raise exception 'Pengajuan perubahan nilai tidak ditemukan.'; end if;
  perform public.assert_active_year(v_req.academic_year_id);
  if v_req.status <> 'menunggu' then raise exception 'Pengajuan ini sudah diproses.'; end if;
  select nama into v_kelas from public.classes where id = v_req.class_id;
  select nama into v_mapel from public.subjects where id = v_req.subject_id;

  select coalesce(jsonb_agg(jsonb_build_object('santri_id', i.santri_id, 'nama', s.nama, 'nilai', i.nilai_lama) order by s.nama), '[]'::jsonb)
    into v_old from public.grade_change_items i join public.santri s on s.id = i.santri_id where i.request_id = p_id;
  select coalesce(jsonb_agg(jsonb_build_object('santri_id', i.santri_id, 'nama', s.nama, 'nilai', i.nilai_baru) order by s.nama), '[]'::jsonb)
    into v_new from public.grade_change_items i join public.santri s on s.id = i.santri_id where i.request_id = p_id;

  if p_decision = 'tolak' then
    if length(v_catatan) < 3 then raise exception 'Alasan penolakan wajib diisi.'; end if;
    update public.grade_change_requests
      set status = 'ditolak', reviewed_by = auth.uid(), reviewed_at = now(), alasan_penolakan = v_catatan
      where id = p_id;
    perform public.audit_write(
      'nilai.perubahan_ditolak', 'nilai', p_id, null, v_req.academic_year_id,
      format('Menolak perubahan nilai %s kelas %s bulan %s', v_mapel, v_kelas, v_req.bulan),
      jsonb_build_object('items', v_old), jsonb_build_object('items', v_new), 'ditolak', v_catatan
    );
  else
    for v_item in select * from public.grade_change_items where request_id = p_id loop
      select * into v_grade from public.grades
        where academic_year_id = v_req.academic_year_id and class_id = v_req.class_id
          and subject_id = v_req.subject_id and bulan = v_req.bulan and santri_id = v_item.santri_id
        for update;
      if not found then
        raise exception 'Nilai seorang santri tidak ditemukan. Data mungkin sudah berubah.';
      end if;
      if v_grade.nilai <> v_item.nilai_lama then
        select nama into v_nama from public.santri where id = v_item.santri_id;
        raise exception 'Nilai % sudah berubah sejak pengajuan dibuat. Tolak pengajuan ini.', v_nama;
      end if;
      update public.grades
        set nilai = v_item.nilai_baru, diperbarui_oleh = auth.uid(), updated_at = now()
        where id = v_grade.id;
    end loop;
    update public.grade_change_requests
      set status = 'disetujui', reviewed_by = auth.uid(), reviewed_at = now(), alasan_penolakan = null
      where id = p_id;
    perform public.audit_write(
      'nilai.perubahan_disetujui', 'nilai', p_id, null, v_req.academic_year_id,
      format('Menyetujui perubahan nilai %s kelas %s bulan %s (%s santri)', v_mapel, v_kelas, v_req.bulan,
        (select count(*) from public.grade_change_items where request_id = p_id)),
      jsonb_build_object('items', v_old), jsonb_build_object('items', v_new), 'disetujui', v_req.alasan
    );
  end if;
end;
$$;

-- =====================================================================
-- 8. RPC — SANTRI (ADMIN, IMPORT, KENAIKAN KELAS)
-- =====================================================================

create or replace function public.admin_save_santri(
  p_id uuid, p_nis text, p_nama text, p_class_id uuid, p_status text, p_catatan text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := p_id;
  v_kelas public.classes%rowtype;
  v_santri public.santri%rowtype;
  v_nis text := upper(btrim(coalesce(p_nis, '')));
  v_nama text := btrim(coalesce(p_nama, ''));
  v_catatan text := btrim(coalesce(p_catatan, ''));
  v_lama jsonb;
begin
  perform public.assert_role(array['admin']);
  if p_status not in ('aktif', 'lulus', 'keluar', 'pindah') then raise exception 'Status santri tidak dikenal.'; end if;
  select * into v_kelas from public.classes where id = p_class_id;
  if not found then raise exception 'Kelas wajib dipilih.'; end if;
  perform public.assert_active_year(v_kelas.academic_year_id);
  if v_nis = '' then raise exception 'NIS wajib diisi.'; end if;
  if v_nama = '' then raise exception 'Nama santri wajib diisi.'; end if;
  if exists (select 1 from public.santri where upper(nis) = v_nis and id is distinct from p_id) then
    raise exception 'NIS % sudah terdaftar. NIS tidak boleh dobel.', v_nis;
  end if;

  if p_id is not null then
    select * into v_santri from public.santri where id = p_id for update;
    if not found or v_santri.deleted_at is not null then raise exception 'Santri tidak ditemukan.'; end if;
    if p_status <> v_santri.status and v_catatan = '' then raise exception 'Catatan wajib diisi saat mengubah status santri.'; end if;
    v_lama := public.santri_snapshot_json(v_santri.id, v_kelas.academic_year_id);
    update public.santri
      set nis = v_nis, nama = v_nama, status = p_status, class_id = p_class_id, updated_by = auth.uid()
      where id = p_id;
    insert into public.santri_enrollments (santri_id, academic_year_id, class_id)
    values (p_id, v_kelas.academic_year_id, p_class_id)
    on conflict (santri_id, academic_year_id) do update set class_id = excluded.class_id;
    if p_status <> v_santri.status then
      insert into public.santri_status_history (santri_id, status_lama, status_baru, catatan, diubah_oleh, academic_year_id, sumber)
      values (p_id, v_santri.status, p_status, v_catatan, auth.uid(), v_kelas.academic_year_id, 'langsung');
    end if;
    perform public.audit_write(
      'santri.diubah', 'santri', p_id, p_id, v_kelas.academic_year_id,
      format('Mengubah data santri %s (%s)%s', v_lama->>'nama', v_lama->>'nis',
        case when p_status <> v_santri.status then format(' — status %s menjadi %s', v_santri.status, p_status) else '' end),
      v_lama, public.santri_snapshot_json(p_id, v_kelas.academic_year_id), 'selesai', nullif(v_catatan, '')
    );
  else
    insert into public.santri (nis, nama, status, class_id, created_by, updated_by)
    values (v_nis, v_nama, p_status, p_class_id, auth.uid(), auth.uid()) returning id into v_id;
    insert into public.santri_enrollments (santri_id, academic_year_id, class_id)
    values (v_id, v_kelas.academic_year_id, p_class_id);
    insert into public.santri_status_history (santri_id, status_lama, status_baru, catatan, diubah_oleh, academic_year_id, sumber)
    values (v_id, null, p_status, coalesce(nullif(v_catatan, ''), 'Santri baru'), auth.uid(), v_kelas.academic_year_id, 'langsung');
    perform public.audit_write(
      'santri.ditambah', 'santri', v_id, v_id, v_kelas.academic_year_id,
      format('Menambah santri %s (%s) di kelas %s', v_nama, v_nis, v_kelas.nama),
      null, public.santri_snapshot_json(v_id, v_kelas.academic_year_id), 'selesai', null
    );
  end if;
  return v_id;
end;
$$;

create or replace function public.admin_delete_santri(p_id uuid, p_alasan text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_santri public.santri%rowtype;
  v_alasan text := btrim(coalesce(p_alasan, ''));
  v_year uuid;
  v_lama jsonb;
begin
  perform public.assert_role(array['admin']);
  select * into v_santri from public.santri where id = p_id for update;
  if not found or v_santri.deleted_at is not null then raise exception 'Santri tidak ditemukan.'; end if;
  if length(v_alasan) < 3 then raise exception 'Alasan penghapusan wajib diisi.'; end if;
  select id into v_year from public.academic_years where status = 'aktif' limit 1;
  v_lama := public.santri_snapshot_json(p_id, v_year);
  update public.santri set deleted_at = now(), deleted_by = auth.uid(), updated_by = auth.uid() where id = p_id;
  perform public.audit_write(
    'santri.dihapus', 'santri', p_id, p_id, v_year,
    format('Menghapus data santri %s (%s)', v_santri.nama, v_santri.nis),
    v_lama, null, 'selesai', v_alasan
  );
end;
$$;

create or replace function public.import_santri(p_year uuid, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_year public.academic_years%rowtype;
  v_row record;
  v_nis text;
  v_nama text;
  v_kelas_nama text;
  v_status text;
  v_kelas public.classes%rowtype;
  v_id uuid;
  v_baris integer;
  v_berhasil integer := 0;
  v_gagal jsonb := '[]'::jsonb;
  v_baris_sukses jsonb := '[]'::jsonb;
  v_sukses jsonb;
begin
  perform public.assert_role(array['admin']);
  v_year := public.assert_active_year(p_year);
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'Data impor tidak valid.'; end if;

  for v_row in
    select value as data, ordinality as urutan
    from jsonb_array_elements(p_rows) with ordinality
  loop
    begin
      v_baris := coalesce((v_row.data->>'baris')::integer, v_row.urutan::integer);
      v_nis := upper(btrim(coalesce(v_row.data->>'nis', '')));
      v_nama := btrim(coalesce(v_row.data->>'nama', ''));
      v_kelas_nama := lower(btrim(coalesce(v_row.data->>'kelas', '')));
      v_status := lower(btrim(coalesce(nullif(v_row.data->>'status', ''), 'aktif')));

      if v_nis = '' then raise exception 'NIS kosong.'; end if;
      if v_nama = '' then raise exception 'Nama kosong.'; end if;
      if v_status not in ('aktif', 'lulus', 'keluar', 'pindah') then raise exception 'Status "%" tidak dikenal.', v_status; end if;
      select * into v_kelas from public.classes
        where academic_year_id = v_year.id and lower(nama) = v_kelas_nama;
      if not found then
        raise exception 'Kelas "%" tidak ditemukan di tahun ajaran %.', coalesce(v_row.data->>'kelas', ''), v_year.nama;
      end if;
      if exists (select 1 from public.santri where upper(nis) = v_nis) then
        raise exception 'NIS % sudah terdaftar. NIS tidak boleh dobel.', v_nis;
      end if;
      insert into public.santri (nis, nama, status, class_id, created_by, updated_by)
      values (v_nis, v_nama, v_status, v_kelas.id, auth.uid(), auth.uid()) returning id into v_id;
      insert into public.santri_enrollments (santri_id, academic_year_id, class_id)
      values (v_id, v_year.id, v_kelas.id);
      insert into public.santri_status_history (santri_id, status_lama, status_baru, catatan, diubah_oleh, academic_year_id, sumber)
      values (v_id, null, v_status, 'Impor data santri', auth.uid(), v_year.id, 'import');
      v_berhasil := v_berhasil + 1;
      v_baris_sukses := v_baris_sukses || jsonb_build_object('baris', v_baris, 'nis', v_nis, 'nama', v_nama, 'kelas', v_kelas.nama, 'status', v_status);
    exception when others then
      v_gagal := v_gagal || jsonb_build_object('baris', coalesce(v_baris, v_row.urutan::integer), 'nis', coalesce(v_row.data->>'nis', ''), 'alasan', sqlerrm);
    end;
  end loop;

  if v_berhasil > 0 then
    perform public.audit_write(
      'santri.diimpor', 'santri', null, null, v_year.id,
      format('Mengimpor %s santri ke tahun ajaran %s%s', v_berhasil, v_year.nama,
        case when jsonb_array_length(v_gagal) > 0 then format(' (%s baris dilewati)', jsonb_array_length(v_gagal)) else '' end),
      null, jsonb_build_object('berhasil', v_berhasil, 'gagal', v_gagal, 'santri', v_baris_sukses), 'selesai', null
    );
  end if;
  return jsonb_build_object('berhasil', v_berhasil, 'gagal', v_gagal);
end;
$$;

create or replace function public.promote_students(
  p_from_year uuid, p_from_class uuid, p_to_year uuid, p_to_class uuid
) returns integer language plpgsql security definer set search_path = public as $$
declare
  v_asal public.academic_years%rowtype;
  v_tujuan public.academic_years%rowtype;
  v_kelas_asal public.classes%rowtype;
  v_kelas_tujuan public.classes%rowtype;
  v_s public.santri%rowtype;
  v_count integer := 0;
  v_names jsonb := '[]'::jsonb;
begin
  perform public.assert_role(array['admin']);
  select * into v_asal from public.academic_years where id = p_from_year;
  if not found then raise exception 'Tahun ajaran asal tidak ditemukan.'; end if;
  select * into v_tujuan from public.academic_years where id = p_to_year;
  if not found then raise exception 'Tahun ajaran tujuan tidak ditemukan.'; end if;
  if p_from_year = p_to_year then raise exception 'Tahun ajaran asal dan tujuan harus berbeda.'; end if;
  if v_tujuan.status <> 'aktif' then raise exception 'Tahun ajaran tujuan harus tahun ajaran aktif.'; end if;
  select * into v_kelas_asal from public.classes where id = p_from_class and academic_year_id = p_from_year;
  if not found then raise exception 'Kelas asal tidak ditemukan pada tahun ajaran asal.'; end if;
  select * into v_kelas_tujuan from public.classes where id = p_to_class and academic_year_id = p_to_year;
  if not found then raise exception 'Kelas tujuan tidak ditemukan pada tahun ajaran tujuan.'; end if;

  for v_s in
    select s.* from public.santri s
    join public.santri_enrollments e on e.santri_id = s.id
    where e.academic_year_id = p_from_year and e.class_id = p_from_class
      and s.status = 'aktif' and s.deleted_at is null
    order by s.nama
  loop
    insert into public.santri_enrollments (santri_id, academic_year_id, class_id)
    values (v_s.id, p_to_year, p_to_class)
    on conflict (santri_id, academic_year_id) do update set class_id = excluded.class_id;
    update public.santri set class_id = p_to_class, updated_by = auth.uid() where id = v_s.id;
    v_count := v_count + 1;
    v_names := v_names || jsonb_build_object('nis', v_s.nis, 'nama', v_s.nama);
  end loop;

  if v_count = 0 then
    raise exception 'Tidak ada santri aktif di kelas % tahun ajaran %.', v_kelas_asal.nama, v_asal.nama;
  end if;
  perform public.audit_write(
    'santri.kenaikan_kelas', 'santri', null, null, p_to_year,
    format('Menaikkan %s santri dari %s kelas %s ke %s kelas %s', v_count, v_asal.nama, v_kelas_asal.nama, v_tujuan.nama, v_kelas_tujuan.nama),
    jsonb_build_object('tahun', v_asal.nama, 'kelas', v_kelas_asal.nama, 'santri', v_names),
    jsonb_build_object('tahun', v_tujuan.nama, 'kelas', v_kelas_tujuan.nama, 'jumlah', v_count),
    'selesai', null
  );
  return v_count;
end;
$$;

-- =====================================================================
-- 9. RPC — PERMINTAAN SANTRI (WALI KELAS & APPROVAL ADMIN)
-- =====================================================================

create or replace function public.submit_santri_request(
  p_year uuid, p_request_type text, p_santri_id uuid, p_payload jsonb, p_alasan text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_year public.academic_years%rowtype;
  v_kelas public.classes%rowtype;
  v_santri public.santri%rowtype;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_alasan text := btrim(coalesce(p_alasan, ''));
  v_nis text;
  v_nama text;
  v_status text;
  v_catatan text;
  v_lama jsonb;
  v_id uuid;
  v_ringkasan text;
  v_old_log jsonb;
  v_new_log jsonb;
begin
  perform public.assert_role(array['wali_kelas']);
  v_year := public.assert_active_year(p_year);
  if p_request_type <> 'naik_kelas' then
    select * into v_kelas from public.classes
      where academic_year_id = p_year and wali_kelas_id = auth.uid() limit 1;
    if not found then
      raise exception 'Anda belum dipetakan sebagai wali kelas di tahun ajaran aktif. Hubungi admin.';
    end if;
  end if;

  if p_request_type = 'tambah' then
    v_nis := upper(btrim(coalesce(v_payload->>'nis', '')));
    v_nama := btrim(coalesce(v_payload->>'nama', ''));
    if v_nis = '' then raise exception 'NIS wajib diisi.'; end if;
    if v_nama = '' then raise exception 'Nama santri wajib diisi.'; end if;
    if exists (select 1 from public.santri where upper(nis) = v_nis) then
      raise exception 'NIS % sudah terdaftar. NIS tidak boleh dobel.', v_nis;
    end if;
    v_payload := jsonb_build_object('nis', v_nis, 'nama', v_nama, 'status', 'aktif');
    v_lama := null;
    v_ringkasan := format('Mengajukan penambahan santri %s (%s) di kelas %s', v_nama, v_nis, v_kelas.nama);
    v_old_log := null;
    v_new_log := jsonb_build_object('jenis', 'tambah', 'nis', v_nis, 'nama', v_nama, 'kelas', v_kelas.nama, 'status', 'aktif');
  elsif p_request_type = 'edit' then
    if p_santri_id is null then raise exception 'Santri yang akan diedit tidak ditemukan.'; end if;
    select * into v_santri from public.santri where id = p_santri_id and deleted_at is null;
    if not found then raise exception 'Santri tidak ditemukan.'; end if;
    if not exists (
      select 1 from public.santri_enrollments
      where santri_id = v_santri.id and academic_year_id = p_year and class_id = v_kelas.id
    ) then
      raise exception 'Anda hanya dapat mengajukan perubahan untuk santri di kelas yang Anda wali.';
    end if;
    if length(v_alasan) < 3 then raise exception 'Alasan perubahan wajib diisi.'; end if;
    v_nis := upper(btrim(coalesce(nullif(v_payload->>'nis', ''), v_santri.nis)));
    v_nama := btrim(coalesce(nullif(v_payload->>'nama', ''), v_santri.nama));
    v_status := coalesce(nullif(v_payload->>'status', ''), v_santri.status);
    v_catatan := btrim(coalesce(v_payload->>'catatan_status', ''));
    if v_nis = '' then raise exception 'NIS wajib diisi.'; end if;
    if v_nama = '' then raise exception 'Nama santri wajib diisi.'; end if;
    if v_status not in ('aktif', 'lulus', 'keluar', 'pindah') then raise exception 'Status santri tidak dikenal.'; end if;
    if exists (select 1 from public.santri where upper(nis) = v_nis and id <> v_santri.id) then
      raise exception 'NIS % sudah digunakan santri lain.', v_nis;
    end if;
    if v_status <> v_santri.status and v_catatan = '' then raise exception 'Catatan wajib diisi saat mengubah status santri.'; end if;
    if v_nis = v_santri.nis and v_nama = v_santri.nama and v_status = v_santri.status then
      raise exception 'Tidak ada perubahan data yang diajukan.';
    end if;
    if exists (select 1 from public.santri_requests where santri_id = v_santri.id and status = 'menunggu') then
      raise exception 'Masih ada permintaan yang menunggu persetujuan untuk santri ini.';
    end if;
    v_lama := public.santri_snapshot_json(v_santri.id, p_year);
    v_payload := jsonb_build_object('nis', v_nis, 'nama', v_nama, 'status', v_status);
    if v_catatan <> '' then v_payload := v_payload || jsonb_build_object('catatan_status', v_catatan); end if;
    v_ringkasan := format('Mengajukan perubahan data santri %s (%s)', v_santri.nama, v_kelas.nama);
    v_old_log := v_lama;
    v_new_log := jsonb_build_object('jenis', 'edit', 'nis', v_nis, 'nama', v_nama, 'kelas', v_kelas.nama, 'status', v_status);
  elsif p_request_type = 'hapus' then
    if p_santri_id is null then raise exception 'Santri yang akan dihapus tidak ditemukan.'; end if;
    select * into v_santri from public.santri where id = p_santri_id and deleted_at is null;
    if not found then raise exception 'Santri tidak ditemukan.'; end if;
    if not exists (
      select 1 from public.santri_enrollments
      where santri_id = v_santri.id and academic_year_id = p_year and class_id = v_kelas.id
    ) then
      raise exception 'Anda hanya dapat mengajukan penghapusan untuk santri di kelas yang Anda wali.';
    end if;
    if length(v_alasan) < 3 then raise exception 'Alasan penghapusan wajib diisi.'; end if;
    if exists (select 1 from public.santri_requests where santri_id = v_santri.id and status = 'menunggu') then
      raise exception 'Masih ada permintaan yang menunggu persetujuan untuk santri ini.';
    end if;
    v_lama := public.santri_snapshot_json(v_santri.id, p_year);
    v_payload := '{}'::jsonb;
    v_ringkasan := format('Mengajukan penghapusan santri %s (%s) dari kelas %s', v_santri.nama, v_santri.nis, v_kelas.nama);
    v_old_log := v_lama;
    v_new_log := jsonb_build_object('jenis', 'hapus');
  elsif p_request_type = 'naik_kelas' then
    if p_santri_id is null then raise exception 'Santri yang akan dinaikkan tidak ditemukan.'; end if;
    select * into v_santri from public.santri where id = p_santri_id and deleted_at is null;
    if not found then raise exception 'Santri tidak ditemukan.'; end if;
    if coalesce(v_payload->>'from_year_id', '') = '' then raise exception 'Tahun ajaran asal wajib diisi.'; end if;
    if coalesce(v_payload->>'from_class_id', '') = '' then raise exception 'Kelas asal wajib diisi.'; end if;
    if coalesce(v_payload->>'to_class_id', '') = '' then raise exception 'Kelas tujuan wajib diisi.'; end if;
    if not exists (select 1 from public.classes where id = (v_payload->>'from_class_id')::uuid and academic_year_id = (v_payload->>'from_year_id')::uuid and wali_kelas_id = auth.uid()) then
      raise exception 'Anda hanya dapat mengajukan kenaikan untuk kelas yang Anda wali.';
    end if;
    if not exists (
      select 1 from public.santri_enrollments
      where santri_id = v_santri.id and academic_year_id = (v_payload->>'from_year_id')::uuid and class_id = (v_payload->>'from_class_id')::uuid
    ) then
      raise exception 'Santri tidak terdaftar di kelas yang Anda wali pada tahun ajaran asal.';
    end if;
    if v_santri.status <> 'aktif' then raise exception 'Hanya santri aktif yang dapat dinaikkan.'; end if;
    if exists (select 1 from public.santri_requests where santri_id = v_santri.id and status = 'menunggu') then
      raise exception 'Masih ada permintaan yang menunggu persetujuan untuk santri ini.';
    end if;
    select * into v_kelas from public.classes where id = (v_payload->>'to_class_id')::uuid and academic_year_id = p_year;
    if not found then raise exception 'Kelas tujuan tidak ditemukan pada tahun ajaran aktif.'; end if;
    v_lama := public.santri_snapshot_json(v_santri.id, (v_payload->>'from_year_id')::uuid);
    v_lama := v_lama || jsonb_build_object(
      'kelas_asal', (select nama from public.classes where id = (v_payload->>'from_class_id')::uuid),
      'tahun_asal', (select nama from public.academic_years where id = (v_payload->>'from_year_id')::uuid)
    );
    v_ringkasan := format('Mengajukan kenaikan santri %s dari %s kelas %s ke %s kelas %s',
      v_santri.nama,
      (select nama from public.academic_years where id = (v_payload->>'from_year_id')::uuid),
      (select nama from public.classes where id = (v_payload->>'from_class_id')::uuid),
      v_year.nama,
      v_kelas.nama);
    v_payload := jsonb_build_object(
      'from_year_id', v_payload->>'from_year_id',
      'from_class_id', v_payload->>'from_class_id',
      'to_class_id', v_payload->>'to_class_id'
    );
    v_old_log := v_lama;
    v_new_log := jsonb_build_object('jenis', 'naik_kelas');
  else
    raise exception 'Jenis permintaan tidak dikenal.';
  end if;

  insert into public.santri_requests (
    academic_year_id, request_type, santri_id, class_id, diajukan_oleh, status, payload, data_lama, alasan
  ) values (
    p_year, p_request_type, case when p_request_type = 'tambah' then null else p_santri_id end,
    v_kelas.id, auth.uid(), 'menunggu', v_payload, v_lama, nullif(v_alasan, '')
  ) returning id into v_id;

  perform public.audit_write(
    'santri_request.diajukan', 'permintaan_santri', v_id,
    case when p_request_type = 'tambah' then null else p_santri_id end,
    p_year, v_ringkasan, v_old_log, v_new_log, 'menunggu', nullif(v_alasan, '')
  );
  return v_id;
end;
$$;

create or replace function public.admin_decide_santri_request(p_id uuid, p_decision text, p_alasan text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_req public.santri_requests%rowtype;
  v_year public.academic_years%rowtype;
  v_kelas public.classes%rowtype;
  v_santri public.santri%rowtype;
  v_nis text;
  v_nama text;
  v_status text;
  v_catatan text;
  v_pengaju text;
  v_label text;
  v_catatan_admin text := btrim(coalesce(p_alasan, ''));
  v_santri_id uuid;
  v_data_lama jsonb;
  v_data_baru jsonb;
  v_ringkasan text;
  v_new_id uuid;
begin
  perform public.assert_role(array['admin']);
  if p_decision not in ('setujui', 'tolak') then raise exception 'Keputusan tidak dikenal.'; end if;
  select * into v_req from public.santri_requests where id = p_id for update;
  if not found then raise exception 'Permintaan santri tidak ditemukan.'; end if;
  v_year := public.assert_active_year(v_req.academic_year_id);
  if v_req.status <> 'menunggu' then raise exception 'Permintaan ini sudah diproses.'; end if;
  select * into v_kelas from public.classes where id = v_req.class_id;
  if not found or v_kelas.academic_year_id <> v_req.academic_year_id then
    raise exception 'Kelas permintaan tidak ditemukan pada tahun ajaran ini.';
  end if;
  select nama into v_pengaju from public.profiles where id = v_req.diajukan_oleh;
  v_label := case v_req.request_type when 'tambah' then 'penambahan' when 'edit' then 'perubahan' when 'naik_kelas' then 'kenaikan kelas' else 'penghapusan' end;

  if p_decision = 'tolak' then
    if length(v_catatan_admin) < 3 then raise exception 'Alasan penolakan wajib diisi.'; end if;
    update public.santri_requests
      set status = 'ditolak', reviewed_by = auth.uid(), reviewed_at = now(), alasan_penolakan = v_catatan_admin
      where id = p_id;
    perform public.audit_write(
      'santri_request.ditolak', 'permintaan_santri', p_id, v_req.santri_id, v_req.academic_year_id,
      format('Menolak permintaan %s santri dari %s (kelas %s)', v_label, coalesce(v_pengaju, 'wali kelas'), v_kelas.nama),
      v_req.data_lama, null, 'ditolak', v_catatan_admin
    );
    return;
  end if;

  if v_req.request_type = 'tambah' then
    v_nis := upper(btrim(coalesce(v_req.payload->>'nis', '')));
    v_nama := btrim(coalesce(v_req.payload->>'nama', ''));
    if v_nis = '' or v_nama = '' then raise exception 'Data permintaan tidak lengkap. Tolak permintaan ini.'; end if;
    if exists (select 1 from public.santri where upper(nis) = v_nis) then
      raise exception 'NIS % sudah terdaftar. Tolak permintaan ini.', v_nis;
    end if;
    insert into public.santri (nis, nama, status, class_id, created_by, updated_by)
    values (v_nis, v_nama, 'aktif', v_kelas.id, auth.uid(), auth.uid()) returning id into v_new_id;
    insert into public.santri_enrollments (santri_id, academic_year_id, class_id)
    values (v_new_id, v_req.academic_year_id, v_kelas.id);
    insert into public.santri_status_history (santri_id, status_lama, status_baru, catatan, diubah_oleh, academic_year_id, sumber)
    values (v_new_id, null, 'aktif', coalesce(nullif(v_req.alasan, ''), 'Ditambahkan melalui permintaan wali kelas'), auth.uid(), v_req.academic_year_id, 'request');
    v_santri_id := v_new_id;
    v_data_lama := null;
    v_data_baru := public.santri_snapshot_json(v_new_id, v_req.academic_year_id) || jsonb_build_object('jenis', 'tambah');
    v_ringkasan := format('Menyetujui permintaan penambahan santri %s (%s) dari %s', v_nama, v_nis, coalesce(v_pengaju, 'wali kelas'));

  elsif v_req.request_type = 'edit' then
    select * into v_santri from public.santri where id = v_req.santri_id and deleted_at is null for update;
    if not found then raise exception 'Santri sudah tidak ada atau sudah dihapus. Tolak permintaan ini.'; end if;
    v_nis := upper(btrim(coalesce(nullif(v_req.payload->>'nis', ''), v_santri.nis)));
    v_nama := btrim(coalesce(nullif(v_req.payload->>'nama', ''), v_santri.nama));
    v_status := coalesce(nullif(v_req.payload->>'status', ''), v_santri.status);
    v_catatan := btrim(coalesce(v_req.payload->>'catatan_status', ''));
    if v_status not in ('aktif', 'lulus', 'keluar', 'pindah') then raise exception 'Status pada permintaan tidak dikenal. Tolak permintaan ini.'; end if;
    if exists (select 1 from public.santri where upper(nis) = v_nis and id <> v_santri.id) then
      raise exception 'NIS % sudah digunakan santri lain. Tolak permintaan ini.', v_nis;
    end if;
    v_data_lama := public.santri_snapshot_json(v_santri.id, v_req.academic_year_id);
    update public.santri
      set nis = v_nis, nama = v_nama, status = v_status, class_id = v_kelas.id, updated_by = auth.uid()
      where id = v_santri.id;
    insert into public.santri_enrollments (santri_id, academic_year_id, class_id)
    values (v_santri.id, v_req.academic_year_id, v_kelas.id)
    on conflict (santri_id, academic_year_id) do update set class_id = excluded.class_id;
    if v_status <> v_santri.status then
      insert into public.santri_status_history (santri_id, status_lama, status_baru, catatan, diubah_oleh, academic_year_id, sumber)
      values (v_santri.id, v_santri.status, v_status,
        coalesce(nullif(v_catatan, ''), nullif(v_req.alasan, ''), 'Perubahan status melalui permintaan wali kelas'),
        auth.uid(), v_req.academic_year_id, 'request');
    end if;
    v_santri_id := v_santri.id;
    v_data_baru := public.santri_snapshot_json(v_santri.id, v_req.academic_year_id) || jsonb_build_object('jenis', 'edit');
    v_ringkasan := format('Menyetujui permintaan perubahan santri %s (%s) dari %s', v_nama, v_nis, coalesce(v_pengaju, 'wali kelas'));

  elsif v_req.request_type = 'naik_kelas' then
    select * into v_santri from public.santri where id = v_req.santri_id and deleted_at is null for update;
    if not found then raise exception 'Santri sudah tidak ada atau sudah dihapus. Tolak permintaan ini.'; end if;
    -- enroll in target year/class
    insert into public.santri_enrollments (santri_id, academic_year_id, class_id)
    values (v_santri.id, v_req.academic_year_id, v_kelas.id)
    on conflict (santri_id, academic_year_id) do update set class_id = excluded.class_id;
    update public.santri set class_id = v_kelas.id, updated_by = auth.uid() where id = v_santri.id;
    v_santri_id := v_santri.id;
    v_data_lama := v_req.data_lama;
    v_data_baru := jsonb_build_object('jenis', 'naik_kelas', 'nis', v_santri.nis, 'nama', v_santri.nama, 'to_class', v_kelas.nama);
    v_ringkasan := format('Menyetujui kenaikan santri %s (%s) ke kelas %s', v_santri.nama, v_santri.nis, v_kelas.nama);

  else
    select * into v_santri from public.santri where id = v_req.santri_id and deleted_at is null for update;
    if not found then raise exception 'Santri sudah tidak ada atau sudah dihapus. Tolak permintaan ini.'; end if;
    v_data_lama := public.santri_snapshot_json(v_santri.id, v_req.academic_year_id);
    update public.santri set deleted_at = now(), deleted_by = auth.uid(), updated_by = auth.uid() where id = v_santri.id;
    v_santri_id := v_santri.id;
    v_data_baru := jsonb_build_object('jenis', 'hapus', 'nis', v_santri.nis, 'nama', v_santri.nama);
    v_ringkasan := format('Menyetujui permintaan penghapusan santri %s (%s) dari %s', v_santri.nama, v_santri.nis, coalesce(v_pengaju, 'wali kelas'));
  end if;

  update public.santri_requests
    set status = 'disetujui', reviewed_by = auth.uid(), reviewed_at = now(), alasan_penolakan = null,
        santri_id = case when v_req.request_type = 'tambah' then v_santri_id else santri_id end
    where id = p_id;

  perform public.audit_write(
    'santri_request.disetujui', 'permintaan_santri', p_id, v_santri_id, v_req.academic_year_id,
    v_ringkasan, v_data_lama, v_data_baru, 'disetujui', v_req.alasan
  );
end;
$$;

-- =====================================================================
-- 10. ROW LEVEL SECURITY
-- =====================================================================

alter table public.profiles enable row level security;
alter table public.academic_years enable row level security;
alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.teaching_assignments enable row level security;
alter table public.santri enable row level security;
alter table public.santri_enrollments enable row level security;
alter table public.santri_status_history enable row level security;
alter table public.grade_submissions enable row level security;
alter table public.grade_entries enable row level security;
alter table public.grades enable row level security;
alter table public.grade_change_requests enable row level security;
alter table public.grade_change_items enable row level security;
alter table public.santri_requests enable row level security;
alter table public.audit_logs enable row level security;

-- Semua akses tulis hanya lewat RPC/edge function. Tidak ada policy INSERT/UPDATE/DELETE.
drop policy if exists profiles_baca on public.profiles;
create policy profiles_baca on public.profiles for select to authenticated using (auth.uid() is not null);

drop policy if exists academic_years_baca on public.academic_years;
create policy academic_years_baca on public.academic_years for select to authenticated using (true);
drop policy if exists classes_baca on public.classes;
create policy classes_baca on public.classes for select to authenticated using (true);
drop policy if exists subjects_baca on public.subjects;
create policy subjects_baca on public.subjects for select to authenticated using (true);
drop policy if exists teaching_assignments_baca on public.teaching_assignments;
create policy teaching_assignments_baca on public.teaching_assignments for select to authenticated using (true);
drop policy if exists santri_baca on public.santri;
create policy santri_baca on public.santri for select to authenticated using (true);
drop policy if exists enrollments_baca on public.santri_enrollments;
create policy enrollments_baca on public.santri_enrollments for select to authenticated using (true);

drop policy if exists status_history_baca on public.santri_status_history;
create policy status_history_baca on public.santri_status_history for select to authenticated using (
  public.current_user_role() in ('admin', 'pimpinan')
  or (
    public.current_user_role() = 'wali_kelas'
    and exists (
      select 1 from public.santri_enrollments e
      join public.classes c on c.id = e.class_id
      where e.santri_id = santri_status_history.santri_id and c.wali_kelas_id = auth.uid()
    )
  )
);

drop policy if exists grade_submissions_baca on public.grade_submissions;
create policy grade_submissions_baca on public.grade_submissions for select to authenticated using (
  public.current_user_role() in ('admin', 'pimpinan')
  or (public.current_user_role() = 'guru' and guru_id = auth.uid())
);

drop policy if exists grade_entries_baca on public.grade_entries;
create policy grade_entries_baca on public.grade_entries for select to authenticated using (
  public.current_user_role() in ('admin', 'pimpinan')
  or (
    public.current_user_role() = 'guru'
    and exists (
      select 1 from public.grade_submissions gs
      where gs.id = grade_entries.submission_id and gs.guru_id = auth.uid()
    )
  )
);

drop policy if exists grades_baca on public.grades;
create policy grades_baca on public.grades for select to authenticated using (
  public.current_user_role() in ('admin', 'pimpinan')
  or (
    public.current_user_role() = 'guru'
    and exists (
      select 1 from public.teaching_assignments ta
      where ta.class_id = grades.class_id and ta.subject_id = grades.subject_id and ta.guru_id = auth.uid()
    )
  )
  or (
    public.current_user_role() = 'wali_kelas'
    and exists (
      select 1 from public.classes c where c.id = grades.class_id and c.wali_kelas_id = auth.uid()
    )
  )
);

drop policy if exists grade_change_requests_baca on public.grade_change_requests;
create policy grade_change_requests_baca on public.grade_change_requests for select to authenticated using (
  public.current_user_role() in ('admin', 'pimpinan')
  or (public.current_user_role() = 'guru' and guru_id = auth.uid())
);

drop policy if exists grade_change_items_baca on public.grade_change_items;
create policy grade_change_items_baca on public.grade_change_items for select to authenticated using (
  public.current_user_role() in ('admin', 'pimpinan')
  or (
    public.current_user_role() = 'guru'
    and exists (
      select 1 from public.grade_change_requests r
      where r.id = grade_change_items.request_id and r.guru_id = auth.uid()
    )
  )
);

drop policy if exists santri_requests_baca on public.santri_requests;
create policy santri_requests_baca on public.santri_requests for select to authenticated using (
  public.current_user_role() in ('admin', 'pimpinan')
  or (public.current_user_role() = 'wali_kelas' and diajukan_oleh = auth.uid())
);

drop policy if exists audit_logs_baca on public.audit_logs;
create policy audit_logs_baca on public.audit_logs for select to authenticated using (
  public.current_user_role() in ('admin', 'pimpinan')
);

-- =====================================================================
-- 11. HAK AKSES (GRANT)
-- =====================================================================

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;

-- Fungsi: default-nya executable oleh PUBLIC, jadi dicabut lalu diberi ke role yang tepat.
revoke all on function public.set_updated_at() from public, anon, authenticated;
grant execute on function public.set_updated_at() to service_role;
revoke all on function public.current_user_role() from public, anon, authenticated;
grant execute on function public.current_user_role() to authenticated;
revoke all on function public.assert_role(text[]) from public, anon, authenticated;
revoke all on function public.assert_active_year(uuid) from public, anon, authenticated;
revoke all on function public.santri_snapshot_json(uuid, uuid) from public, anon, authenticated;
revoke all on function public.audit_write(text, text, uuid, uuid, uuid, text, jsonb, jsonb, text, text) from public, anon, authenticated;

do $$
declare
  v_fn text;
  v_fns text[] := array[
    'public.admin_create_academic_year(text, uuid)',
    'public.admin_close_academic_year(uuid)',
    'public.admin_save_class(uuid, uuid, text, uuid)',
    'public.admin_delete_class(uuid)',
    'public.admin_save_subject(uuid, text, text)',
    'public.admin_delete_subject(uuid)',
    'public.admin_save_teaching_assignment(uuid, uuid, uuid)',
    'public.admin_delete_teaching_assignment(uuid)',
    'public.save_grade_submission(uuid, uuid, uuid, smallint, jsonb, text)',
    'public.submit_grade_change(uuid, uuid, uuid, smallint, text, jsonb)',
    'public.admin_decide_grade_submission(uuid, text, text)',
    'public.admin_decide_grade_change(uuid, text, text)',
    'public.admin_save_santri(uuid, text, text, uuid, text, text)',
    'public.admin_delete_santri(uuid, text)',
    'public.import_santri(uuid, jsonb)',
    'public.promote_students(uuid, uuid, uuid, uuid)',
    'public.submit_santri_request(uuid, text, uuid, jsonb, text)',
    'public.admin_decide_santri_request(uuid, text, text)'
  ];
begin
  foreach v_fn in array v_fns loop
    execute format('revoke all on function %s from public, anon, authenticated', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;
end;
$$;

-- Muat ulang cache skema PostgREST agar RPC langsung tersedia.
notify pgrst, 'reload schema';

-- =====================================================================
-- 12. ADMIN PERTAMA (jalankan manual setelah membuat user di Auth)
-- =====================================================================
-- 1) Buka Authentication > Users > Add user.
--    Isi email + password, centang "Auto Confirm User" (atau konfirmasi email).
-- 2) Salin UUID user dari daftar Users.
-- 3) Ganti dua nilai di bawah, buka komentar, lalu jalankan:
--
-- insert into public.profiles (id, nama, username, email, role)
-- values ('GANTI-DENGAN-UUID-USER', 'Nama Admin', 'admin', 'admin@nilaisantri.local', 'admin');
--
-- Setelah admin bisa login, akun guru, wali kelas, dan pimpinan dibuat
-- dari menu "Akun Pengguna" (memanggil edge function admin-users).
-- =====================================================================
