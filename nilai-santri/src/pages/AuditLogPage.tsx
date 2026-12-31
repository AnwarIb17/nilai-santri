import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  FileClock,
  Filter,
  History,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatTanggalWaktu, ROLE_LABEL } from '../lib/format';
import { Badge, EmptyState, PageHead, StatusBadge } from '../components/ui';

const ENTITAS_LABEL: Record<string, string> = {
  nilai: 'Nilai',
  santri: 'Data Santri',
  permintaan_santri: 'Permintaan Santri',
  akun: 'Akun',
  tahun_ajaran: 'Tahun Ajaran',
  kelas: 'Kelas',
  mapel: 'Mata Pelajaran',
  pemetaan: 'Pemetaan Guru',
};

const AKSI_LABEL: Record<string, string> = {
  'nilai.diajukan': 'Pengajuan nilai dikirim',
  'nilai.draf_disimpan': 'Draf nilai disimpan',
  'nilai.disetujui': 'Nilai disetujui',
  'nilai.ditolak': 'Nilai ditolak',
  'nilai.perubahan_diajukan': 'Perubahan nilai diajukan',
  'nilai.perubahan_disetujui': 'Perubahan nilai disetujui',
  'nilai.perubahan_ditolak': 'Perubahan nilai ditolak',
  'santri.ditambah': 'Santri ditambahkan',
  'santri.diubah': 'Data santri diubah',
  'santri.dihapus': 'Santri dihapus',
  'santri.diimpor': 'Impor data santri',
  'santri.kenaikan_kelas': 'Kenaikan kelas',
  'santri_request.diajukan': 'Permintaan santri diajukan',
  'santri_request.disetujui': 'Permintaan santri disetujui',
  'santri_request.ditolak': 'Permintaan santri ditolak',
  'akun.dibuat': 'Akun dibuat',
  'akun.reset_sandi': 'Kata sandi direset',
  'akun.dinonaktifkan': 'Akun dinonaktifkan',
  'akun.diaktifkan': 'Akun diaktifkan',
  'tahun_ajaran.dibuat': 'Tahun ajaran dibuat',
  'tahun_ajaran.ditutup': 'Tahun ajaran ditutup',
  'kelas.ditambah': 'Kelas ditambahkan',
  'kelas.diubah': 'Kelas diubah',
  'kelas.dihapus': 'Kelas dihapus',
  'mapel.ditambah': 'Mapel ditambahkan',
  'mapel.diubah': 'Mapel diubah',
  'mapel.dihapus': 'Mapel dihapus',
  'pemetaan.ditambah': 'Pemetaan guru ditambahkan',
  'pemetaan.dihapus': 'Pemetaan guru dihapus',
};

function formatJson(data: unknown): string {
  if (data === null || data === undefined) return '—';
  try {
    return JSON.stringify(data, null, 2);
  } catch {
    return String(data);
  }
}

export default function AuditLogPage() {
  const { workspace, profile } = useApp();
  const [cari, setCari] = useState('');
  const [entitas, setEntitas] = useState('');
  const [hasil, setHasil] = useState('');
  const [buka, setBuka] = useState<Set<string>>(new Set());
  const [batas, setBatas] = useState(20);

  const logs = workspace.audit_logs;
  const tersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return [...logs]
      .filter((log) => {
        if (entitas && log.entitas !== entitas) return false;
        if (hasil && log.hasil !== hasil) return false;
        if (!q) return true;
        const teks = `${log.ringkasan} ${log.actor_nama} ${log.keterangan ?? ''} ${log.aksi} ${formatJson(log.data_lama)} ${formatJson(log.data_baru)}`.toLowerCase();
        return teks.includes(q);
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [logs, cari, entitas, hasil]);

  const tampil = tersaring.slice(0, batas);

  const toggle = (id: string) => {
    setBuka((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const jumlahEntitas = (e: string) => logs.filter((l) => l.entitas === e).length;
  const jumlahHasil = (h: string) => logs.filter((l) => l.hasil === h).length;

  return (
    <>
      <PageHead
        eyebrow="Jejak audit"
        title="Riwayat Perubahan"
        subtitle="Riwayat perubahan."
        actions={
          profile?.role === 'pimpinan' ? (
            <Badge tone="green">
              <ShieldCheck size={13} /> Hanya baca
            </Badge>
          ) : (
            <Badge tone="blue">
              <History size={13} /> {logs.length} catatan
            </Badge>
          )
        }
      />

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-top"><span className="stat-label">Total Catatan</span><span className="stat-ic"><FileClock size={17} /></span></div>
          <div className="stat-value">{logs.length}</div>
          <div className="stat-foot">Seluruh entitas</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span className="stat-label">Disetujui</span><span className="stat-ic"><CheckCircle2 size={17} /></span></div>
          <div className="stat-value">{jumlahHasil('disetujui')}</div>
          <div className="stat-foot">Nilai & permintaan disetujui</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span className="stat-label">Ditolak</span><span className="stat-ic red"><XCircle size={17} /></span></div>
          <div className="stat-value">{jumlahHasil('ditolak')}</div>
          <div className="stat-foot">Beserta alasan penolakan</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span className="stat-label">Menunggu</span><span className="stat-ic gold"><Clock3 size={17} /></span></div>
          <div className="stat-value">{jumlahHasil('menunggu')}</div>
          <div className="stat-foot">Pengajuan belum diputuskan</div>
        </div>
      </div>

      <div className="card card-pad">
        <div className="filter-bar">
          <div className="search-wrap">
            <Search size={16} />
            <input
              className="input"
              placeholder="Cari ringkasan, nama pelaku, atau isi perubahan…"
              value={cari}
              onChange={(e) => { setCari(e.target.value); setBatas(20); }}
              aria-label="Cari riwayat"
            />
          </div>
          <select className="select" value={entitas} onChange={(e) => { setEntitas(e.target.value); setBatas(20); }} aria-label="Filter entitas">
            <option value="">Semua entitas</option>
            {Object.entries(ENTITAS_LABEL).map(([val, label]) => (
              <option key={val} value={val}>
                {label} ({jumlahEntitas(val)})
              </option>
            ))}
          </select>
          <select className="select" value={hasil} onChange={(e) => { setHasil(e.target.value); setBatas(20); }} aria-label="Filter hasil">
            <option value="">Semua hasil</option>
            <option value="disetujui">Disetujui</option>
            <option value="ditolak">Ditolak</option>
            <option value="menunggu">Menunggu</option>
            <option value="draft">Draf</option>
            <option value="selesai">Selesai / diterapkan</option>
          </select>
          {(cari || entitas || hasil) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setCari(''); setEntitas(''); setHasil(''); setBatas(20); }}>
              <Filter size={14} /> Bersihkan filter
            </button>
          )}
        </div>

        {tampil.length === 0 ? (
          <EmptyState
            icon={<History size={22} />}
            title={logs.length === 0 ? 'Belum ada riwayat perubahan' : 'Tidak ada catatan yang cocok'}
            text={
              logs.length === 0
                ? 'Setiap pengajuan nilai, persetujuan, perubahan data santri, dan pengelolaan akun akan tercatat di sini secara otomatis.'
                : 'Ubah kata kunci pencarian atau filter entitas dan hasil.'
            }
          />
        ) : (
          <div className="stack-sm">
            {tampil.map((log) => {
              const terbuka = buka.has(log.id);
              const punyaDetail = log.data_lama !== null || log.data_baru !== null || log.keterangan;
              return (
                <div key={log.id} className="approval-card">
                  <div className="approval-head" style={{ paddingBottom: punyaDetail && terbuka ? 10 : 15 }}>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div className="flex flex-wrap" style={{ gap: 7 }}>
                        <span className="approval-title">{AKSI_LABEL[log.aksi] ?? log.aksi}</span>
                        <StatusBadge status={log.hasil} />
                        <Badge tone="gray">{ENTITAS_LABEL[log.entitas] ?? log.entitas}</Badge>
                      </div>
                      <p className="small mt-2" style={{ fontWeight: 600, color: 'var(--ink)' }}>{log.ringkasan}</p>
                      <div className="approval-meta">
                        <span>
                          {log.actor_nama}
                          {log.actor_role ? ` · ${ROLE_LABEL[log.actor_role as keyof typeof ROLE_LABEL] ?? log.actor_role}` : ''}
                        </span>
                        <span>{formatTanggalWaktu(log.created_at)}</span>
                      </div>
                      {log.keterangan && !terbuka && (
                        <div className="note-box mt-2" style={{ fontSize: 12 }}>
                          {log.keterangan}
                        </div>
                      )}
                    </div>
                    {punyaDetail && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggle(log.id)} aria-expanded={terbuka}>
                        {terbuka ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        {terbuka ? 'Tutup detail' : 'Lihat detail perubahan'}
                      </button>
                    )}
                  </div>
                  {terbuka && punyaDetail && (
                    <div className="approval-body">
                      {log.keterangan && (
                        <div className="note-box mb-2" style={{ marginTop: 0 }}>
                          <strong>{log.hasil === 'ditolak' ? 'Alasan penolakan / keterangan:' : 'Keterangan:'}</strong> {log.keterangan}
                        </div>
                      )}
                      <div className="audit-oldnew">
                        <div>
                          <div className="audit-label">Data lama / sebelum</div>
                          <pre className="audit-json">{formatJson(log.data_lama)}</pre>
                        </div>
                        <div>
                          <div className="audit-label">Data baru / sesudah</div>
                          <pre className="audit-json new">{formatJson(log.data_baru)}</pre>
                        </div>
                      </div>
                      {log.actor_id && (
                        <p className="hint mt-2">
                          Pelaku: {log.actor_nama} ({log.actor_role ? ROLE_LABEL[log.actor_role as keyof typeof ROLE_LABEL] ?? log.actor_role : '—'}) · Waktu:{' '}
                          {formatTanggalWaktu(log.created_at)} · Hasil: {log.hasil}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {tersaring.length > batas && (
              <div className="center-box" style={{ padding: '14px 0 4px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setBatas((b) => b + 20)}>
                  Tampilkan {Math.min(20, tersaring.length - batas)} catatan lagi ({tersaring.length - batas} tersisa)
                </button>
              </div>
            )}
          </div>
        )}
        <p className="hint mt-3">
          Catatan audit bersifat tambah-saja (tidak dapat diedit atau dihapus dari aplikasi). Menampilkan {tampil.length} dari{' '}
          {tersaring.length} catatan yang cocok. Total keseluruhan {logs.length} catatan.
        </p>
      </div>
    </>
  );
}
