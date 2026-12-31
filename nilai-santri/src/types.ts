export type Role = 'admin' | 'guru' | 'wali_kelas' | 'pimpinan';
export type SantriStatus = 'aktif' | 'lulus' | 'keluar' | 'pindah';
export type TahunStatus = 'aktif' | 'ditutup';
export type PengajuanStatus = 'draft' | 'menunggu' | 'disetujui' | 'ditolak';
export type RequestJenis = 'tambah' | 'edit' | 'hapus' | 'naik_kelas';

export interface Profile {
  id: string;
  nama: string;
  username: string;
  email: string;
  role: Role;
  aktif: boolean;
  created_at: string;
}

export interface AcademicYear {
  id: string;
  nama: string;
  status: TahunStatus;
  created_by: string | null;
  created_at: string;
  closed_at: string | null;
  closed_by: string | null;
}

export interface Kelas {
  id: string;
  academic_year_id: string;
  nama: string;
  wali_kelas_id: string | null;
  created_at: string;
}

export interface Subject {
  id: string;
  kode: string;
  nama: string;
  created_at: string;
}

export interface TeachingAssignment {
  id: string;
  class_id: string;
  subject_id: string;
  guru_id: string;
  created_at: string;
}

export interface Santri {
  id: string;
  nis: string;
  nama: string;
  status: SantriStatus;
  class_id: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface Enrollment {
  id: string;
  santri_id: string;
  academic_year_id: string;
  class_id: string;
  created_at: string;
}

export interface StatusHistory {
  id: string;
  santri_id: string;
  status_lama: SantriStatus | null;
  status_baru: SantriStatus;
  catatan: string | null;
  diubah_oleh: string | null;
  diubah_pada: string;
  academic_year_id: string | null;
  sumber: 'langsung' | 'request' | 'import' | 'sistem';
}

export interface GradeSubmission {
  id: string;
  academic_year_id: string;
  class_id: string;
  subject_id: string;
  bulan: number;
  guru_id: string;
  status: PengajuanStatus;
  catatan: string | null;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  alasan_penolakan: string | null;
  created_at: string;
  updated_at: string;
}

export interface GradeEntry {
  id: string;
  submission_id: string;
  santri_id: string;
  nilai: number;
  created_at: string;
  updated_at: string;
}

export interface Grade {
  id: string;
  academic_year_id: string;
  class_id: string;
  subject_id: string;
  bulan: number;
  santri_id: string;
  nilai: number;
  submission_id: string | null;
  diinput_oleh: string | null;
  diperbarui_oleh: string | null;
  created_at: string;
  updated_at: string;
}

export interface GradeChangeRequest {
  id: string;
  academic_year_id: string;
  class_id: string;
  subject_id: string;
  bulan: number;
  guru_id: string;
  status: 'menunggu' | 'disetujui' | 'ditolak';
  alasan: string;
  submitted_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  alasan_penolakan: string | null;
  created_at: string;
}

export interface GradeChangeItem {
  id: string;
  request_id: string;
  santri_id: string;
  nilai_lama: number;
  nilai_baru: number;
}

export interface SantriPayload {
  nis?: string;
  nama?: string;
  status?: SantriStatus;
  catatan_status?: string;
  from_year_id?: string;
  from_class_id?: string;
  to_class_id?: string;
}

export interface SantriRequest {
  id: string;
  academic_year_id: string;
  request_type: RequestJenis;
  santri_id: string | null;
  class_id: string;
  diajukan_oleh: string;
  status: 'menunggu' | 'disetujui' | 'ditolak';
  payload: SantriPayload;
  data_lama: Record<string, unknown> | null;
  alasan: string | null;
  submitted_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  alasan_penolakan: string | null;
}

export interface AuditLog {
  id: string;
  created_at: string;
  actor_id: string | null;
  actor_nama: string;
  actor_role: string | null;
  aksi: string;
  entitas: string;
  entitas_id: string | null;
  santri_id: string | null;
  academic_year_id: string | null;
  ringkasan: string;
  data_lama: unknown;
  data_baru: unknown;
  hasil: string;
  keterangan: string | null;
}

export interface Workspace {
  profiles: Profile[];
  academic_years: AcademicYear[];
  classes: Kelas[];
  subjects: Subject[];
  teaching_assignments: TeachingAssignment[];
  santri: Santri[];
  santri_enrollments: Enrollment[];
  santri_status_history: StatusHistory[];
  grade_submissions: GradeSubmission[];
  grade_entries: GradeEntry[];
  grades: Grade[];
  grade_change_requests: GradeChangeRequest[];
  grade_change_items: GradeChangeItem[];
  santri_requests: SantriRequest[];
  audit_logs: AuditLog[];
}

export type WorkspaceKey = keyof Workspace;

export interface GradeInputEntry {
  santri_id: string;
  nilai: number;
}

export interface GradeChangeInputItem {
  santri_id: string;
  nilai_lama: number;
  nilai_baru: number;
}

export interface SantriRequestInput {
  academic_year_id: string;
  request_type: RequestJenis;
  santri_id: string | null;
  payload: SantriPayload;
  alasan: string | null;
}

export interface SantriSaveInput {
  id?: string | null;
  nis: string;
  nama: string;
  class_id: string;
  status: SantriStatus;
  catatan?: string | null;
}

export interface ImportSantriRow {
  baris: number;
  nis: string;
  nama: string;
  kelas: string;
  status: string;
}

export interface ImportResult {
  berhasil: number;
  gagal: { baris: number; nis: string; alasan: string }[];
}

export interface CreateUserInput {
  nama: string;
  username: string;
  password: string;
  role: Exclude<Role, 'admin'>;
}

export const EMPTY_WORKSPACE: Workspace = {
  profiles: [],
  academic_years: [],
  classes: [],
  subjects: [],
  teaching_assignments: [],
  santri: [],
  santri_enrollments: [],
  santri_status_history: [],
  grade_submissions: [],
  grade_entries: [],
  grades: [],
  grade_change_requests: [],
  grade_change_items: [],
  santri_requests: [],
  audit_logs: [],
};
