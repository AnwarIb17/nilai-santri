import { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronUp,
  Clock3,
  Eye,
  FilePenLine,
  Info,
  ShieldCheck,
  UsersRound,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import { formatBulan, formatRataRata, formatTanggalWaktu, formatNilai, STATUS_LABEL } from '../lib/format';
import type { GradeChangeRequest, GradeSubmission, SantriRequest } from '../types';
import { Badge, EmptyState, InfoRow, Modal, PageHead, StatusBadge } from '../components/ui';

type TabKey = 'nilai' | 'perubahan' | 'santri';
type JenisKeputusan = 'nilai' | 'perubahan' | 'santri';

interface TargetKeputusan {
  jenis: JenisKeputusan;
  id: string;
  aksi: 'setujui' | 'tolak';
  judul: string;
  sub: string;
}

const JENIS_LABEL: Record<JenisKeputusan, string> = {
  nilai: 'pengajuan nilai',
  perubahan: 'perubahan nilai',
  santri: 'permintaan santri',
};

export default function Approvals() {
  const { workspace, profile, refresh, notify } = useApp();
  const readOnly = profile?.role === 'pimpinan';
  const [tab, setTab] = useState<TabKey>('nilai');
  const [statusFilter, setStatusFilter] = useState<'menunggu' | 'semua'>('menunggu');
  const [expandedId, setExpandedId] = useState<string>('auto');
  const [target, setTarget] = useState<TargetKeputusan | null>(null);
  const [alasan, setAlasan] = useState('');
  const [proses, setProses] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const profilNama = (id: string | null | undefined) => workspace.profiles.find((p) => p.id === id)?.nama ?? '—';
  const kelasNama = (id: string | null | undefined) => workspace.classes.find((c) => c.id === id)?.nama ?? '—';
  const mapelNama = (id: string | null | undefined) => workspace.subjects.find((s) => s.id === id)?.nama ?? '—';
  const santriById = (id: string | null | undefined) => workspace.santri.find((s) => s.id === id);

  const pendingNilai = workspace.grade_submissions.filter((s) => s.status === 'menunggu');
  const pendingPerubahan = workspace.grade_change_requests.filter((r) => r.status === 'menunggu');
  const pendingSantri = workspace.santri_requests.filter((r) => r.status === 'menunggu');
  const totalPending = pendingNilai.length + pendingPerubahan.length + pendingSantri.length;

  const daftarNilai = useMemo(
    () =>
      [...workspace.grade_submissions]
        .filter((s) => (statusFilter === 'semua' ? s.status !== 'draft' : s.status === 'menunggu'))
        .sort((a, b) => (b.submitted_at ?? b.updated_at).localeCompare(a.submitted_at ?? a.updated_at)),
    [workspace.grade_submissions, statusFilter],
  );
  const daftarPerubahan = useMemo(
    () =>
      [...workspace.grade_change_requests]
        .filter((r) => (statusFilter === 'semua' ? true : r.status === 'menunggu'))
        .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at)),
    [workspace.grade_change_requests, statusFilter],
  );
  const daftarSantri = useMemo(
    () =>
      [...workspace.santri_requests]
        .filter((r) => (statusFilter === 'semua' ? true : r.status === 'menunggu'))
        .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at)),
    [workspace.santri_requests, statusFilter],
  );

  const gantiTab = (t: TabKey) => {
    setTab(t);
    setExpandedId('auto');
  };

  const firstPendingId =
    tab === 'nilai'
      ? daftarNilai.find((x) => x.status === 'menunggu')?.id
      : tab === 'perubahan'
        ? daftarPerubahan.find((x) => x.status === 'menunggu')?.id
        : daftarSantri.find((x) => x.status === 'menunggu')?.id;
  const effectiveExpanded = expandedId === 'auto' ? firstPendingId ?? null : expandedId === 'none' ? null : expandedId;
  const toggle = (id: string) => setExpandedId(effectiveExpanded === id ? 'none' : id);

  const bukaKeputusan = (jenis: JenisKeputusan, id: string, aksi: 'setujui' | 'tolak', judul: string, sub: string) => {
    setTarget({ jenis, id, aksi, judul, sub });
    setAlasan('');
    setModalError(null);
  };

  const kirimKeputusan = async () => {
    if (!target) return;
    if (target.aksi === 'tolak' && alasan.trim().length < 3) {
      setModalError('Alasan penolakan wajib diisi (minimal 3 karakter).');
      return;
    }
    setProses(true);
    setModalError(null);
    try {
      if (target.jenis === 'nilai') {
        await api.adminDecideGradeSubmission(target.id, target.aksi, target.aksi === 'tolak' ? alasan.trim() : null);
      } else if (target.jenis === 'perubahan') {
        await api.adminDecideGradeChange(target.id, target.aksi, target.aksi === 'tolak' ? alasan.trim() : null);
      } else {
        await api.adminDecideSantriRequest(target.id, target.aksi, target.aksi === 'tolak' ? alasan.trim() : null);
      }
      await refresh();
      notify(
        'success',
        target.aksi === 'setujui'
          ? `Permintaan ${JENIS_LABEL[target.jenis]} disetujui.`
          : `Permintaan ${JENIS_LABEL[target.jenis]} ditolak dan alasan telah dikirim.`,
      );
      setExpandedId('none');
      setTarget(null);
    } catch (e) {
      setModalError(rapikanPesanError(e));
    } finally {
      setProses(false);
    }
  };

  const tombolAksi = (jenis: JenisKeputusan, id: string, judul: string, sub: string) =>
    !readOnly ? (
      <div className="flex flex-wrap">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => bukaKeputusan(jenis, id, 'setujui', judul, sub)}>
          <Check size={14} /> Setujui
        </button>
        <button type="button" className="btn btn-danger btn-sm" onClick={() => bukaKeputusan(jenis, id, 'tolak', judul, sub)}>
          <X size={14} /> Tolak
        </button>
      </div>
    ) : null;

  const renderNilai = (sub: GradeSubmission) => {
    const entries = workspace.grade_entries
      .filter((e) => e.submission_id === sub.id)
      .map((e) => ({ ...e, nama: santriById(e.santri_id)?.nama ?? 'Santri', nis: santriById(e.santri_id)?.nis ?? '' }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const rata = entries.length ? entries.reduce((acc, e) => acc + Number(e.nilai), 0) / entries.length : null;
    const buka = effectiveExpanded === sub.id;
    const judul = `${mapelNama(sub.subject_id)} · Kelas ${kelasNama(sub.class_id)}`;
    const subjudul = `Bulan ${formatBulan(sub.bulan)}`;
    return (
      <div key={sub.id} className="approval-card">
        <div className="approval-head">
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="flex flex-wrap" style={{ gap: 7 }}>
              <span className="approval-title">{judul}</span>
              <StatusBadge status={sub.status} />
            </div>
            <div className="approval-meta">
              <span>Bulan {formatBulan(sub.bulan)}</span>
              <span>Guru: {profilNama(sub.guru_id)}</span>
              <span>Dikirim: {formatTanggalWaktu(sub.submitted_at)}</span>
              {sub.reviewed_at && <span>Diputuskan: {formatTanggalWaktu(sub.reviewed_at)}</span>}
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggle(sub.id)}>
            {buka ? <ChevronUp size={14} /> : <Eye size={14} />}
            {buka ? 'Tutup rincian' : 'Periksa rincian'}
          </button>
        </div>
        {buka && (
          <div className="approval-body">
            {sub.status === 'ditolak' && sub.alasan_penolakan && (
              <div className="note-box red mb-2">
                <strong>Alasan penolakan:</strong> {sub.alasan_penolakan}
              </div>
            )}
            <div className="approval-detail">
              <div className="flex-between mb-2">
                <strong style={{ fontSize: 13 }}>Rincian nilai ({entries.length} santri)</strong>
                <span className="chip">Rata-rata {rata === null ? '—' : formatRataRata(rata)}</span>
              </div>
              {entries.length === 0 ? (
                <p className="hint">Belum ada rincian nilai pada draf ini.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ width: 42 }}>No</th>
                        <th>Santri</th>
                        <th className="num">Nilai</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((e, i) => (
                        <tr key={e.id}>
                          <td className="muted">{i + 1}</td>
                          <td>
                            <span className="strong">{e.nama}</span>
                            <span className="sub">NIS {e.nis}</span>
                          </td>
                          <td className="num">
                            <strong style={{ fontSize: 14 }}>{formatNilai(e.nilai)}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {sub.status === 'menunggu' && (
              <div className="flex-between mt-3">
                <span className="hint">Setelah disetujui, nilai langsung masuk rekap dan ranking.</span>
                {tombolAksi('nilai', sub.id, judul, subjudul)}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderPerubahan = (req: GradeChangeRequest) => {
    const items = workspace.grade_change_items
      .filter((i) => i.request_id === req.id)
      .map((i) => ({ ...i, nama: santriById(i.santri_id)?.nama ?? 'Santri', nis: santriById(i.santri_id)?.nis ?? '' }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    const buka = effectiveExpanded === req.id;
    const judul = `${mapelNama(req.subject_id)} · Kelas ${kelasNama(req.class_id)}`;
    const subjudul = `Bulan ${formatBulan(req.bulan)} · ${items.length} santri`;
    return (
      <div key={req.id} className="approval-card">
        <div className="approval-head">
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="flex flex-wrap" style={{ gap: 7 }}>
              <span className="approval-title">{judul}</span>
              <StatusBadge status={req.status} />
              <Badge tone="violet">Perubahan nilai</Badge>
            </div>
            <div className="approval-meta">
              <span>Bulan {formatBulan(req.bulan)}</span>
              <span>Guru: {profilNama(req.guru_id)}</span>
              <span>Diajukan: {formatTanggalWaktu(req.submitted_at)}</span>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggle(req.id)}>
            {buka ? <ChevronUp size={14} /> : <Eye size={14} />}
            {buka ? 'Tutup rincian' : 'Periksa perubahan'}
          </button>
        </div>
        {buka && (
          <div className="approval-body">
            <div className="note-box mb-2">
              <strong>Alasan guru:</strong> {req.alasan}
            </div>
            {req.status === 'ditolak' && req.alasan_penolakan && (
              <div className="note-box red mb-2">
                <strong>Alasan penolakan admin:</strong> {req.alasan_penolakan}
              </div>
            )}
            <div className="approval-detail">
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Santri</th>
                      <th className="num">Nilai lama</th>
                      <th className="num">Nilai baru</th>
                      <th className="num">Selisih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <span className="strong">{i.nama}</span>
                          <span className="sub">NIS {i.nis}</span>
                        </td>
                        <td className="num">{formatNilai(i.nilai_lama)}</td>
                        <td className="num">
                          <strong style={{ color: 'var(--forest-800)' }}>{formatNilai(i.nilai_baru)}</strong>
                        </td>
                        <td className="num" style={{ color: i.nilai_baru >= i.nilai_lama ? 'var(--forest-700)' : 'var(--red-600)', fontWeight: 700 }}>
                          {i.nilai_baru >= i.nilai_lama ? '+' : ''}
                          {formatNilai(i.nilai_baru - i.nilai_lama)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="hint mt-2">Nilai lama tetap dipakai di ranking sampai perubahan ini disetujui.</p>
            </div>
            {req.status === 'menunggu' && (
              <div className="flex-between mt-3">
                <span className="hint">Perubahan berlaku hanya setelah Anda setujui.</span>
                {tombolAksi('perubahan', req.id, judul, subjudul)}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderPermintaanSantri = (req: SantriRequest) => {
    const buka = effectiveExpanded === req.id;
    const lama = req.data_lama ?? {};
    const santri = santriById(req.santri_id);
    const namaTampil =
      req.request_type === 'tambah'
        ? req.payload.nama ?? 'Santri baru'
        : String(lama.nama ?? santri?.nama ?? 'Santri');
    const jenisLabel =
      req.request_type === 'tambah'
        ? 'Tambah santri'
        : req.request_type === 'edit'
          ? 'Edit santri'
          : req.request_type === 'naik_kelas'
            ? 'Kenaikan kelas'
            : 'Hapus santri';
    const tone = req.request_type === 'tambah' ? 'green' : req.request_type === 'edit' ? 'blue' : req.request_type === 'naik_kelas' ? 'amber' : 'red';
    const judul = `${jenisLabel} · ${namaTampil}`;
    const subjudul = `Kelas ${kelasNama(req.class_id)}`;
    const statusBaru = String(req.payload.status ?? 'aktif');
    return (
      <div key={req.id} className="approval-card">
        <div className="approval-head">
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="flex flex-wrap" style={{ gap: 7 }}>
              <span className="approval-title">{judul}</span>
              <StatusBadge status={req.status} />
              <Badge tone={tone}>{jenisLabel}</Badge>
            </div>
            <div className="approval-meta">
              <span>Kelas {kelasNama(req.class_id)}</span>
              <span>Diajukan: {profilNama(req.diajukan_oleh)}</span>
              <span>{formatTanggalWaktu(req.submitted_at)}</span>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggle(req.id)}>
            {buka ? <ChevronUp size={14} /> : <Eye size={14} />}
            {buka ? 'Tutup rincian' : 'Periksa permintaan'}
          </button>
        </div>
        {buka && (
          <div className="approval-body">
            {req.alasan && (
              <div className="note-box mb-2">
                <strong>Alasan wali kelas:</strong> {req.alasan}
              </div>
            )}
            {req.status === 'ditolak' && req.alasan_penolakan && (
              <div className="note-box red mb-2">
                <strong>Alasan penolakan admin:</strong> {req.alasan_penolakan}
              </div>
            )}
            <div className="approval-detail">
              {req.request_type === 'tambah' && (
                <dl className="kv">
                  <InfoRow label="NIS">{req.payload.nis}</InfoRow>
                  <InfoRow label="Nama">{req.payload.nama}</InfoRow>
                  <InfoRow label="Kelas">{kelasNama(req.class_id)}</InfoRow>
                  <InfoRow label="Status">
                    <StatusBadge status="aktif" />
                  </InfoRow>
                </dl>
              )}
              {req.request_type === 'edit' && (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Sebelum</th>
                        <th>Sesudah</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="strong">NIS</td>
                        <td>{String(lama.nis ?? '—')}</td>
                        <td className="strong">{req.payload.nis ?? '—'}</td>
                      </tr>
                      <tr>
                        <td className="strong">Nama</td>
                        <td>{String(lama.nama ?? '—')}</td>
                        <td className="strong">{req.payload.nama ?? '—'}</td>
                      </tr>
                      <tr>
                        <td className="strong">Kelas</td>
                        <td>{String(lama.kelas ?? kelasNama(req.class_id))}</td>
                        <td className="strong">{kelasNama(req.class_id)}</td>
                      </tr>
                      <tr>
                        <td className="strong">Status</td>
                        <td>{STATUS_LABEL[(lama.status as keyof typeof STATUS_LABEL) ?? 'aktif'] ?? String(lama.status ?? '—')}</td>
                        <td>
                          <StatusBadge status={statusBaru} />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
              {req.request_type === 'edit' && req.payload.catatan_status && req.payload.catatan_status !== req.alasan && (
                <div className="note-box mt-2">
                  <strong>Catatan perubahan status:</strong> {req.payload.catatan_status}
                </div>
              )}
              {req.request_type === 'hapus' && (
                <>
                  <dl className="kv">
                    <InfoRow label="NIS">{String(lama.nis ?? '—')}</InfoRow>
                    <InfoRow label="Nama">{String(lama.nama ?? '—')}</InfoRow>
                    <InfoRow label="Kelas">{String(lama.kelas ?? kelasNama(req.class_id))}</InfoRow>
                    <InfoRow label="Status">
                      <StatusBadge status={String(lama.status ?? 'aktif')} />
                    </InfoRow>
                  </dl>
                  <div className="note-box red mt-2">
                    Jika disetujui, data santri dihapus dari daftar aktif (soft delete). Riwayat dan audit tetap tersimpan, dan
                    santri tidak lagi masuk ranking maupun rekap aktif.
                  </div>
                </>
              )}
              {req.request_type === 'naik_kelas' && (
                <>
                  <dl className="kv">
                    <InfoRow label="Santri">{String(lama.nama ?? santri?.nama ?? '—')}</InfoRow>
                    <InfoRow label="NIS">{String(lama.nis ?? santri?.nis ?? '—')}</InfoRow>
                    <InfoRow label="Asal">{String(lama.tahun_asal ?? '—')} · kelas {String(lama.kelas_asal ?? '—')}</InfoRow>
                    <InfoRow label="Tujuan">Kelas {kelasNama(req.class_id)} · T.A. {workspace.academic_years.find((y) => y.id === req.academic_year_id)?.nama ?? '—'}</InfoRow>
                  </dl>
                  <div className="note-box mt-2">
                    Jika disetujui, santri akan terdaftar di kelas tujuan pada tahun ajaran aktif. Santri yang tidak diajukan tidak dinaikkan.
                  </div>
                </>
              )}
            </div>
            {req.status === 'menunggu' && (
              <div className="flex-between mt-3">
                <span className="hint">Perubahan data baru berlaku setelah Anda setujui.</span>
                {tombolAksi('santri', req.id, judul, subjudul)}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <PageHead
        eyebrow="Persetujuan"
        title={readOnly ? 'Status Persetujuan' : 'Pusat Persetujuan'}
        subtitle={readOnly ? 'Pantau pengajuan yang menunggu atau sudah diputuskan.' : 'Periksa pengajuan sebelum disetujui.'}
        actions={
          readOnly ? (
            <Badge tone="green">
              <ShieldCheck size={13} /> Hanya baca
            </Badge>
          ) : (
            <Badge tone={totalPending ? 'amber' : 'green'}>
              <Clock3 size={13} /> {totalPending ? `${totalPending} menunggu` : 'Semua selesai'}
            </Badge>
          )
        }
      />

      <div className="flex-between mb-3" style={{ gap: 12 }}>
        <div className="segmented">
          <button type="button" className={tab === 'nilai' ? 'active' : ''} onClick={() => gantiTab('nilai')}>
            Nilai Bulanan <span className="count">{pendingNilai.length}</span>
          </button>
          <button type="button" className={tab === 'perubahan' ? 'active' : ''} onClick={() => gantiTab('perubahan')}>
            Perubahan Nilai <span className="count">{pendingPerubahan.length}</span>
          </button>
          <button type="button" className={tab === 'santri' ? 'active' : ''} onClick={() => gantiTab('santri')}>
            Permintaan Santri <span className="count">{pendingSantri.length}</span>
          </button>
        </div>
        <div className="segmented">
          <button type="button" className={statusFilter === 'menunggu' ? 'active' : ''} onClick={() => { setStatusFilter('menunggu'); setExpandedId('auto'); }}>
            Menunggu
          </button>
          <button type="button" className={statusFilter === 'semua' ? 'active' : ''} onClick={() => { setStatusFilter('semua'); setExpandedId('auto'); }}>
            Semua status
          </button>
        </div>
      </div>

      {tab === 'nilai' && (
        <div className="stack-sm">
          {daftarNilai.length === 0 ? (
            <div className="card card-pad">
              <EmptyState
                icon={<CheckCheck size={22} />}
                title={statusFilter === 'menunggu' ? 'Tidak ada pengajuan nilai yang menunggu' : 'Belum ada pengajuan nilai'}
                text={
                  statusFilter === 'menunggu'
                    ? 'Semua pengajuan nilai sudah diputuskan. Pilih "Semua status" untuk melihat riwayat keputusan.'
                    : 'Pengajuan yang dikirim guru akan tampil di sini beserta rincian nilainya.'
                }
              />
            </div>
          ) : (
            daftarNilai.map(renderNilai)
          )}
        </div>
      )}

      {tab === 'perubahan' && (
        <div className="stack-sm">
          {daftarPerubahan.length === 0 ? (
            <div className="card card-pad">
              <EmptyState
                icon={<FilePenLine size={22} />}
                title={statusFilter === 'menunggu' ? 'Tidak ada perubahan nilai yang menunggu' : 'Belum ada pengajuan perubahan nilai'}
                text="Guru mengajukan perubahan nilai lewat menu Perubahan Nilai. Nilai lama dan baru akan tampil di sini untuk Anda periksa."
              />
            </div>
          ) : (
            daftarPerubahan.map(renderPerubahan)
          )}
        </div>
      )}

      {tab === 'santri' && (
        <div className="stack-sm">
          {daftarSantri.length === 0 ? (
            <div className="card card-pad">
              <EmptyState
                icon={<UsersRound size={22} />}
                title={statusFilter === 'menunggu' ? 'Tidak ada permintaan santri yang menunggu' : 'Belum ada permintaan santri'}
                text="Wali kelas mengajukan tambah, edit, atau hapus data santri. Semua perubahan menunggu persetujuan Anda."
              />
            </div>
          ) : (
            daftarSantri.map(renderPermintaanSantri)
          )}
        </div>
      )}

      {!readOnly && (
        <div className="card card-pad mt-4">
          <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
            <span className="stat-ic gold" style={{ width: 36, height: 36, flexBasis: 36 }}>
              <Info size={17} />
            </span>
            <div>
              <strong style={{ fontSize: 13 }}>Catatan persetujuan</strong>
              <p className="hint" style={{ marginTop: 3, fontSize: 12.5 }}>
                Satu pengajuan nilai mencakup satu mapel untuk satu kelas pada satu bulan. Menyetujui pengajuan berarti seluruh
                rincian nilai di dalamnya masuk ke rekap dan ranking. Penolakan wajib disertai alasan agar guru dapat memperbaiki.
              </p>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={target !== null}
        onClose={() => { if (!proses) setTarget(null); }}
        title={target ? `${target.aksi === 'setujui' ? 'Setujui' : 'Tolak'} ${JENIS_LABEL[target.jenis]}?` : ''}
        subtitle={target ? `${target.judul} · ${target.sub}` : undefined}
        size="narrow"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setTarget(null)} disabled={proses}>
              Batal
            </button>
            <button
              type="button"
              className={target?.aksi === 'tolak' ? 'btn btn-danger-solid' : 'btn btn-primary'}
              onClick={() => void kirimKeputusan()}
              disabled={proses}
            >
              {proses ? <span className="loader" /> : target?.aksi === 'tolak' ? <X size={15} /> : <Check size={15} />}
              {proses ? 'Memproses…' : target?.aksi === 'tolak' ? 'Tolak Pengajuan' : 'Setujui Pengajuan'}
            </button>
          </>
        }
      >
        {target?.aksi === 'setujui' ? (
          <div className="alert alert-info">
            <CheckCheck size={17} />
            <div>
              {target.jenis === 'nilai' && 'Nilai pada pengajuan ini akan langsung masuk rekap dan ranking santri aktif.'}
              {target.jenis === 'perubahan' && 'Nilai baru akan menggantikan nilai lama di rekap dan ranking. Nilai lama tetap tercatat di riwayat perubahan.'}
              {target.jenis === 'santri' && 'Permintaan wali kelas akan langsung diterapkan ke data santri dan tercatat di riwayat.'}
            </div>
          </div>
        ) : (
          <>
            <div className="alert alert-danger">
              <Info size={17} />
              <div>Pengajuan akan dikembalikan ke pengaju. Nilai atau data yang dikirim tidak dipakai.</div>
            </div>
            <div className="field">
              <label htmlFor="alasan-tolak">
                Alasan penolakan <span className="req">*</span>
              </label>
              <textarea
                id="alasan-tolak"
                className="textarea"
                placeholder="Tuliskan alasan yang jelas agar guru atau wali kelas dapat memperbaiki pengajuan."
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                disabled={proses}
              />
              <span className="hint">Alasan akan terlihat oleh pengaju dan tersimpan di riwayat perubahan.</span>
            </div>
          </>
        )}
        {modalError && <div className="form-error">{modalError}</div>}
      </Modal>
    </>
  );
}

