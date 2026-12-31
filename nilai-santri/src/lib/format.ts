import type { PengajuanStatus, Role, SantriStatus, TahunStatus } from '../types';

export const BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  guru: 'Guru',
  wali_kelas: 'Wali Kelas',
  pimpinan: 'Pimpinan Pondok',
};

export const STATUS_LABEL: Record<SantriStatus, string> = {
  aktif: 'Aktif',
  lulus: 'Lulus / Alumni',
  keluar: 'Keluar',
  pindah: 'Pindah',
};

export const PENGAJUAN_LABEL: Record<PengajuanStatus | 'menunggu' | 'disetujui' | 'ditolak', string> = {
  draft: 'Draf',
  menunggu: 'Menunggu',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
};

export const TAHUN_LABEL: Record<TahunStatus, string> = {
  aktif: 'Aktif',
  ditutup: 'Ditutup',
};

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatTanggal(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return dateFormatter.format(date);
}

export function formatTanggalWaktu(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return dateTimeFormatter.format(date).replace('.', ':') + ' WIB';
}

export function formatBulan(bulan: number): string {
  return BULAN[bulan - 1] ?? `Bulan ${bulan}`;
}

export function formatNilai(nilai: number | null | undefined): string {
  if (nilai === null || nilai === undefined || Number.isNaN(Number(nilai))) return '—';
  return Number(nilai).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function formatRataRata(nilai: number | null | undefined): string {
  if (nilai === null || nilai === undefined || Number.isNaN(Number(nilai))) return '—';
  return Number(nilai).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function inisial(nama: string): string {
  return nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((k) => k[0]?.toUpperCase() ?? '')
    .join('');
}

export function kelasLabel(nama: string | undefined | null): string {
  return nama ? `Kelas ${nama}` : 'Tanpa kelas';
}

export function predikat(nilai: number): string {
  if (nilai >= 90) return 'Istimewa';
  if (nilai >= 80) return 'Baik Sekali';
  if (nilai >= 70) return 'Baik';
  if (nilai >= 60) return 'Cukup';
  return 'Perlu Bimbingan';
}

export function statusTone(status: string): 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'violet' {
  switch (status) {
    case 'disetujui':
    case 'aktif':
      return 'green';
    case 'menunggu':
      return 'amber';
    case 'ditolak':
      return 'red';
    case 'ditutup':
    case 'lulus':
      return 'blue';
    case 'draft':
    case 'keluar':
      return 'gray';
    case 'pindah':
      return 'violet';
    default:
      return 'gray';
  }
}

export function todayIso(): string {
  return new Date().toISOString();
}
