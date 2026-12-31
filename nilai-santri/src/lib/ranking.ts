import type { Enrollment, Grade, Kelas, Santri, Workspace } from '../types';

export interface RankingRow {
  peringkat: number;
  santri: Santri;
  rata_rata: number;
  jumlah_nilai: number;
  jumlah_mapel: number;
  nilai_tertinggi: number;
  nilai_terendah: number;
  kembar: boolean;
}

export interface RankingResult {
  rows: RankingRow[];
  belum_ada_nilai: Santri[];
  mapel_terlibat: string[];
  bulan_terlibat: number[];
}

export interface RankingOptions {
  academicYearId: string;
  classId: string;
  bulan?: number | null;
}

export function santriAktifDiKelas(
  ws: Pick<Workspace, 'santri' | 'santri_enrollments'>,
  academicYearId: string,
  classId: string,
): Santri[] {
  const ids = new Set(
    ws.santri_enrollments
      .filter((e) => e.academic_year_id === academicYearId && e.class_id === classId)
      .map((e) => e.santri_id),
  );
  return ws.santri
    .filter((s) => ids.has(s.id) && s.status === 'aktif' && !s.deleted_at)
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

export function santriKelasTahun(
  ws: Pick<Workspace, 'santri' | 'santri_enrollments'>,
  academicYearId: string,
  classId: string,
  hanyaAktif = true,
): Santri[] {
  const ids = new Set(
    ws.santri_enrollments
      .filter((e) => e.academic_year_id === academicYearId && e.class_id === classId)
      .map((e) => e.santri_id),
  );
  return ws.santri
    .filter((s) => ids.has(s.id) && !s.deleted_at && (!hanyaAktif || s.status === 'aktif'))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

export function kelasSantri(
  ws: Pick<Workspace, 'santri_enrollments' | 'classes'>,
  academicYearId: string,
  santriId: string,
): Kelas | undefined {
  const enrollment: Enrollment | undefined = ws.santri_enrollments.find(
    (e) => e.academic_year_id === academicYearId && e.santri_id === santriId,
  );
  return enrollment ? ws.classes.find((c) => c.id === enrollment.class_id) : undefined;
}

export function hitungRanking(ws: Workspace, options: RankingOptions): RankingResult {
  const { academicYearId, classId, bulan = null } = options;
  const aktif = santriAktifDiKelas(ws, academicYearId, classId);

  const grades = ws.grades.filter(
    (g) =>
      g.academic_year_id === academicYearId &&
      g.class_id === classId &&
      (bulan === null || g.bulan === bulan),
  );

  const mapelSet = new Set<string>();
  const bulanSet = new Set<number>();
  const perSantri = new Map<string, Grade[]>();
  for (const g of grades) {
    mapelSet.add(g.subject_id);
    bulanSet.add(g.bulan);
    const list = perSantri.get(g.santri_id) ?? [];
    list.push(g);
    perSantri.set(g.santri_id, list);
  }

  const rowsPra: Omit<RankingRow, 'peringkat' | 'kembar'>[] = [];
  const belum: Santri[] = [];
  for (const s of aktif) {
    const list = perSantri.get(s.id) ?? [];
    if (list.length === 0) {
      belum.push(s);
      continue;
    }
    const total = list.reduce((acc, g) => acc + Number(g.nilai), 0);
    const rata = Math.round((total / list.length) * 100) / 100;
    rowsPra.push({
      santri: s,
      rata_rata: rata,
      jumlah_nilai: list.length,
      jumlah_mapel: new Set(list.map((g) => g.subject_id)).size,
      nilai_tertinggi: Math.max(...list.map((g) => Number(g.nilai))),
      nilai_terendah: Math.min(...list.map((g) => Number(g.nilai))),
    });
  }

  rowsPra.sort((a, b) => b.rata_rata - a.rata_rata || a.santri.nama.localeCompare(b.santri.nama, 'id'));

  const rows: RankingRow[] = [];
  for (let i = 0; i < rowsPra.length; i++) {
    const item = rowsPra[i];
    const prev = rowsPra[i - 1];
    const peringkat = prev && prev.rata_rata === item.rata_rata ? rows[i - 1].peringkat : i + 1;
    rows.push({ ...item, peringkat, kembar: false });
  }
  const counts = new Map<number, number>();
  for (const row of rows) counts.set(row.peringkat, (counts.get(row.peringkat) ?? 0) + 1);
  for (const row of rows) row.kembar = (counts.get(row.peringkat) ?? 0) > 1;

  return {
    rows,
    belum_ada_nilai: belum,
    mapel_terlibat: [...mapelSet],
    bulan_terlibat: [...bulanSet].sort((a, b) => a - b),
  };
}

export interface RekapMapelRow {
  subject_id: string;
  per_bulan: Record<number, { rata_rata: number; jumlah: number }>;
  rata_rata: number;
  jumlah_nilai: number;
}

export interface RekapKelas {
  bulan_terlibat: number[];
  rows: RekapMapelRow[];
  rata_rata_kelas: number | null;
  jumlah_nilai: number;
}

/**
 * Rekap per mapel untuk satu kelas pada satu tahun ajaran.
 * Hanya memakai nilai yang sudah disetujui dan santri berstatus aktif.
 */
export function hitungRekapKelas(ws: Workspace, academicYearId: string, classId: string): RekapKelas {
  const aktifIds = new Set(santriAktifDiKelas(ws, academicYearId, classId).map((s) => s.id));
  const grades = ws.grades.filter(
    (g) => g.academic_year_id === academicYearId && g.class_id === classId && aktifIds.has(g.santri_id),
  );
  const subjectIds = [...new Set(grades.map((g) => g.subject_id))];
  const bulanSet = new Set<number>();
  const rows: RekapMapelRow[] = subjectIds.map((subjectId) => {
    const list = grades.filter((g) => g.subject_id === subjectId);
    const per_bulan: RekapMapelRow['per_bulan'] = {};
    const perBulanMap = new Map<number, number[]>();
    for (const g of list) {
      const arr = perBulanMap.get(g.bulan) ?? [];
      arr.push(Number(g.nilai));
      perBulanMap.set(g.bulan, arr);
    }
    for (const [bulan, arr] of perBulanMap) {
      bulanSet.add(bulan);
      per_bulan[bulan] = {
        rata_rata: Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) / 100,
        jumlah: arr.length,
      };
    }
    const total = list.reduce((a, g) => a + Number(g.nilai), 0);
    return {
      subject_id: subjectId,
      per_bulan,
      rata_rata: list.length ? Math.round((total / list.length) * 100) / 100 : 0,
      jumlah_nilai: list.length,
    };
  });
  rows.sort((a, b) => {
    const na = ws.subjects.find((s) => s.id === a.subject_id)?.nama ?? '';
    const nb = ws.subjects.find((s) => s.id === b.subject_id)?.nama ?? '';
    return na.localeCompare(nb, 'id');
  });
  const total = grades.reduce((a, g) => a + Number(g.nilai), 0);
  return {
    bulan_terlibat: [...bulanSet].sort((a, b) => a - b),
    rows,
    rata_rata_kelas: grades.length ? Math.round((total / grades.length) * 100) / 100 : null,
    jumlah_nilai: grades.length,
  };
}
