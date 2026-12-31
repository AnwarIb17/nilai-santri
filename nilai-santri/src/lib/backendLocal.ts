import type {
  AuditLog,
  CreateUserInput,
  Enrollment,
  Grade,
  GradeChangeInputItem,
  GradeChangeItem,
  GradeChangeRequest,
  GradeEntry,
  GradeInputEntry,
  ImportResult,
  ImportSantriRow,
  Kelas,
  PengajuanStatus,
  Profile,
  Role,
  Santri,
  SantriRequest,
  SantriRequestInput,
  SantriSaveInput,
  SantriStatus,
  StatusHistory,
  Subject,
  TeachingAssignment,
  Workspace,
} from '../types';
import type { Backend, Keputusan } from './backend';
import { buatStoreDemo, type LocalStore } from './demoSeed';

const STORE_KEY = 'nilai-santri.store.v3';
const SESSION_KEY = 'nilai-santri.session.v1';
const STATUS_SANTRI: SantriStatus[] = ['aktif', 'lulus', 'keluar', 'pindah'];

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function bacaStore(): LocalStore {
  const raw = localStorage.getItem(STORE_KEY);
  if (!raw) {
    const seed = buatStoreDemo();
    localStorage.setItem(STORE_KEY, JSON.stringify(seed));
    return seed;
  }
  try {
    const parsed = JSON.parse(raw) as LocalStore;
    if (!parsed || !Array.isArray(parsed.profiles)) throw new Error('rusak');
    return parsed;
  } catch {
    const seed = buatStoreDemo();
    localStorage.setItem(STORE_KEY, JSON.stringify(seed));
    return seed;
  }
}

function simpanStore(store: LocalStore) {
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
}

function stripAkun(store: LocalStore): Workspace {
  const { akun: _akun, ...workspace } = store;
  void _akun;
  return clone(workspace);
}

function normNis(nis: string): string {
  return nis.trim().toUpperCase();
}

function normKode(kode: string): string {
  return kode.trim().toUpperCase();
}

function bulatkan(nilai: number): number {
  return Math.round(nilai * 100) / 100;
}

function validasiNilai(nilai: unknown, konteks = 'Nilai'): number {
  const n = typeof nilai === 'string' && nilai.trim() !== '' ? Number(nilai) : nilai;
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error(`${konteks} harus berupa angka.`);
  if (n < 0 || n > 100) throw new Error(`${konteks} harus di antara 0 dan 100.`);
  return bulatkan(n);
}

function statusSah(status: string): SantriStatus {
  if (!STATUS_SANTRI.includes(status as SantriStatus)) throw new Error('Status santri tidak dikenal.');
  return status as SantriStatus;
}

function cariProfil(store: LocalStore, id: string | null): Profile | undefined {
  return store.profiles.find((p) => p.id === id);
}

function namaSantri(store: LocalStore, id: string): string {
  return store.santri.find((s) => s.id === id)?.nama ?? 'Santri';
}

function namaGuru(store: LocalStore, id: string): string {
  return cariProfil(store, id)?.nama ?? 'Guru';
}

function namaKelas(store: LocalStore, id: string): string {
  return store.classes.find((c) => c.id === id)?.nama ?? 'Kelas';
}

function namaMapel(store: LocalStore, id: string): string {
  return store.subjects.find((s) => s.id === id)?.nama ?? 'Mapel';
}

function tahunAjaran(store: LocalStore, id: string) {
  const year = store.academic_years.find((y) => y.id === id);
  if (!year) throw new Error('Tahun ajaran tidak ditemukan.');
  return year;
}

function tahunAktif(store: LocalStore, id: string) {
  const year = tahunAjaran(store, id);
  if (year.status !== 'aktif') {
    throw new Error(`Tahun ajaran ${year.nama} sudah ditutup. Nilai dan data tidak dapat diubah lagi.`);
  }
  return year;
}

function santriAktifKelas(store: LocalStore, yearId: string, classId: string): Santri[] {
  const ids = new Set(
    store.santri_enrollments
      .filter((e) => e.academic_year_id === yearId && e.class_id === classId)
      .map((e) => e.santri_id),
  );
  return store.santri.filter((s) => ids.has(s.id) && s.status === 'aktif' && !s.deleted_at);
}

function nisDipakai(store: LocalStore, nis: string, kecualiId?: string | null): boolean {
  return store.santri.some((s) => s.nis.toUpperCase() === nis && s.id !== kecualiId);
}

function snapshotEntries(store: LocalStore, submissionId: string) {
  return store.grade_entries
    .filter((e) => e.submission_id === submissionId)
    .map((e) => ({ santri_id: e.santri_id, nama: namaSantri(store, e.santri_id), nilai: e.nilai }));
}

function snapshotSantri(store: LocalStore, santri: Santri, yearId: string | null) {
  const enrollment = yearId
    ? store.santri_enrollments.find((e) => e.santri_id === santri.id && e.academic_year_id === yearId)
    : null;
  const kelas = enrollment ? store.classes.find((c) => c.id === enrollment.class_id) : store.classes.find((c) => c.id === santri.class_id);
  return {
    id: santri.id,
    nis: santri.nis,
    nama: santri.nama,
    kelas: kelas?.nama ?? null,
    status: santri.status,
  };
}

class LocalBackend implements Backend {
  mode = 'local' as const;

  private sesi(): Profile {
    const userId = localStorage.getItem(SESSION_KEY);
    if (!userId) throw new Error('Sesi berakhir. Silakan masuk kembali.');
    const store = bacaStore();
    const profil = cariProfil(store, userId);
    if (!profil) throw new Error('Sesi tidak valid. Silakan masuk kembali.');
    if (!profil.aktif) throw new Error('Akun Anda dinonaktifkan. Hubungi admin.');
    return profil;
  }

  private admin(): Profile {
    const profil = this.sesi();
    if (profil.role !== 'admin') throw new Error('Akses ditolak: hanya admin yang dapat melakukan tindakan ini.');
    return profil;
  }

  private guru(): Profile {
    const profil = this.sesi();
    if (profil.role !== 'guru') throw new Error('Akses ditolak: hanya guru yang dapat melakukan tindakan ini.');
    return profil;
  }

  private wali(): Profile {
    const profil = this.sesi();
    if (profil.role !== 'wali_kelas') throw new Error('Akses ditolak: hanya wali kelas yang dapat melakukan tindakan ini.');
    return profil;
  }

  private catat(
    store: LocalStore,
    aktor: Pick<Profile, 'id' | 'nama' | 'role'>,
    data: {
      aksi: string;
      entitas: string;
      entitas_id?: string | null;
      santri_id?: string | null;
      academic_year_id?: string | null;
      ringkasan: string;
      data_lama?: unknown;
      data_baru?: unknown;
      hasil: string;
      keterangan?: string | null;
      waktu?: string;
    },
  ) {
    const log: AuditLog = {
      id: uid(),
      created_at: data.waktu ?? now(),
      actor_id: aktor.id,
      actor_nama: aktor.nama,
      actor_role: aktor.role,
      aksi: data.aksi,
      entitas: data.entitas,
      entitas_id: data.entitas_id ?? null,
      santri_id: data.santri_id ?? null,
      academic_year_id: data.academic_year_id ?? null,
      ringkasan: data.ringkasan,
      data_lama: data.data_lama ?? null,
      data_baru: data.data_baru ?? null,
      hasil: data.hasil,
      keterangan: data.keterangan ?? null,
    };
    store.audit_logs.unshift(log);
  }

  async signIn(username: string, password: string): Promise<Profile> {
    const store = bacaStore();
    const usernameBersih = username.trim().toLowerCase();
    const akun = store.akun.find((a) => (a.username ?? '').toLowerCase() === usernameBersih);
    const profil = akun ? cariProfil(store, akun.id) : undefined;
    if (!akun || !profil || akun.password !== password) {
      throw new Error('Username atau kata sandi salah.');
    }
    if (!profil.aktif) throw new Error('Akun Anda dinonaktifkan. Hubungi admin.');
    localStorage.setItem(SESSION_KEY, profil.id);
    return clone(profil);
  }

  async getCurrentProfile(): Promise<Profile | null> {
    const userId = localStorage.getItem(SESSION_KEY);
    if (!userId) return null;
    const store = bacaStore();
    const profil = cariProfil(store, userId);
    if (!profil || !profil.aktif) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return clone(profil);
  }

  async signOut(): Promise<void> {
    localStorage.removeItem(SESSION_KEY);
  }

  async fetchWorkspace(): Promise<Workspace> {
    return stripAkun(bacaStore());
  }

  async resetDemoData(): Promise<void> {
    simpanStore(buatStoreDemo());
  }

  // ---------- Tahun ajaran ----------

  async adminCreateAcademicYear(input: { nama: string; copy_from: string | null }): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const nama = input.nama.trim();
    if (!nama) throw new Error('Nama tahun ajaran wajib diisi.');
    if (store.academic_years.some((y) => y.nama.toLowerCase() === nama.toLowerCase())) {
      throw new Error(`Tahun ajaran ${nama} sudah ada.`);
    }
    if (store.academic_years.some((y) => y.status === 'aktif')) {
      throw new Error('Tutup/finalisasi tahun ajaran aktif terlebih dahulu sebelum membuat tahun ajaran baru.');
    }
    const id = uid();
    const waktu = now();
    const tahunBaru = {
      id,
      nama,
      status: 'aktif' as const,
      created_by: aktor.id,
      created_at: waktu,
      closed_at: null,
      closed_by: null,
    };
    store.academic_years.push(tahunBaru);
    let kelasDisalin: string[] = [];
    if (input.copy_from) {
      const sumber = store.academic_years.find((y) => y.id === input.copy_from);
      if (sumber && sumber.id !== id) {
        const kelasSumber = store.classes.filter((c) => c.academic_year_id === sumber.id);
        for (const k of kelasSumber) {
          const baru: Kelas = {
            id: uid(),
            academic_year_id: id,
            nama: k.nama,
            wali_kelas_id: null,
            created_at: waktu,
          };
          store.classes.push(baru);
          kelasDisalin.push(k.nama);
        }
      }
    }
    this.catat(store, aktor, {
      aksi: 'tahun_ajaran.dibuat',
      entitas: 'tahun_ajaran',
      entitas_id: id,
      academic_year_id: id,
      ringkasan: `Membuat tahun ajaran ${nama}${kelasDisalin.length ? ` dan menyalin ${kelasDisalin.length} kelas` : ''}`,
      data_baru: { nama, status: 'aktif', kelas_disalin: kelasDisalin },
      hasil: 'selesai',
    });
    simpanStore(store);
  }

  async adminCloseAcademicYear(id: string): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const year = tahunAktif(store, id);
    const pendingNilai = store.grade_submissions.filter((s) => s.academic_year_id === id && s.status === 'menunggu').length;
    const pendingPerubahan = store.grade_change_requests.filter((r) => r.academic_year_id === id && r.status === 'menunggu').length;
    const pendingSantri = store.santri_requests.filter((r) => r.academic_year_id === id && r.status === 'menunggu').length;
    const total = pendingNilai + pendingPerubahan + pendingSantri;
    if (total > 0) {
      throw new Error(
        `Masih ada ${total} pengajuan menunggu (${pendingNilai} nilai, ${pendingPerubahan} perubahan nilai, ${pendingSantri} permintaan santri). Setujui atau tolak semuanya sebelum menutup tahun ajaran.`,
      );
    }
    const waktu = now();
    year.status = 'ditutup';
    year.closed_at = waktu;
    year.closed_by = aktor.id;
    this.catat(store, aktor, {
      aksi: 'tahun_ajaran.ditutup',
      entitas: 'tahun_ajaran',
      entitas_id: id,
      academic_year_id: id,
      ringkasan: `Menutup dan memfinalisasi tahun ajaran ${year.nama}`,
      data_lama: { status: 'aktif' },
      data_baru: { status: 'ditutup', ditutup_pada: waktu },
      hasil: 'selesai',
    });
    simpanStore(store);
  }

  // ---------- Kelas & mapel ----------

  async adminSaveClass(input: { id?: string | null; academic_year_id: string; nama: string; wali_kelas_id: string | null }): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const year = tahunAktif(store, input.academic_year_id);
    const nama = input.nama.trim();
    if (!nama) throw new Error('Nama kelas wajib diisi.');
    if (store.classes.some((c) => c.academic_year_id === year.id && c.nama.toLowerCase() === nama.toLowerCase() && c.id !== input.id)) {
      throw new Error(`Kelas ${nama} sudah ada di tahun ajaran ${year.nama}.`);
    }
    let waliId = input.wali_kelas_id || null;
    if (waliId) {
      const wali = cariProfil(store, waliId);
      if (!wali || wali.role !== 'wali_kelas' || !wali.aktif) throw new Error('Wali kelas yang dipilih tidak valid atau tidak aktif.');
      const bentrok = store.classes.find((c) => c.academic_year_id === year.id && c.wali_kelas_id === waliId && c.id !== input.id);
      if (bentrok) throw new Error(`${wali.nama} sudah menjadi wali kelas ${bentrok.nama} di tahun ajaran ini.`);
    } else {
      waliId = null;
    }
    if (input.id) {
      const kelas = store.classes.find((c) => c.id === input.id);
      if (!kelas) throw new Error('Kelas tidak ditemukan.');
      if (kelas.academic_year_id !== year.id) throw new Error('Tahun ajaran kelas tidak boleh dipindahkan.');
      const lama = { nama: kelas.nama, wali_kelas_id: kelas.wali_kelas_id, wali: cariProfil(store, kelas.wali_kelas_id)?.nama ?? null };
      kelas.nama = nama;
      kelas.wali_kelas_id = waliId;
      this.catat(store, aktor, {
        aksi: 'kelas.diubah',
        entitas: 'kelas',
        entitas_id: kelas.id,
        academic_year_id: year.id,
        ringkasan: `Mengubah kelas ${lama.nama} menjadi ${nama}${waliId ? `, wali kelas ${cariProfil(store, waliId)?.nama}` : ''}`,
        data_lama: lama,
        data_baru: { nama, wali_kelas_id: waliId, wali: cariProfil(store, waliId)?.nama ?? null },
        hasil: 'selesai',
      });
    } else {
      const kelas: Kelas = { id: uid(), academic_year_id: year.id, nama, wali_kelas_id: waliId, created_at: now() };
      store.classes.push(kelas);
      this.catat(store, aktor, {
        aksi: 'kelas.ditambah',
        entitas: 'kelas',
        entitas_id: kelas.id,
        academic_year_id: year.id,
        ringkasan: `Menambah kelas ${nama} di tahun ajaran ${year.nama}${waliId ? ` dengan wali ${cariProfil(store, waliId)?.nama}` : ''}`,
        data_baru: { nama, wali: cariProfil(store, waliId)?.nama ?? null },
        hasil: 'selesai',
      });
    }
    simpanStore(store);
  }

  async adminDeleteClass(id: string): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const kelas = store.classes.find((c) => c.id === id);
    if (!kelas) throw new Error('Kelas tidak ditemukan.');
    tahunAktif(store, kelas.academic_year_id);
    const jumlahSantri = store.santri_enrollments.filter((e) => e.class_id === id).length;
    if (jumlahSantri > 0) throw new Error(`Kelas ${kelas.nama} masih memiliki ${jumlahSantri} data santri. Pindahkan santri terlebih dahulu.`);
    store.classes = store.classes.filter((c) => c.id !== id);
    store.teaching_assignments = store.teaching_assignments.filter((t) => t.class_id !== id);
    this.catat(store, aktor, {
      aksi: 'kelas.dihapus',
      entitas: 'kelas',
      entitas_id: id,
      academic_year_id: kelas.academic_year_id,
      ringkasan: `Menghapus kelas ${kelas.nama}`,
      data_lama: { nama: kelas.nama, wali: cariProfil(store, kelas.wali_kelas_id)?.nama ?? null },
      hasil: 'selesai',
    });
    simpanStore(store);
  }

  async adminSaveSubject(input: { id?: string | null; kode: string; nama: string }): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const kode = normKode(input.kode);
    const nama = input.nama.trim();
    if (!kode) throw new Error('Kode mapel wajib diisi.');
    if (!nama) throw new Error('Nama mapel wajib diisi.');
    if (store.subjects.some((s) => s.kode.toUpperCase() === kode && s.id !== input.id)) {
      throw new Error(`Kode mapel ${kode} sudah digunakan.`);
    }
    if (input.id) {
      const mapel = store.subjects.find((s) => s.id === input.id);
      if (!mapel) throw new Error('Mata pelajaran tidak ditemukan.');
      const lama = { kode: mapel.kode, nama: mapel.nama };
      mapel.kode = kode;
      mapel.nama = nama;
      this.catat(store, aktor, {
        aksi: 'mapel.diubah',
        entitas: 'mapel',
        entitas_id: mapel.id,
        ringkasan: `Mengubah mata pelajaran ${lama.kode} — ${lama.nama} menjadi ${kode} — ${nama}`,
        data_lama: lama,
        data_baru: { kode, nama },
        hasil: 'selesai',
      });
    } else {
      const mapel: Subject = { id: uid(), kode, nama, created_at: now() };
      store.subjects.push(mapel);
      this.catat(store, aktor, {
        aksi: 'mapel.ditambah',
        entitas: 'mapel',
        entitas_id: mapel.id,
        ringkasan: `Menambah mata pelajaran ${kode} — ${nama}`,
        data_baru: { kode, nama },
        hasil: 'selesai',
      });
    }
    simpanStore(store);
  }

  async adminDeleteSubject(id: string): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const mapel = store.subjects.find((s) => s.id === id);
    if (!mapel) throw new Error('Mata pelajaran tidak ditemukan.');
    const dipakai =
      store.teaching_assignments.some((t) => t.subject_id === id) ||
      store.grade_submissions.some((s) => s.subject_id === id) ||
      store.grades.some((g) => g.subject_id === id) ||
      store.grade_change_requests.some((r) => r.subject_id === id);
    if (dipakai) throw new Error(`Mapel ${mapel.nama} sudah dipakai pada pemetaan atau nilai. Hapus pemetaan dan pastikan tidak ada nilai yang memakainya.`);
    store.subjects = store.subjects.filter((s) => s.id !== id);
    this.catat(store, aktor, {
      aksi: 'mapel.dihapus',
      entitas: 'mapel',
      entitas_id: id,
      ringkasan: `Menghapus mata pelajaran ${mapel.kode} — ${mapel.nama}`,
      data_lama: { kode: mapel.kode, nama: mapel.nama },
      hasil: 'selesai',
    });
    simpanStore(store);
  }

  // ---------- Pemetaan guru ----------

  async adminSaveTeachingAssignment(input: { class_id: string; subject_id: string; guru_id: string }): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const kelas = store.classes.find((c) => c.id === input.class_id);
    if (!kelas) throw new Error('Kelas tidak ditemukan.');
    tahunAktif(store, kelas.academic_year_id);
    const mapel = store.subjects.find((s) => s.id === input.subject_id);
    if (!mapel) throw new Error('Mata pelajaran tidak ditemukan.');
    const guru = cariProfil(store, input.guru_id);
    if (!guru || guru.role !== 'guru' || !guru.aktif) throw new Error('Akun guru tidak valid atau tidak aktif.');
    const bentrok = store.teaching_assignments.find((t) => t.class_id === input.class_id && t.subject_id === input.subject_id);
    if (bentrok) {
      throw new Error(`${mapel.nama} di kelas ${kelas.nama} sudah dipetakan ke ${namaGuru(store, bentrok.guru_id)}. Hapus pemetaan lama sebelum menggantinya.`);
    }
    if (store.teaching_assignments.some((t) => t.class_id === input.class_id && t.subject_id === input.subject_id && t.guru_id === input.guru_id)) {
      throw new Error('Pemetaan tersebut sudah ada.');
    }
    const pemetaan: TeachingAssignment = {
      id: uid(),
      class_id: input.class_id,
      subject_id: input.subject_id,
      guru_id: input.guru_id,
      created_at: now(),
    };
    store.teaching_assignments.push(pemetaan);
    this.catat(store, aktor, {
      aksi: 'pemetaan.ditambah',
      entitas: 'pemetaan',
      entitas_id: pemetaan.id,
      academic_year_id: kelas.academic_year_id,
      ringkasan: `Memetakan ${guru.nama} mengajar ${mapel.nama} di kelas ${kelas.nama}`,
      data_baru: { guru: guru.nama, mapel: mapel.nama, kelas: kelas.nama },
      hasil: 'selesai',
    });
    simpanStore(store);
  }

  async adminDeleteTeachingAssignment(id: string): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const ta = store.teaching_assignments.find((t) => t.id === id);
    if (!ta) throw new Error('Pemetaan tidak ditemukan.');
    const kelas = store.classes.find((c) => c.id === ta.class_id);
    if (kelas) tahunAktif(store, kelas.academic_year_id);
    const adaNilai =
      store.grade_submissions.some((s) => s.class_id === ta.class_id && s.subject_id === ta.subject_id) ||
      store.grades.some((g) => g.class_id === ta.class_id && g.subject_id === ta.subject_id) ||
      store.grade_change_requests.some((r) => r.class_id === ta.class_id && r.subject_id === ta.subject_id);
    if (adaNilai) {
      throw new Error('Pemetaan tidak dapat dihapus karena sudah ada pengajuan atau nilai untuk kelas dan mapel ini.');
    }
    store.teaching_assignments = store.teaching_assignments.filter((t) => t.id !== id);
    this.catat(store, aktor, {
      aksi: 'pemetaan.dihapus',
      entitas: 'pemetaan',
      entitas_id: id,
      academic_year_id: kelas?.academic_year_id ?? null,
      ringkasan: `Menghapus pemetaan ${namaGuru(store, ta.guru_id)} — ${namaMapel(store, ta.subject_id)} kelas ${namaKelas(store, ta.class_id)}`,
      data_lama: { guru: namaGuru(store, ta.guru_id), mapel: namaMapel(store, ta.subject_id), kelas: namaKelas(store, ta.class_id) },
      hasil: 'selesai',
    });
    simpanStore(store);
  }

  // ---------- Nilai: guru ----------

  async guruSaveGrades(input: {
    academic_year_id: string;
    class_id: string;
    subject_id: string;
    bulan: number;
    entries: GradeInputEntry[];
    mode: 'draft' | 'kirim';
  }): Promise<void> {
    const aktor = this.guru();
    const store = bacaStore();
    const kelas = store.classes.find((c) => c.id === input.class_id);
    if (!kelas || kelas.academic_year_id !== input.academic_year_id) throw new Error('Kelas tidak ditemukan pada tahun ajaran ini.');
    tahunAktif(store, input.academic_year_id);
    if (!Number.isInteger(input.bulan) || input.bulan < 1 || input.bulan > 12) throw new Error('Bulan tidak valid.');
    const pemetaan = store.teaching_assignments.find(
      (t) => t.class_id === input.class_id && t.subject_id === input.subject_id && t.guru_id === aktor.id,
    );
    if (!pemetaan) throw new Error('Akses ditolak: Anda tidak mengajar mata pelajaran ini di kelas tersebut.');
    const mapel = store.subjects.find((s) => s.id === input.subject_id);
    if (!mapel) throw new Error('Mata pelajaran tidak ditemukan.');

    const santriKelas = santriAktifKelas(store, input.academic_year_id, input.class_id);
    const idSah = new Set(santriKelas.map((s) => s.id));
    const tampung = new Map<string, number>();
    for (const entry of input.entries) {
      if (!idSah.has(entry.santri_id)) throw new Error('Ada santri yang tidak terdaftar aktif di kelas ini.');
      if (tampung.has(entry.santri_id)) throw new Error('Santri yang sama muncul lebih dari satu kali.');
      tampung.set(entry.santri_id, validasiNilai(entry.nilai));
    }
    if (input.mode === 'kirim') {
      if (santriKelas.length === 0) throw new Error('Belum ada santri aktif di kelas ini.');
      const belum = santriKelas.filter((s) => !tampung.has(s.id));
      if (belum.length > 0) {
        throw new Error(`Masih ada ${belum.length} santri yang belum diisi nilainya: ${belum.map((s) => s.nama).join(', ')}.`);
      }
    }

    let submission = store.grade_submissions.find(
      (s) => s.class_id === input.class_id && s.subject_id === input.subject_id && s.bulan === input.bulan,
    );
    if (submission?.status === 'disetujui') {
      throw new Error('Nilai untuk mapel dan bulan ini sudah disetujui. Gunakan fitur Perubahan Nilai.');
    }
    if (submission?.status === 'menunggu') {
      throw new Error('Pengajuan untuk mapel dan bulan ini sedang menunggu persetujuan admin.');
    }

    const waktu = now();
    const dataLama = submission ? snapshotEntries(store, submission.id) : null;
    const statusLama = submission?.status ?? null;
    if (!submission) {
      submission = {
        id: uid(),
        academic_year_id: input.academic_year_id,
        class_id: input.class_id,
        subject_id: input.subject_id,
        bulan: input.bulan,
        guru_id: aktor.id,
        status: 'draft',
        catatan: null,
        submitted_at: null,
        reviewed_by: null,
        reviewed_at: null,
        alasan_penolakan: null,
        created_at: waktu,
        updated_at: waktu,
      };
      store.grade_submissions.push(submission);
    }
    const statusBaru: PengajuanStatus = input.mode === 'kirim' ? 'menunggu' : 'draft';
    submission.guru_id = aktor.id;
    submission.status = statusBaru;
    submission.submitted_at = input.mode === 'kirim' ? waktu : null;
    submission.reviewed_by = null;
    submission.reviewed_at = null;
    submission.alasan_penolakan = null;
    submission.updated_at = waktu;

    store.grade_entries = store.grade_entries.filter((e) => e.submission_id !== submission!.id);
    for (const [santriId, nilai] of tampung) {
      const entry: GradeEntry = {
        id: uid(),
        submission_id: submission.id,
        santri_id: santriId,
        nilai,
        created_at: waktu,
        updated_at: waktu,
      };
      store.grade_entries.push(entry);
    }
    const dataBaru = snapshotEntries(store, submission.id);
    this.catat(store, aktor, {
      aksi: input.mode === 'kirim' ? 'nilai.diajukan' : 'nilai.draf_disimpan',
      entitas: 'nilai',
      entitas_id: submission.id,
      academic_year_id: input.academic_year_id,
      ringkasan:
        input.mode === 'kirim'
          ? `Mengajukan nilai ${mapel.nama} kelas ${kelas.nama} bulan ${input.bulan}`
          : `Menyimpan draf nilai ${mapel.nama} kelas ${kelas.nama} bulan ${input.bulan}`,
      data_lama: dataLama,
      data_baru: { status: statusBaru, status_sebelumnya: statusLama, entries: dataBaru },
      hasil: input.mode === 'kirim' ? 'menunggu' : 'draft',
    });
    simpanStore(store);
  }

  async guruSubmitGradeChange(input: {
    academic_year_id: string;
    class_id: string;
    subject_id: string;
    bulan: number;
    alasan: string;
    items: GradeChangeInputItem[];
  }): Promise<void> {
    const aktor = this.guru();
    const store = bacaStore();
    const kelas = store.classes.find((c) => c.id === input.class_id);
    if (!kelas || kelas.academic_year_id !== input.academic_year_id) throw new Error('Kelas tidak ditemukan pada tahun ajaran ini.');
    tahunAktif(store, input.academic_year_id);
    const pemetaan = store.teaching_assignments.find(
      (t) => t.class_id === input.class_id && t.subject_id === input.subject_id && t.guru_id === aktor.id,
    );
    if (!pemetaan) throw new Error('Akses ditolak: Anda tidak mengajar mata pelajaran ini di kelas tersebut.');
    const mapel = store.subjects.find((s) => s.id === input.subject_id);
    if (!mapel) throw new Error('Mata pelajaran tidak ditemukan.');
    const alasan = input.alasan.trim();
    if (alasan.length < 5) throw new Error('Alasan perubahan wajib diisi (minimal 5 karakter).');
    if (!input.items.length) throw new Error('Tidak ada nilai yang diubah.');
    const sudahAda = store.grade_change_requests.find(
      (r) =>
        r.class_id === input.class_id &&
        r.subject_id === input.subject_id &&
        r.bulan === input.bulan &&
        r.status === 'menunggu',
    );
    if (sudahAda) throw new Error('Masih ada pengajuan perubahan yang menunggu untuk mapel dan bulan ini.');

    const idSah = new Set(
      store.grades
        .filter((g) => g.academic_year_id === input.academic_year_id && g.class_id === input.class_id && g.subject_id === input.subject_id && g.bulan === input.bulan)
        .map((g) => g.santri_id),
    );
    const dipakai = new Set<string>();
    const items: GradeChangeItem[] = [];
    const requestId = uid();
    for (const item of input.items) {
      if (!idSah.has(item.santri_id)) throw new Error('Ada santri yang belum memiliki nilai disetujui untuk mapel dan bulan ini.');
      if (dipakai.has(item.santri_id)) throw new Error('Santri yang sama muncul lebih dari satu kali.');
      dipakai.add(item.santri_id);
      const grade = store.grades.find(
        (g) => g.academic_year_id === input.academic_year_id && g.class_id === input.class_id && g.subject_id === input.subject_id && g.bulan === input.bulan && g.santri_id === item.santri_id,
      )!;
      const lama = bulatkan(Number(grade.nilai));
      const baru = validasiNilai(item.nilai_baru, `Nilai baru ${namaSantri(store, item.santri_id)}`);
      if (Math.abs(bulatkan(Number(item.nilai_lama)) - lama) > 0.004) {
        throw new Error(`Nilai lama ${namaSantri(store, item.santri_id)} tidak sesuai dengan data terbaru. Muat ulang halaman.`);
      }
      if (baru === lama) throw new Error(`Nilai baru ${namaSantri(store, item.santri_id)} sama dengan nilai lama.`);
      items.push({ id: uid(), request_id: requestId, santri_id: item.santri_id, nilai_lama: lama, nilai_baru: baru });
    }
    const waktu = now();
    const request: GradeChangeRequest = {
      id: requestId,
      academic_year_id: input.academic_year_id,
      class_id: input.class_id,
      subject_id: input.subject_id,
      bulan: input.bulan,
      guru_id: aktor.id,
      status: 'menunggu',
      alasan,
      submitted_at: waktu,
      reviewed_by: null,
      reviewed_at: null,
      alasan_penolakan: null,
      created_at: waktu,
    };
    store.grade_change_requests.push(request);
    store.grade_change_items.push(...items);
    this.catat(store, aktor, {
      aksi: 'nilai.perubahan_diajukan',
      entitas: 'nilai',
      entitas_id: requestId,
      academic_year_id: input.academic_year_id,
      ringkasan: `Mengajukan perubahan nilai ${mapel.nama} kelas ${kelas.nama} bulan ${input.bulan} (${items.length} santri)`,
      data_lama: { items: items.map((i) => ({ santri_id: i.santri_id, nama: namaSantri(store, i.santri_id), nilai: i.nilai_lama })) },
      data_baru: { items: items.map((i) => ({ santri_id: i.santri_id, nama: namaSantri(store, i.santri_id), nilai: i.nilai_baru })) },
      hasil: 'menunggu',
      keterangan: alasan,
    });
    simpanStore(store);
  }

  // ---------- Nilai: admin ----------

  async adminDecideGradeSubmission(id: string, decision: Keputusan, alasan: string | null): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const submission = store.grade_submissions.find((s) => s.id === id);
    if (!submission) throw new Error('Pengajuan nilai tidak ditemukan.');
    tahunAktif(store, submission.academic_year_id);
    if (submission.status !== 'menunggu') throw new Error('Pengajuan ini sudah diproses.');
    const waktu = now();
    const entries = snapshotEntries(store, submission.id);
    const kelas = namaKelas(store, submission.class_id);
    const mapel = namaMapel(store, submission.subject_id);
    if (decision === 'tolak') {
      const catatan = (alasan ?? '').trim();
      if (catatan.length < 3) throw new Error('Alasan penolakan wajib diisi.');
      submission.status = 'ditolak';
      submission.reviewed_by = aktor.id;
      submission.reviewed_at = waktu;
      submission.alasan_penolakan = catatan;
      submission.updated_at = waktu;
      this.catat(store, aktor, {
        aksi: 'nilai.ditolak',
        entitas: 'nilai',
        entitas_id: submission.id,
        academic_year_id: submission.academic_year_id,
        ringkasan: `Menolak nilai ${mapel} kelas ${kelas} bulan ${submission.bulan}`,
        data_lama: { status: 'menunggu', entries },
        data_baru: { status: 'ditolak' },
        hasil: 'ditolak',
        keterangan: catatan,
      });
    } else {
      if (entries.length === 0) throw new Error('Pengajuan tidak memiliki rincian nilai.');
      for (const entry of store.grade_entries.filter((e) => e.submission_id === submission.id)) {
        const existing = store.grades.find(
          (g) =>
            g.academic_year_id === submission.academic_year_id &&
            g.santri_id === entry.santri_id &&
            g.subject_id === submission.subject_id &&
            g.bulan === submission.bulan,
        );
        if (existing) {
          existing.nilai = entry.nilai;
          existing.class_id = submission.class_id;
          existing.submission_id = submission.id;
          existing.diinput_oleh = submission.guru_id;
          existing.updated_at = waktu;
        } else {
          const grade: Grade = {
            id: uid(),
            academic_year_id: submission.academic_year_id,
            class_id: submission.class_id,
            subject_id: submission.subject_id,
            bulan: submission.bulan,
            santri_id: entry.santri_id,
            nilai: entry.nilai,
            submission_id: submission.id,
            diinput_oleh: submission.guru_id,
            diperbarui_oleh: null,
            created_at: waktu,
            updated_at: waktu,
          };
          store.grades.push(grade);
        }
      }
      submission.status = 'disetujui';
      submission.reviewed_by = aktor.id;
      submission.reviewed_at = waktu;
      submission.alasan_penolakan = null;
      submission.updated_at = waktu;
      this.catat(store, aktor, {
        aksi: 'nilai.disetujui',
        entitas: 'nilai',
        entitas_id: submission.id,
        academic_year_id: submission.academic_year_id,
        ringkasan: `Menyetujui nilai ${mapel} kelas ${kelas} bulan ${submission.bulan}`,
        data_lama: { status: 'menunggu', entries },
        data_baru: { status: 'disetujui', entries },
        hasil: 'disetujui',
      });
    }
    simpanStore(store);
  }

  async adminDecideGradeChange(id: string, decision: Keputusan, alasan: string | null): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const request = store.grade_change_requests.find((r) => r.id === id);
    if (!request) throw new Error('Pengajuan perubahan nilai tidak ditemukan.');
    tahunAktif(store, request.academic_year_id);
    if (request.status !== 'menunggu') throw new Error('Pengajuan ini sudah diproses.');
    const waktu = now();
    const items = store.grade_change_items.filter((i) => i.request_id === id);
    const kelas = namaKelas(store, request.class_id);
    const mapel = namaMapel(store, request.subject_id);
    const dataItems = (key: 'nilai_lama' | 'nilai_baru') =>
      items.map((i) => ({ santri_id: i.santri_id, nama: namaSantri(store, i.santri_id), nilai: i[key] }));
    if (decision === 'tolak') {
      const catatan = (alasan ?? '').trim();
      if (catatan.length < 3) throw new Error('Alasan penolakan wajib diisi.');
      request.status = 'ditolak';
      request.reviewed_by = aktor.id;
      request.reviewed_at = waktu;
      request.alasan_penolakan = catatan;
      this.catat(store, aktor, {
        aksi: 'nilai.perubahan_ditolak',
        entitas: 'nilai',
        entitas_id: request.id,
        academic_year_id: request.academic_year_id,
        ringkasan: `Menolak perubahan nilai ${mapel} kelas ${kelas} bulan ${request.bulan}`,
        data_lama: { items: dataItems('nilai_lama') },
        data_baru: { items: dataItems('nilai_baru') },
        hasil: 'ditolak',
        keterangan: catatan,
      });
    } else {
      for (const item of items) {
        const grade = store.grades.find(
          (g) =>
            g.academic_year_id === request.academic_year_id &&
            g.class_id === request.class_id &&
            g.subject_id === request.subject_id &&
            g.bulan === request.bulan &&
            g.santri_id === item.santri_id,
        );
        if (!grade) throw new Error(`Nilai ${namaSantri(store, item.santri_id)} tidak ditemukan. Data mungkin sudah berubah.`);
        if (Math.abs(bulatkan(Number(grade.nilai)) - bulatkan(Number(item.nilai_lama))) > 0.004) {
          throw new Error(`Nilai ${namaSantri(store, item.santri_id)} sudah berubah sejak pengajuan dibuat. Tolak pengajuan ini.`);
        }
        grade.nilai = item.nilai_baru;
        grade.diperbarui_oleh = aktor.id;
        grade.updated_at = waktu;
      }
      request.status = 'disetujui';
      request.reviewed_by = aktor.id;
      request.reviewed_at = waktu;
      request.alasan_penolakan = null;
      this.catat(store, aktor, {
        aksi: 'nilai.perubahan_disetujui',
        entitas: 'nilai',
        entitas_id: request.id,
        academic_year_id: request.academic_year_id,
        ringkasan: `Menyetujui perubahan nilai ${mapel} kelas ${kelas} bulan ${request.bulan} (${items.length} santri)`,
        data_lama: { items: dataItems('nilai_lama') },
        data_baru: { items: dataItems('nilai_baru') },
        hasil: 'disetujui',
        keterangan: request.alasan,
      });
    }
    simpanStore(store);
  }

  // ---------- Santri langsung oleh admin ----------

  private tambahSantriInternal(
    store: LocalStore,
    aktor: Profile,
    data: { nis: string; nama: string; classId: string; status: SantriStatus; catatan: string | null; sumber: StatusHistory['sumber']; yearId: string },
  ): { santri: Santri; baru: ReturnType<typeof snapshotSantri> } {
    const nis = normNis(data.nis);
    const nama = data.nama.trim();
    if (!nis) throw new Error('NIS wajib diisi.');
    if (!nama) throw new Error('Nama santri wajib diisi.');
    if (nisDipakai(store, nis)) throw new Error(`NIS ${nis} sudah terdaftar. NIS tidak boleh dobel.`);
    const kelas = store.classes.find((c) => c.id === data.classId);
    if (!kelas || kelas.academic_year_id !== data.yearId) throw new Error('Kelas tidak ditemukan pada tahun ajaran aktif.');
    const waktu = now();
    const santri: Santri = {
      id: uid(),
      nis,
      nama,
      status: data.status,
      class_id: kelas.id,
      deleted_at: null,
      deleted_by: null,
      created_at: waktu,
      updated_at: waktu,
      created_by: aktor.id,
      updated_by: aktor.id,
    };
    store.santri.push(santri);
    const enrollment: Enrollment = {
      id: uid(),
      santri_id: santri.id,
      academic_year_id: data.yearId,
      class_id: kelas.id,
      created_at: waktu,
    };
    store.santri_enrollments.push(enrollment);
    store.santri_status_history.push({
      id: uid(),
      santri_id: santri.id,
      status_lama: null,
      status_baru: data.status,
      catatan: data.catatan || (data.sumber === 'import' ? 'Impor data santri' : data.sumber === 'request' ? 'Ditambahkan melalui permintaan wali kelas' : 'Santri baru'),
      diubah_oleh: aktor.id,
      diubah_pada: waktu,
      academic_year_id: data.yearId,
      sumber: data.sumber,
    });
    return { santri, baru: snapshotSantri(store, santri, data.yearId) };
  }

  async adminSaveSantri(input: SantriSaveInput): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const kelas = store.classes.find((c) => c.id === input.class_id);
    if (!kelas) throw new Error('Kelas wajib dipilih.');
    const year = tahunAktif(store, kelas.academic_year_id);
    const status = statusSah(input.status);
    const nis = normNis(input.nis);
    const nama = input.nama.trim();
    if (!nis) throw new Error('NIS wajib diisi.');
    if (!nama) throw new Error('Nama santri wajib diisi.');
    if (nisDipakai(store, nis, input.id)) throw new Error(`NIS ${nis} sudah terdaftar. NIS tidak boleh dobel.`);

    if (input.id) {
      const santri = store.santri.find((s) => s.id === input.id);
      if (!santri || santri.deleted_at) throw new Error('Santri tidak ditemukan.');
      const lama = snapshotSantri(store, santri, year.id);
      const statusLama = santri.status;
      const catatan = (input.catatan ?? '').trim();
      if (status !== statusLama && !catatan) throw new Error('Catatan wajib diisi saat mengubah status santri.');
      const waktu = now();
      santri.nis = nis;
      santri.nama = nama;
      santri.status = status;
      santri.class_id = kelas.id;
      santri.updated_at = waktu;
      santri.updated_by = aktor.id;
      const enrollment = store.santri_enrollments.find((e) => e.santri_id === santri.id && e.academic_year_id === year.id);
      if (enrollment) enrollment.class_id = kelas.id;
      else {
        store.santri_enrollments.push({ id: uid(), santri_id: santri.id, academic_year_id: year.id, class_id: kelas.id, created_at: waktu });
      }
      if (status !== statusLama) {
        store.santri_status_history.push({
          id: uid(),
          santri_id: santri.id,
          status_lama: statusLama,
          status_baru: status,
          catatan,
          diubah_oleh: aktor.id,
          diubah_pada: waktu,
          academic_year_id: year.id,
          sumber: 'langsung',
        });
      }
      this.catat(store, aktor, {
        aksi: 'santri.diubah',
        entitas: 'santri',
        entitas_id: santri.id,
        santri_id: santri.id,
        academic_year_id: year.id,
        ringkasan: `Mengubah data santri ${lama.nama} (${lama.nis})${status !== statusLama ? ` — status ${statusLama} menjadi ${status}` : ''}`,
        data_lama: lama,
        data_baru: snapshotSantri(store, santri, year.id),
        hasil: 'selesai',
        keterangan: catatan || null,
      });
    } else {
      const { santri, baru } = this.tambahSantriInternal(store, aktor, {
        nis,
        nama,
        classId: kelas.id,
        status,
        catatan: (input.catatan ?? '').trim() || 'Santri baru',
        sumber: 'langsung',
        yearId: year.id,
      });
      this.catat(store, aktor, {
        aksi: 'santri.ditambah',
        entitas: 'santri',
        entitas_id: santri.id,
        santri_id: santri.id,
        academic_year_id: year.id,
        ringkasan: `Menambah santri ${nama} (${nis}) di kelas ${kelas.nama}`,
        data_baru: baru,
        hasil: 'selesai',
      });
    }
    simpanStore(store);
  }

  async adminDeleteSantri(id: string, alasan: string): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const santri = store.santri.find((s) => s.id === id);
    if (!santri || santri.deleted_at) throw new Error('Santri tidak ditemukan.');
    const catatan = alasan.trim();
    if (catatan.length < 3) throw new Error('Alasan penghapusan wajib diisi.');
    const year = store.academic_years.find((y) => y.id === santri.class_id) ?? store.academic_years.find((y) => y.status === 'aktif') ?? null;
    const yearId = year?.id ?? null;
    if (yearId) {
      const kelasSantri = kelasDariEnrollment(store, santri.id, yearId);
      if (kelasSantri) tahunAktif(store, kelasSantri.academic_year_id);
    }
    const lama = snapshotSantri(store, santri, yearId);
    const waktu = now();
    santri.deleted_at = waktu;
    santri.deleted_by = aktor.id;
    santri.updated_at = waktu;
    santri.updated_by = aktor.id;
    this.catat(store, aktor, {
      aksi: 'santri.dihapus',
      entitas: 'santri',
      entitas_id: santri.id,
      santri_id: santri.id,
      academic_year_id: yearId,
      ringkasan: `Menghapus data santri ${santri.nama} (${santri.nis})`,
      data_lama: lama,
      data_baru: null,
      hasil: 'selesai',
      keterangan: catatan,
    });
    simpanStore(store);
  }

  async adminImportSantri(academicYearId: string, rows: ImportSantriRow[]): Promise<ImportResult> {
    const aktor = this.admin();
    const store = bacaStore();
    const year = tahunAktif(store, academicYearId);
    const hasil: ImportResult = { berhasil: 0, gagal: [] };
    const kelasTahun = store.classes.filter((c) => c.academic_year_id === year.id);
    const disisipkan: { baris: number; nis: string; nama: string; kelas: string; status: string }[] = [];
    for (const row of rows) {
      try {
        const nis = normNis(row.nis ?? '');
        const nama = (row.nama ?? '').trim();
        const namaKelasInput = (row.kelas ?? '').trim().toLowerCase();
        const statusInput = (row.status ?? '').trim().toLowerCase() || 'aktif';
        if (!nis) throw new Error('NIS kosong.');
        if (!nama) throw new Error('Nama kosong.');
        const kelas = kelasTahun.find((c) => c.nama.toLowerCase() === namaKelasInput);
        if (!kelas) throw new Error(`Kelas "${row.kelas}" tidak ditemukan di tahun ajaran ${year.nama}.`);
        const status = statusSah(statusInput);
        const { baru } = this.tambahSantriInternal(store, aktor, {
          nis,
          nama,
          classId: kelas.id,
          status,
          catatan: 'Impor data santri',
          sumber: 'import',
          yearId: year.id,
        });
        hasil.berhasil += 1;
        disisipkan.push({ baris: row.baris, nis: baru.nis, nama: baru.nama, kelas: baru.kelas ?? '', status: baru.status });
      } catch (e) {
        hasil.gagal.push({ baris: row.baris, nis: row.nis ?? '', alasan: e instanceof Error ? e.message : 'Baris tidak valid.' });
      }
    }
    if (hasil.berhasil > 0) {
      this.catat(store, aktor, {
        aksi: 'santri.diimpor',
        entitas: 'santri',
        academic_year_id: year.id,
        ringkasan: `Mengimpor ${hasil.berhasil} santri ke tahun ajaran ${year.nama}${hasil.gagal.length ? ` (${hasil.gagal.length} baris dilewati)` : ''}`,
        data_baru: { berhasil: hasil.berhasil, gagal: hasil.gagal, santri: disisipkan },
        hasil: 'selesai',
      });
    }
    simpanStore(store);
    return hasil;
  }

  async adminPromoteStudents(input: { from_year: string; from_class: string; to_year: string; to_class: string }): Promise<number> {
    const aktor = this.admin();
    const store = bacaStore();
    const asal = tahunAjaran(store, input.from_year);
    const tujuan = tahunAktif(store, input.to_year);
    if (asal.id === tujuan.id) throw new Error('Tahun ajaran asal dan tujuan harus berbeda.');
    const kelasAsal = store.classes.find((c) => c.id === input.from_class && c.academic_year_id === asal.id);
    if (!kelasAsal) throw new Error('Kelas asal tidak ditemukan pada tahun ajaran asal.');
    const kelasTujuan = store.classes.find((c) => c.id === input.to_class && c.academic_year_id === tujuan.id);
    if (!kelasTujuan) throw new Error('Kelas tujuan tidak ditemukan pada tahun ajaran tujuan.');
    const ids = new Set(
      store.santri_enrollments.filter((e) => e.academic_year_id === asal.id && e.class_id === kelasAsal.id).map((e) => e.santri_id),
    );
    const dipindah = store.santri.filter((s) => ids.has(s.id) && s.status === 'aktif' && !s.deleted_at);
    if (dipindah.length === 0) throw new Error(`Tidak ada santri aktif di kelas ${kelasAsal.nama} tahun ajaran ${asal.nama}.`);
    const waktu = now();
    for (const s of dipindah) {
      const enrollment = store.santri_enrollments.find((e) => e.santri_id === s.id && e.academic_year_id === tujuan.id);
      if (enrollment) enrollment.class_id = kelasTujuan.id;
      else {
        store.santri_enrollments.push({
          id: uid(),
          santri_id: s.id,
          academic_year_id: tujuan.id,
          class_id: kelasTujuan.id,
          created_at: waktu,
        });
      }
      s.class_id = kelasTujuan.id;
      s.updated_at = waktu;
      s.updated_by = aktor.id;
    }
    this.catat(store, aktor, {
      aksi: 'santri.kenaikan_kelas',
      entitas: 'santri',
      academic_year_id: tujuan.id,
      ringkasan: `Menaikkan ${dipindah.length} santri dari ${asal.nama} kelas ${kelasAsal.nama} ke ${tujuan.nama} kelas ${kelasTujuan.nama}`,
      data_lama: { tahun: asal.nama, kelas: kelasAsal.nama, santri: dipindah.map((s) => ({ nis: s.nis, nama: s.nama })) },
      data_baru: { tahun: tujuan.nama, kelas: kelasTujuan.nama, jumlah: dipindah.length },
      hasil: 'selesai',
    });
    simpanStore(store);
    return dipindah.length;
  }

  // ---------- Permintaan santri oleh wali kelas ----------

  async waliSubmitSantriRequest(input: SantriRequestInput): Promise<void> {
    const aktor = this.wali();
    const store = bacaStore();
    const year = tahunAktif(store, input.academic_year_id);
    const kelasWali = store.classes.find((c) => c.academic_year_id === year.id && c.wali_kelas_id === aktor.id);
    if (!kelasWali) throw new Error('Anda belum dipetakan sebagai wali kelas di tahun ajaran aktif. Hubungi admin.');
    const alasan = (input.alasan ?? '').trim();
    const waktu = now();

    if (input.request_type === 'tambah') {
      const nis = normNis(input.payload.nis ?? '');
      const nama = (input.payload.nama ?? '').trim();
      if (!nis) throw new Error('NIS wajib diisi.');
      if (!nama) throw new Error('Nama santri wajib diisi.');
      if (nisDipakai(store, nis)) throw new Error(`NIS ${nis} sudah terdaftar. NIS tidak boleh dobel.`);
      const request: SantriRequest = {
        id: uid(),
        academic_year_id: year.id,
        request_type: 'tambah',
        santri_id: null,
        class_id: kelasWali.id,
        diajukan_oleh: aktor.id,
        status: 'menunggu',
        payload: { nis, nama, status: 'aktif' },
        data_lama: null,
        alasan: alasan || null,
        submitted_at: waktu,
        reviewed_by: null,
        reviewed_at: null,
        alasan_penolakan: null,
      };
      store.santri_requests.push(request);
      this.catat(store, aktor, {
        aksi: 'santri_request.diajukan',
        entitas: 'permintaan_santri',
        entitas_id: request.id,
        academic_year_id: year.id,
        ringkasan: `Mengajukan penambahan santri ${nama} (${nis}) di kelas ${kelasWali.nama}`,
        data_lama: null,
        data_baru: { jenis: 'tambah', nis, nama, kelas: kelasWali.nama, status: 'aktif' },
        hasil: 'menunggu',
        keterangan: alasan || null,
      });
    } else if (input.request_type === 'edit') {
      if (!input.santri_id) throw new Error('Santri yang akan diedit tidak ditemukan.');
      const santri = store.santri.find((s) => s.id === input.santri_id);
      if (!santri || santri.deleted_at) throw new Error('Santri tidak ditemukan.');
      const enrollment = store.santri_enrollments.find((e) => e.santri_id === santri.id && e.academic_year_id === year.id);
      if (!enrollment || enrollment.class_id !== kelasWali.id) throw new Error('Anda hanya dapat mengajukan perubahan untuk santri di kelas yang Anda wali.');
      if (alasan.length < 3) throw new Error('Alasan perubahan wajib diisi.');
      const nis = normNis(input.payload.nis ?? '');
      const nama = (input.payload.nama ?? '').trim();
      const status = statusSah(input.payload.status ?? santri.status);
      const catatanStatus = (input.payload.catatan_status ?? '').trim();
      if (!nis) throw new Error('NIS wajib diisi.');
      if (!nama) throw new Error('Nama santri wajib diisi.');
      if (nisDipakai(store, nis, santri.id)) throw new Error(`NIS ${nis} sudah digunakan santri lain.`);
      if (status !== santri.status && !catatanStatus) throw new Error('Catatan wajib diisi saat mengubah status santri.');
      if (nis === santri.nis && nama === santri.nama && status === santri.status) throw new Error('Tidak ada perubahan data yang diajukan.');
      const adaPending = store.santri_requests.some((r) => r.santri_id === santri.id && r.status === 'menunggu');
      if (adaPending) throw new Error('Masih ada permintaan yang menunggu persetujuan untuk santri ini.');
      const lama = snapshotSantri(store, santri, year.id);
      const request: SantriRequest = {
        id: uid(),
        academic_year_id: year.id,
        request_type: 'edit',
        santri_id: santri.id,
        class_id: kelasWali.id,
        diajukan_oleh: aktor.id,
        status: 'menunggu',
        payload: { nis, nama, status, catatan_status: catatanStatus || undefined },
        data_lama: { ...lama },
        alasan,
        submitted_at: waktu,
        reviewed_by: null,
        reviewed_at: null,
        alasan_penolakan: null,
      };
      store.santri_requests.push(request);
      this.catat(store, aktor, {
        aksi: 'santri_request.diajukan',
        entitas: 'permintaan_santri',
        entitas_id: request.id,
        santri_id: santri.id,
        academic_year_id: year.id,
        ringkasan: `Mengajukan perubahan data santri ${santri.nama} (${kelasWali.nama})`,
        data_lama: lama,
        data_baru: { jenis: 'edit', nis, nama, kelas: kelasWali.nama, status },
        hasil: 'menunggu',
        keterangan: alasan,
      });
    } else if (input.request_type === 'hapus') {
      if (!input.santri_id) throw new Error('Santri yang akan dihapus tidak ditemukan.');
      const santri = store.santri.find((s) => s.id === input.santri_id);
      if (!santri || santri.deleted_at) throw new Error('Santri tidak ditemukan.');
      const enrollment = store.santri_enrollments.find((e) => e.santri_id === santri.id && e.academic_year_id === year.id);
      if (!enrollment || enrollment.class_id !== kelasWali.id) throw new Error('Anda hanya dapat mengajukan penghapusan untuk santri di kelas yang Anda wali.');
      if (alasan.length < 3) throw new Error('Alasan penghapusan wajib diisi.');
      const adaPending = store.santri_requests.some((r) => r.santri_id === santri.id && r.status === 'menunggu');
      if (adaPending) throw new Error('Masih ada permintaan yang menunggu persetujuan untuk santri ini.');
      const lama = snapshotSantri(store, santri, year.id);
      const request: SantriRequest = {
        id: uid(),
        academic_year_id: year.id,
        request_type: 'hapus',
        santri_id: santri.id,
        class_id: kelasWali.id,
        diajukan_oleh: aktor.id,
        status: 'menunggu',
        payload: {},
        data_lama: { ...lama },
        alasan,
        submitted_at: waktu,
        reviewed_by: null,
        reviewed_at: null,
        alasan_penolakan: null,
      };
      store.santri_requests.push(request);
      this.catat(store, aktor, {
        aksi: 'santri_request.diajukan',
        entitas: 'permintaan_santri',
        entitas_id: request.id,
        santri_id: santri.id,
        academic_year_id: year.id,
        ringkasan: `Mengajukan penghapusan santri ${santri.nama} (${santri.nis}) dari kelas ${kelasWali.nama}`,
        data_lama: lama,
        data_baru: { jenis: 'hapus' },
        hasil: 'menunggu',
        keterangan: alasan,
      });
    } else if (input.request_type === 'naik_kelas') {
      if (!input.santri_id) throw new Error('Santri yang akan dinaikkan tidak ditemukan.');
      const santri = store.santri.find((s) => s.id === input.santri_id);
      if (!santri || santri.deleted_at) throw new Error('Santri tidak ditemukan.');
      const fromYearId = (input.payload.from_year_id ?? '').trim();
      const fromClassId = (input.payload.from_class_id ?? '').trim();
      if (!fromYearId || !fromClassId) throw new Error('Tahun ajaran dan kelas asal wajib diisi.');
      const fromYear = store.academic_years.find((y) => y.id === fromYearId);
      if (!fromYear) throw new Error('Tahun ajaran asal tidak ditemukan.');
      const fromKelas = store.classes.find((c) => c.id === fromClassId && c.academic_year_id === fromYear.id);
      if (!fromKelas) throw new Error('Kelas asal tidak ditemukan pada tahun ajaran asal.');
      if (fromKelas.wali_kelas_id !== aktor.id) throw new Error('Anda hanya dapat mengajukan kenaikan untuk kelas yang Anda wali.');
      const enrollment = store.santri_enrollments.find((e) => e.santri_id === santri.id && e.academic_year_id === fromYear.id);
      if (!enrollment || enrollment.class_id !== fromKelas.id) throw new Error('Santri tidak terdaftar di kelas yang Anda wali pada tahun ajaran asal.');
      if (santri.status !== 'aktif') throw new Error('Hanya santri aktif yang dapat dinaikkan.');
      const adaPending = store.santri_requests.some((r) => r.santri_id === santri.id && r.status === 'menunggu');
      if (adaPending) throw new Error('Masih ada permintaan yang menunggu persetujuan untuk santri ini.');
      const tujuanYear = year; // active year
      const toClassId = (input.payload.to_class_id ?? '').trim();
      const tujuanKelas = store.classes.find((c) => c.id === toClassId && c.academic_year_id === tujuanYear.id);
      if (!tujuanKelas) throw new Error('Kelas tujuan tidak ditemukan pada tahun ajaran aktif.');
      const lama = snapshotSantri(store, santri, fromYear.id);
      const request: SantriRequest = {
        id: uid(),
        academic_year_id: tujuanYear.id,
        request_type: 'naik_kelas',
        santri_id: santri.id,
        class_id: tujuanKelas.id,
        diajukan_oleh: aktor.id,
        status: 'menunggu',
        payload: { from_year_id: fromYear.id, from_class_id: fromKelas.id, to_class_id: tujuanKelas.id },
        data_lama: { ...lama, kelas_asal: fromKelas.nama, tahun_asal: fromYear.nama },
        alasan: (input.alasan ?? '').trim() || null,
        submitted_at: waktu,
        reviewed_by: null,
        reviewed_at: null,
        alasan_penolakan: null,
      };
      // fix class_id target
      store.santri_requests.push(request);
      this.catat(store, aktor, {
        aksi: 'santri_request.diajukan',
        entitas: 'permintaan_santri',
        entitas_id: request.id,
        santri_id: santri.id,
        academic_year_id: tujuanYear.id,
        ringkasan: `Mengajukan kenaikan santri ${santri.nama} (${santri.nis}) dari ${fromYear.nama} kelas ${fromKelas.nama} ke ${tujuanYear.nama}`,
        data_lama: lama,
        data_baru: { jenis: 'naik_kelas', from_year: fromYear.nama, from_class: fromKelas.nama, to_year: tujuanYear.nama },
        hasil: 'menunggu',
        keterangan: request.alasan,
      });
    }
    simpanStore(store);
  }

  async adminDecideSantriRequest(id: string, decision: Keputusan, alasan: string | null): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const request = store.santri_requests.find((r) => r.id === id);
    if (!request) throw new Error('Permintaan santri tidak ditemukan.');
    const year = tahunAktif(store, request.academic_year_id);
    if (request.status !== 'menunggu') throw new Error('Permintaan ini sudah diproses.');
    const kelas = store.classes.find((c) => c.id === request.class_id);
    if (!kelas || kelas.academic_year_id !== year.id) throw new Error('Kelas permintaan tidak ditemukan pada tahun ajaran ini.');
    const waktu = now();
    const pengaju = cariProfil(store, request.diajukan_oleh)?.nama ?? 'Wali kelas';
    const labelJenis =
      request.request_type === 'tambah'
        ? 'penambahan'
        : request.request_type === 'edit'
          ? 'perubahan'
          : request.request_type === 'naik_kelas'
            ? 'kenaikan kelas'
            : 'penghapusan';

    if (decision === 'tolak') {
      const catatan = (alasan ?? '').trim();
      if (catatan.length < 3) throw new Error('Alasan penolakan wajib diisi.');
      request.status = 'ditolak';
      request.reviewed_by = aktor.id;
      request.reviewed_at = waktu;
      request.alasan_penolakan = catatan;
      this.catat(store, aktor, {
        aksi: 'santri_request.ditolak',
        entitas: 'permintaan_santri',
        entitas_id: request.id,
        santri_id: request.santri_id,
        academic_year_id: year.id,
        ringkasan: `Menolak permintaan ${labelJenis} santri dari ${pengaju} (kelas ${kelas.nama})`,
        data_lama: request.data_lama,
        data_baru: null,
        hasil: 'ditolak',
        keterangan: catatan,
      });
      simpanStore(store);
      return;
    }

    let santriTerkaitId: string | null = request.santri_id;
    let dataLama: unknown = request.data_lama;
    let dataBaru: Record<string, unknown> = {};
    let namaUntukRingkasan = '';
    let nisUntukRingkasan = '';

    if (request.request_type === 'tambah') {
      const nis = normNis(request.payload.nis ?? '');
      const nama = (request.payload.nama ?? '').trim();
      const { santri, baru } = this.tambahSantriInternal(store, aktor, {
        nis,
        nama,
        classId: kelas.id,
        status: 'aktif',
        catatan: request.alasan || 'Ditambahkan melalui permintaan wali kelas',
        sumber: 'request',
        yearId: year.id,
      });
      santriTerkaitId = santri.id;
      request.santri_id = santri.id;
      dataLama = null;
      dataBaru = { ...baru, jenis: 'tambah' };
      namaUntukRingkasan = santri.nama;
      nisUntukRingkasan = santri.nis;
    } else if (request.request_type === 'edit') {
      const santri = store.santri.find((s) => s.id === request.santri_id);
      if (!santri || santri.deleted_at) throw new Error('Santri sudah tidak ada atau sudah dihapus. Tolak permintaan ini.');
      const nis = normNis(request.payload.nis ?? santri.nis);
      const nama = (request.payload.nama ?? santri.nama).trim();
      const status = statusSah(request.payload.status ?? santri.status);
      if (nisDipakai(store, nis, santri.id)) throw new Error(`NIS ${nis} sudah digunakan santri lain. Tolak permintaan ini.`);
      dataLama = snapshotSantri(store, santri, year.id);
      const statusLama = santri.status;
      santri.nis = nis;
      santri.nama = nama;
      santri.status = status;
      santri.class_id = kelas.id;
      santri.updated_at = waktu;
      santri.updated_by = aktor.id;
      const enrollment = store.santri_enrollments.find((e) => e.santri_id === santri.id && e.academic_year_id === year.id);
      if (enrollment) enrollment.class_id = kelas.id;
      else {
        store.santri_enrollments.push({ id: uid(), santri_id: santri.id, academic_year_id: year.id, class_id: kelas.id, created_at: waktu });
      }
      if (status !== statusLama) {
        store.santri_status_history.push({
          id: uid(),
          santri_id: santri.id,
          status_lama: statusLama,
          status_baru: status,
          catatan: request.payload.catatan_status || request.alasan || 'Perubahan status melalui permintaan wali kelas',
          diubah_oleh: aktor.id,
          diubah_pada: waktu,
          academic_year_id: year.id,
          sumber: 'request',
        });
      }
      dataBaru = { ...snapshotSantri(store, santri, year.id), jenis: 'edit' };
      namaUntukRingkasan = santri.nama;
      nisUntukRingkasan = santri.nis;
    } else if (request.request_type === 'hapus') {
      const santri = store.santri.find((s) => s.id === request.santri_id);
      if (!santri || santri.deleted_at) throw new Error('Santri sudah tidak ada atau sudah dihapus. Tolak permintaan ini.');
      dataLama = snapshotSantri(store, santri, year.id);
      santri.deleted_at = waktu;
      santri.deleted_by = aktor.id;
      santri.updated_at = waktu;
      santri.updated_by = aktor.id;
      dataBaru = { jenis: 'hapus', nis: santri.nis, nama: santri.nama };
      namaUntukRingkasan = santri.nama;
      nisUntukRingkasan = santri.nis;
    } else if (request.request_type === 'naik_kelas') {
      const santri = store.santri.find((s) => s.id === request.santri_id);
      if (!santri || santri.deleted_at) throw new Error('Santri sudah tidak ada atau sudah dihapus. Tolak permintaan ini.');
      const fromYearId = request.payload.from_year_id;
      const fromClassId = request.payload.from_class_id;
      const fromYear = store.academic_years.find((y) => y.id === fromYearId);
      const fromKelas = fromYear ? store.classes.find((c) => c.id === fromClassId && c.academic_year_id === fromYear.id) : undefined;
      dataLama = request.data_lama;
      // enroll santri in target year/class
      const enrollment = store.santri_enrollments.find((e) => e.santri_id === santri.id && e.academic_year_id === year.id);
      if (enrollment) enrollment.class_id = kelas.id;
      else {
        store.santri_enrollments.push({ id: uid(), santri_id: santri.id, academic_year_id: year.id, class_id: kelas.id, created_at: waktu });
      }
      santri.class_id = kelas.id;
      santri.updated_at = waktu;
      santri.updated_by = aktor.id;
      dataBaru = { jenis: 'naik_kelas', from_year: fromYear?.nama, from_class: fromKelas?.nama, to_year: year.nama, to_class: kelas.nama, santri: santri.nama };
      namaUntukRingkasan = santri.nama;
      nisUntukRingkasan = santri.nis;
    }

    request.status = 'disetujui';
    request.reviewed_by = aktor.id;
    request.reviewed_at = waktu;
    request.alasan_penolakan = null;
    if (request.request_type === 'tambah') {
      // santri_id sudah diisi di atas
    }
    this.catat(store, aktor, {
      aksi: 'santri_request.disetujui',
      entitas: 'permintaan_santri',
      entitas_id: request.id,
      santri_id: santriTerkaitId,
      academic_year_id: year.id,
      ringkasan: `Menyetujui permintaan ${labelJenis} santri ${namaUntukRingkasan} (${nisUntukRingkasan}) dari ${pengaju}`,
      data_lama: dataLama,
      data_baru: dataBaru,
      hasil: 'disetujui',
      keterangan: request.alasan,
    });
    simpanStore(store);
  }

  // ---------- Akun ----------

  async adminCreateUser(input: CreateUserInput): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const nama = input.nama.trim();
    const username = input.username.trim().toLowerCase();
    const password = input.password;
    if (!nama) throw new Error('Nama wajib diisi.');
    if (!/^[a-z0-9_.-]{3,30}$/.test(username)) throw new Error('Username harus 3-30 karakter (huruf, angka, titik, garis bawah, atau garis).');
    if (password.length < 6) throw new Error('Kata sandi minimal 6 karakter.');
    if (!['guru', 'wali_kelas', 'pimpinan'].includes(input.role)) throw new Error('Role akun tidak valid.');
    if (store.profiles.some((p) => (p.username ?? '').toLowerCase() === username) || store.akun.some((a) => (a.username ?? '').toLowerCase() === username)) {
      throw new Error('Username sudah terdaftar.');
    }
    const id = uid();
    const email = `${username}@nilaisantri.local`;
    const profil: Profile = { id, nama, username, email, role: input.role as Role, aktif: true, created_at: now() };
    store.profiles.push(profil);
    store.akun.push({ id, username, email, password });
    this.catat(store, aktor, {
      aksi: 'akun.dibuat',
      entitas: 'akun',
      entitas_id: id,
      ringkasan: `Membuat akun ${input.role.replace('_', ' ')} untuk ${nama} (${username})`,
      data_baru: { nama, username, role: input.role, aktif: true },
      hasil: 'selesai',
    });
    simpanStore(store);
  }

  async adminUpdateUser(userId: string, input: { nama?: string; username?: string }): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const profil = cariProfil(store, userId);
    if (!profil) throw new Error('Akun tidak ditemukan.');
    if (profil.role === 'admin' && profil.id === aktor.id) {
      // allow self edit
    }
    const akun = store.akun.find((a) => a.id === userId);
    if (!akun) throw new Error('Akun login tidak ditemukan.');
    if (input.nama !== undefined) {
      const nama = input.nama.trim();
      if (!nama) throw new Error('Nama wajib diisi.');
      profil.nama = nama;
    }
    if (input.username !== undefined) {
      const username = input.username.trim().toLowerCase();
      if (!/^[a-z0-9_.-]{3,30}$/.test(username)) throw new Error('Username harus 3-30 karakter (huruf, angka, titik, garis bawah, atau garis).');
      if (store.profiles.some((p) => p.id !== userId && (p.username ?? '').toLowerCase() === username) || store.akun.some((a) => a.id !== userId && (a.username ?? '').toLowerCase() === username)) {
        throw new Error('Username sudah terdaftar.');
      }
      profil.username = username;
      profil.email = `${username}@nilaisantri.local`;
      akun.username = username;
      akun.email = `${username}@nilaisantri.local`;
    }
    this.catat(store, aktor, {
      aksi: 'akun.diubah',
      entitas: 'akun',
      entitas_id: userId,
      ringkasan: `Mengubah data akun ${profil.nama} (${profil.username})`,
      data_baru: { nama: profil.nama, username: profil.username },
      hasil: 'selesai',
    });
    simpanStore(store);
  }

  async adminResetPassword(userId: string, password: string): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const profil = cariProfil(store, userId);
    if (!profil) throw new Error('Akun tidak ditemukan.');
    if (password.length < 6) throw new Error('Kata sandi minimal 6 karakter.');
    const akun = store.akun.find((a) => a.id === userId);
    if (!akun) throw new Error('Akun login tidak ditemukan.');
    akun.password = password;
    this.catat(store, aktor, {
      aksi: 'akun.reset_sandi',
      entitas: 'akun',
      entitas_id: userId,
      ringkasan: `Mereset kata sandi akun ${profil.nama} (${profil.username})`,
      hasil: 'selesai',
    });
    simpanStore(store);
  }

  async adminSetUserActive(userId: string, active: boolean): Promise<void> {
    const aktor = this.admin();
    const store = bacaStore();
    const profil = cariProfil(store, userId);
    if (!profil) throw new Error('Akun tidak ditemukan.');
    if (profil.id === aktor.id) throw new Error('Anda tidak dapat menonaktifkan akun sendiri.');
    if (profil.role === 'admin') throw new Error('Akun admin tidak dapat diubah dari halaman ini.');
    if (profil.aktif === active) return;
    profil.aktif = active;
    this.catat(store, aktor, {
      aksi: active ? 'akun.diaktifkan' : 'akun.dinonaktifkan',
      entitas: 'akun',
      entitas_id: userId,
      ringkasan: `${active ? 'Mengaktifkan kembali' : 'Menonaktifkan'} akun ${profil.nama} (${profil.username})`,
      data_lama: { aktif: !active },
      data_baru: { aktif: active },
      hasil: 'selesai',
    });
    simpanStore(store);
  }
}

function kelasDariEnrollment(store: LocalStore, santriId: string, yearId: string): Kelas | undefined {
  const enrollment = store.santri_enrollments.find((e) => e.santri_id === santriId && e.academic_year_id === yearId);
  return enrollment ? store.classes.find((c) => c.id === enrollment.class_id) : undefined;
}

export const localBackend = new LocalBackend();
