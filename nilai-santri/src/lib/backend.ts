import type {
  CreateUserInput,
  GradeChangeInputItem,
  GradeInputEntry,
  ImportResult,
  ImportSantriRow,
  Profile,
  SantriRequestInput,
  SantriSaveInput,
  Workspace,
} from '../types';

export type Keputusan = 'setujui' | 'tolak';
export type ModeBackend = 'local' | 'supabase';

export interface Backend {
  mode: ModeBackend;
  signIn(username: string, password: string): Promise<Profile>;
  getCurrentProfile(): Promise<Profile | null>;
  signOut(): Promise<void>;
  fetchWorkspace(): Promise<Workspace>;
  resetDemoData?(): Promise<void>;

  adminCreateAcademicYear(input: { nama: string; copy_from: string | null }): Promise<void>;
  adminCloseAcademicYear(id: string): Promise<void>;
  adminSaveClass(input: { id?: string | null; academic_year_id: string; nama: string; wali_kelas_id: string | null }): Promise<void>;
  adminDeleteClass(id: string): Promise<void>;
  adminSaveSubject(input: { id?: string | null; kode: string; nama: string }): Promise<void>;
  adminDeleteSubject(id: string): Promise<void>;
  adminSaveTeachingAssignment(input: { class_id: string; subject_id: string; guru_id: string }): Promise<void>;
  adminDeleteTeachingAssignment(id: string): Promise<void>;
  adminDecideGradeSubmission(id: string, decision: Keputusan, alasan: string | null): Promise<void>;
  adminDecideGradeChange(id: string, decision: Keputusan, alasan: string | null): Promise<void>;
  adminDecideSantriRequest(id: string, decision: Keputusan, alasan: string | null): Promise<void>;
  adminSaveSantri(input: SantriSaveInput): Promise<void>;
  adminDeleteSantri(id: string, alasan: string): Promise<void>;
  adminImportSantri(academicYearId: string, rows: ImportSantriRow[]): Promise<ImportResult>;
  adminPromoteStudents(input: { from_year: string; from_class: string; to_year: string; to_class: string }): Promise<number>;

  guruSaveGrades(input: {
    academic_year_id: string;
    class_id: string;
    subject_id: string;
    bulan: number;
    entries: GradeInputEntry[];
    mode: 'draft' | 'kirim';
  }): Promise<void>;
  guruSubmitGradeChange(input: {
    academic_year_id: string;
    class_id: string;
    subject_id: string;
    bulan: number;
    alasan: string;
    items: GradeChangeInputItem[];
  }): Promise<void>;
  waliSubmitSantriRequest(input: SantriRequestInput): Promise<void>;

  adminCreateUser(input: CreateUserInput): Promise<void>;
  adminUpdateUser(userId: string, input: { nama?: string; username?: string }): Promise<void>;
  adminResetPassword(userId: string, password: string): Promise<void>;
  adminSetUserActive(userId: string, active: boolean): Promise<void>;
}

export function pesanError(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return 'Terjadi kesalahan. Coba lagi.';
}

export function rapikanPesanError(e: unknown): string {
  const msg = pesanError(e);
  return msg
    .replace(/^Akses ditolak:\s*/i, '')
    .replace(/^ERROR:\s*/i, '')
    .replace(/^Gagal:\s*/i, '')
    .trim();
}
