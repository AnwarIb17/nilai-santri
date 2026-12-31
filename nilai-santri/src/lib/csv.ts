import * as XLSX from 'xlsx';
import type { ImportSantriRow, SantriStatus, Workspace } from '../types';

export interface BarisPreview extends ImportSantriRow {
  valid: boolean;
  alasan: string[];
  kelas_id?: string;
  status_normal?: SantriStatus;
}

export interface HasilValidasiImport {
  rows: BarisPreview[];
  validCount: number;
  invalidCount: number;
}

const STATUS_SAH: SantriStatus[] = ['aktif', 'lulus', 'keluar', 'pindah'];

function unduhBlob(blob: Blob, namaFile: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function tanggalFile(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function buatSheet(rows: (string | number)[][]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 16 }, { wch: 34 }, { wch: 12 }, { wch: 14 }];
  return ws;
}

export function unduhTemplateSantri(format: 'xlsx' | 'csv') {
  const rows: (string | number)[][] = [
    ['NIS', 'Nama', 'Kelas', 'Status'],
    ['2026099', 'Contoh Nama Santri', '7A', 'aktif'],
    ['2026100', 'Contoh Nama Santri Kedua', '7A', 'aktif'],
  ];
  if (format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, buatSheet(rows), 'Template Santri');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    unduhBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'template-import-santri.xlsx');
  } else {
    const ws = buatSheet(rows);
    const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws, { FS: ',', RS: '\r\n' });
    unduhBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'template-import-santri.csv');
  }
}

export function unduhExportSantri(
  rows: { nis: string; nama: string; kelas: string; status: string }[],
  tahunNama: string,
  format: 'xlsx' | 'csv',
) {
  const data: (string | number)[][] = [['NIS', 'Nama', 'Kelas', 'Status'], ...rows.map((r) => [r.nis, r.nama, r.kelas, r.status])];
  if (format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, buatSheet(data), 'Data Santri');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    unduhBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `data-santri-${tahunNama}-${tanggalFile()}.xlsx`);
  } else {
    const ws = buatSheet(data);
    const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws, { FS: ',', RS: '\r\n' });
    unduhBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `data-santri-${tahunNama}-${tanggalFile()}.csv`);
  }
}

function normalHeader(h: unknown): string {
  return String(h ?? '')
    .toLowerCase()
    .replace(/[\s_]+/g, ' ')
    .trim();
}

export async function bacaFileSantri(file: File): Promise<ImportSantriRow[]> {
  const nama = file.name.toLowerCase();
  let wb: XLSX.WorkBook;
  if (nama.endsWith('.csv') || nama.endsWith('.txt')) {
    const text = await file.text();
    const barisPertama = text.split(/\r?\n/)[0] ?? '';
    const pakaiTitikKoma = barisPertama.includes(';') && !barisPertama.includes(',');
    wb = XLSX.read(text, { type: 'string', FS: pakaiTitikKoma ? ';' : ',' });
  } else if (nama.endsWith('.xlsx') || nama.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    wb = XLSX.read(buf, { type: 'array' });
  } else {
    throw new Error('Format file tidak didukung. Gunakan .xlsx, .xls, atau .csv.');
  }
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) throw new Error('File tidak memiliki lembar data.');
  const matriks = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: false });
  if (matriks.length === 0) throw new Error('File kosong.');
  const header = (matriks[0] as unknown[]).map(normalHeader);
  const idxNis = header.findIndex((h) => h === 'nis' || h === 'nomor induk santri');
  const idxNama = header.findIndex((h) => h === 'nama' || h === 'nama santri' || h === 'nama lengkap');
  const idxKelas = header.findIndex((h) => h === 'kelas' || h === 'nama kelas');
  const idxStatus = header.findIndex((h) => h === 'status' || h === 'status santri');
  if (idxNis < 0 || idxNama < 0 || idxKelas < 0) {
    throw new Error('Kolom wajib tidak ditemukan. Gunakan template dengan kolom: NIS, Nama, Kelas, Status.');
  }
  const hasil: ImportSantriRow[] = [];
  for (let i = 1; i < matriks.length; i++) {
    const baris = matriks[i] as unknown[];
    const isi = (idx: number) => (idx >= 0 ? String(baris[idx] ?? '').trim() : '');
    if (!isi(idxNis) && !isi(idxNama) && !isi(idxKelas) && !isi(idxStatus)) continue;
    hasil.push({
      baris: i + 1,
      nis: isi(idxNis),
      nama: isi(idxNama),
      kelas: isi(idxKelas),
      status: isi(idxStatus) || 'aktif',
    });
  }
  if (hasil.length === 0) throw new Error('Tidak ada baris data di dalam file.');
  return hasil;
}

export function validasiImportSantri(rows: ImportSantriRow[], workspace: Workspace, tahunId: string): HasilValidasiImport {
  const kelasTahun = workspace.classes.filter((c) => c.academic_year_id === tahunId);
  const nisTerdaftar = new Set(workspace.santri.map((s) => s.nis.trim().toUpperCase()));
  const nisDiFile = new Set<string>();
  const hasil: BarisPreview[] = rows.map((row) => {
    const alasan: string[] = [];
    const nis = row.nis.trim().toUpperCase();
    const nama = row.nama.trim();
    const kelasInput = row.kelas.trim();
    const statusInput = (row.status.trim().toLowerCase() || 'aktif') as SantriStatus;
    if (!nis) alasan.push('NIS kosong');
    if (!nama) alasan.push('Nama kosong');
    if (nis) {
      if (nisTerdaftar.has(nis)) alasan.push('NIS sudah terdaftar di data santri');
      if (nisDiFile.has(nis)) alasan.push('NIS dobel di dalam file');
      nisDiFile.add(nis);
    }
    const kelas = kelasTahun.find((k) => k.nama.trim().toLowerCase() === kelasInput.toLowerCase());
    if (!kelas) alasan.push(kelasInput ? `Kelas "${kelasInput}" tidak ada di tahun ajaran ini` : 'Kelas kosong');
    if (!STATUS_SAH.includes(statusInput)) alasan.push('Status harus aktif, lulus, keluar, atau pindah');
    return {
      ...row,
      nis,
      nama,
      kelas: kelas?.nama ?? kelasInput,
      status: statusInput,
      valid: alasan.length === 0,
      alasan,
      kelas_id: kelas?.id,
      status_normal: STATUS_SAH.includes(statusInput) ? statusInput : undefined,
    };
  });
  return {
    rows: hasil,
    validCount: hasil.filter((r) => r.valid).length,
    invalidCount: hasil.filter((r) => !r.valid).length,
  };
}
