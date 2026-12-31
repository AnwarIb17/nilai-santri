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
import type { Backend, Keputusan } from './backend';
import { supabase } from './supabaseClient';

function client() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi. Periksa VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.');
  return supabase;
}

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(fn, args);
  if (error) {
    const err = new Error(error.message || 'Permintaan ke server gagal.');
    (err as Error & { code?: string }).code = error.code;
    throw err;
  }
  return data as T;
}

async function panggilFungsiAdmin<T = unknown>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().functions.invoke('admin-users', { body });
  if (error) {
    let pesan = error.message || 'Fungsi admin gagal dipanggil.';
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.clone === 'function') {
      try {
        const json = (await ctx.clone().json()) as { error?: string };
        if (json?.error) pesan = json.error;
      } catch {
        // biarkan pesan bawaan
      }
    }
    throw new Error(pesan);
  }
  if (data && typeof data === 'object' && 'error' in data && (data as { error?: string }).error) {
    throw new Error((data as { error: string }).error);
  }
  return data as T;
}

function normalisasiWorkspace(ws: Workspace): Workspace {
  return {
    ...ws,
    grade_entries: ws.grade_entries.map((e) => ({ ...e, nilai: Number(e.nilai) })),
    grades: ws.grades.map((g) => ({ ...g, nilai: Number(g.nilai) })),
    grade_change_items: ws.grade_change_items.map((i) => ({
      ...i,
      nilai_lama: Number(i.nilai_lama),
      nilai_baru: Number(i.nilai_baru),
    })),
  };
}

class SupabaseBackend implements Backend {
  mode = 'supabase' as const;

  async signIn(username: string, password: string): Promise<Profile> {
    const sb = client();
    const email = `${username.trim().toLowerCase()}@nilaisantri.local`;
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      const pesan = error.message.toLowerCase();
      if (pesan.includes('invalid login')) throw new Error('Username atau kata sandi salah.');
      if (pesan.includes('banned')) throw new Error('Akun Anda dinonaktifkan. Hubungi admin.');
      if (pesan.includes('email not confirmed')) throw new Error('Akun belum dikonfirmasi. Hubungi admin.');
      throw new Error(error.message);
    }
    const user = data.user;
    if (!user) throw new Error('Gagal masuk. Coba lagi.');
    const { data: profil, error: profilError } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (profilError) {
      await sb.auth.signOut();
      throw new Error(`Profil tidak dapat dibaca: ${profilError.message}`);
    }
    const p = profil as Profile | null;
    if (!p) {
      await sb.auth.signOut();
      throw new Error('Akun ini belum memiliki profil. Minta admin melengkapi data akun Anda.');
    }
    if (!p.aktif) {
      await sb.auth.signOut();
      throw new Error('Akun Anda dinonaktifkan. Hubungi admin.');
    }
    return p;
  }

  async getCurrentProfile(): Promise<Profile | null> {
    const sb = client();
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) return null;
    const { data: profil, error: profilError } = await sb.from('profiles').select('*').eq('id', data.user.id).maybeSingle();
    if (profilError || !profil) return null;
    const p = profil as Profile;
    if (!p.aktif) {
      await sb.auth.signOut();
      return null;
    }
    return p;
  }

  async signOut(): Promise<void> {
    await client().auth.signOut();
  }

  async fetchWorkspace(): Promise<Workspace> {
    const sb = client();
    const tables = [
      'profiles',
      'academic_years',
      'classes',
      'subjects',
      'teaching_assignments',
      'santri',
      'santri_enrollments',
      'santri_status_history',
      'grade_submissions',
      'grade_entries',
      'grades',
      'grade_change_requests',
      'grade_change_items',
      'santri_requests',
      'audit_logs',
    ] as const;
    const hasil = await Promise.all(tables.map((t) => sb.from(t).select('*')));
    const ws: Record<string, unknown[]> = {};
    hasil.forEach((res, i) => {
      if (res.error) throw new Error(`Gagal memuat data ${tables[i]}: ${res.error.message}`);
      ws[tables[i]] = (res.data ?? []) as unknown[];
    });
    return normalisasiWorkspace(ws as unknown as Workspace);
  }

  async adminCreateAcademicYear(input: { nama: string; copy_from: string | null }): Promise<void> {
    await rpc('admin_create_academic_year', { p_nama: input.nama, p_copy_from: input.copy_from });
  }

  async adminCloseAcademicYear(id: string): Promise<void> {
    await rpc('admin_close_academic_year', { p_id: id });
  }

  async adminSaveClass(input: { id?: string | null; academic_year_id: string; nama: string; wali_kelas_id: string | null }): Promise<void> {
    await rpc('admin_save_class', {
      p_id: input.id ?? null,
      p_academic_year_id: input.academic_year_id,
      p_nama: input.nama,
      p_wali_kelas_id: input.wali_kelas_id,
    });
  }

  async adminDeleteClass(id: string): Promise<void> {
    await rpc('admin_delete_class', { p_id: id });
  }

  async adminSaveSubject(input: { id?: string | null; kode: string; nama: string }): Promise<void> {
    await rpc('admin_save_subject', { p_id: input.id ?? null, p_kode: input.kode, p_nama: input.nama });
  }

  async adminDeleteSubject(id: string): Promise<void> {
    await rpc('admin_delete_subject', { p_id: id });
  }

  async adminSaveTeachingAssignment(input: { class_id: string; subject_id: string; guru_id: string }): Promise<void> {
    await rpc('admin_save_teaching_assignment', {
      p_class_id: input.class_id,
      p_subject_id: input.subject_id,
      p_guru_id: input.guru_id,
    });
  }

  async adminDeleteTeachingAssignment(id: string): Promise<void> {
    await rpc('admin_delete_teaching_assignment', { p_id: id });
  }

  async adminDecideGradeSubmission(id: string, decision: Keputusan, alasan: string | null): Promise<void> {
    await rpc('admin_decide_grade_submission', { p_id: id, p_decision: decision, p_alasan: alasan });
  }

  async adminDecideGradeChange(id: string, decision: Keputusan, alasan: string | null): Promise<void> {
    await rpc('admin_decide_grade_change', { p_id: id, p_decision: decision, p_alasan: alasan });
  }

  async adminDecideSantriRequest(id: string, decision: Keputusan, alasan: string | null): Promise<void> {
    await rpc('admin_decide_santri_request', { p_id: id, p_decision: decision, p_alasan: alasan });
  }

  async adminSaveSantri(input: SantriSaveInput): Promise<void> {
    await rpc('admin_save_santri', {
      p_id: input.id ?? null,
      p_nis: input.nis,
      p_nama: input.nama,
      p_class_id: input.class_id,
      p_status: input.status,
      p_catatan: input.catatan ?? null,
    });
  }

  async adminDeleteSantri(id: string, alasan: string): Promise<void> {
    await rpc('admin_delete_santri', { p_id: id, p_alasan: alasan });
  }

  async adminImportSantri(academicYearId: string, rows: ImportSantriRow[]): Promise<ImportResult> {
    return rpc<ImportResult>('import_santri', { p_year: academicYearId, p_rows: rows });
  }

  async adminPromoteStudents(input: { from_year: string; from_class: string; to_year: string; to_class: string }): Promise<number> {
    return rpc<number>('promote_students', {
      p_from_year: input.from_year,
      p_from_class: input.from_class,
      p_to_year: input.to_year,
      p_to_class: input.to_class,
    });
  }

  async guruSaveGrades(input: {
    academic_year_id: string;
    class_id: string;
    subject_id: string;
    bulan: number;
    entries: GradeInputEntry[];
    mode: 'draft' | 'kirim';
  }): Promise<void> {
    await rpc('save_grade_submission', {
      p_year: input.academic_year_id,
      p_class: input.class_id,
      p_subject: input.subject_id,
      p_bulan: input.bulan,
      p_entries: input.entries,
      p_mode: input.mode,
    });
  }

  async guruSubmitGradeChange(input: {
    academic_year_id: string;
    class_id: string;
    subject_id: string;
    bulan: number;
    alasan: string;
    items: GradeChangeInputItem[];
  }): Promise<void> {
    await rpc('submit_grade_change', {
      p_year: input.academic_year_id,
      p_class: input.class_id,
      p_subject: input.subject_id,
      p_bulan: input.bulan,
      p_alasan: input.alasan,
      p_items: input.items,
    });
  }

  async waliSubmitSantriRequest(input: SantriRequestInput): Promise<void> {
    await rpc('submit_santri_request', {
      p_year: input.academic_year_id,
      p_request_type: input.request_type,
      p_santri_id: input.santri_id,
      p_payload: input.payload,
      p_alasan: input.alasan,
    });
  }

  async adminCreateUser(input: CreateUserInput): Promise<void> {
    await panggilFungsiAdmin({ action: 'create', ...input });
  }

  async adminUpdateUser(userId: string, input: { nama?: string; username?: string }): Promise<void> {
    await panggilFungsiAdmin({ action: 'update', user_id: userId, ...input });
  }

  async adminResetPassword(userId: string, password: string): Promise<void> {
    await panggilFungsiAdmin({ action: 'reset_password', user_id: userId, password });
  }

  async adminSetUserActive(userId: string, active: boolean): Promise<void> {
    await panggilFungsiAdmin({ action: 'set_active', user_id: userId, active });
  }
}

export const supabaseBackend = new SupabaseBackend();
