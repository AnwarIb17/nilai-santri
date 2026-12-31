import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock3,
  Info,
  RefreshCw,
  UsersRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import { formatTanggalWaktu } from '../lib/format';
import { Avatar, Badge, EmptyState, PageHead, StatusBadge } from '../components/ui';

export default function WaliPromotion() {
  const { workspace, profile, refresh, notify, refreshing } = useApp();
  const tahunAktif = workspace.academic_years.find((y) => y.status === 'aktif');

  const tahunSumber = useMemo(
    () =>
      workspace.academic_years
        .filter((y) => y.status === 'ditutup')
        .filter((y) =>
          workspace.classes.some((c) => c.academic_year_id === y.id && c.wali_kelas_id === profile?.id),
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [workspace.academic_years, workspace.classes, profile],
  );

  const [sumberId, setSumberId] = useState<string>(() => tahunSumber[0]?.id ?? '');
  const sumber = tahunSumber.find((y) => y.id === sumberId) ?? tahunSumber[0];

  const kelasSumber = sumber
    ? workspace.classes.find((c) => c.academic_year_id === sumber.id && c.wali_kelas_id === profile?.id)
    : undefined;

  const santriSumber = useMemo(() => {
    if (!sumber || !kelasSumber) return [];
    const ids = new Set(
      workspace.santri_enrollments
        .filter((e) => e.academic_year_id === sumber.id && e.class_id === kelasSumber.id)
        .map((e) => e.santri_id),
    );
    return workspace.santri
      .filter((s) => ids.has(s.id) && !s.deleted_at && s.status === 'aktif')
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [workspace, sumber, kelasSumber]);

  const [terpilih, setTerpilih] = useState<Set<string>>(new Set());
  const [targetKelasId, setTargetKelasId] = useState<string>('');
  const [alasan, setAlasan] = useState('');
  const [mengirim, setMengirim] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kelasAktif = tahunAktif ? workspace.classes.filter((c) => c.academic_year_id === tahunAktif.id).sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true })) : [];

  const toggle = (id: string) => {
    setTerpilih((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const pilihSemua = () => {
    if (terpilih.size === santriSumber.length) setTerpilih(new Set());
    else setTerpilih(new Set(santriSumber.map((s) => s.id)));
  };

  const permintaanSaya = useMemo(
    () =>
      workspace.santri_requests
        .filter((r) => r.diajukan_oleh === profile?.id && r.request_type === 'naik_kelas')
        .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at)),
    [workspace.santri_requests, profile],
  );

  const kirim = async () => {
    if (!tahunAktif || !sumber || !kelasSumber || !targetKelasId) {
      setError('Pilih tahun ajaran asal, santri, dan kelas tujuan terlebih dahulu.');
      return;
    }
    if (terpilih.size === 0) {
      setError('Pilih minimal satu santri yang akan dinaikkan.');
      return;
    }
    setError(null);
    setMengirim(true);
    try {
      for (const id of terpilih) {
        await api.waliSubmitSantriRequest({
          academic_year_id: tahunAktif.id,
          request_type: 'naik_kelas',
          santri_id: id,
          payload: {
            from_year_id: sumber.id,
            from_class_id: kelasSumber.id,
            to_class_id: targetKelasId,
          },
          alasan: alasan.trim() || null,
        });
      }
      await refresh();
      notify('success', `${terpilih.size} permintaan kenaikan kelas terkirim ke admin. Santri akan dinaikkan setelah disetujui.`);
      setTerpilih(new Set());
      setAlasan('');
    } catch (e) {
      setError(rapikanPesanError(e));
    } finally {
      setMengirim(false);
    }
  };

  if (!tahunAktif) {
    return (
      <>
        <PageHead eyebrow="Wali kelas" title="Kenaikan Kelas" />
        <div className="card card-pad">
          <EmptyState
            icon={<UsersRound size={22} />}
            title="Belum ada tahun ajaran aktif"
            text="Kenaikan kelas hanya dapat diajukan saat ada tahun ajaran aktif sebagai tujuan."
          />
        </div>
      </>
    );
  }

  if (tahunSumber.length === 0) {
    return (
      <>
        <PageHead eyebrow="Wali kelas" title="Kenaikan Kelas" />
        <div className="card card-pad">
          <EmptyState
            icon={<UsersRound size={22} />}
            title="Belum ada tahun ajaran sebelumnya"
            text="Kenaikan kelas tersedia setelah ada tahun ajaran yang ditutup dan Anda tercatat sebagai wali kelas di sana."
          />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead
        eyebrow={`Wali kelas · T.A. aktif ${tahunAktif.nama}`}
        title="Kenaikan Kelas"
        subtitle="Ajukan santri yang akan naik ke tahun ajaran aktif. Hanya santri yang Anda pilih yang akan dinaikkan."
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => void refresh().catch(() => undefined)} disabled={refreshing}>
            <RefreshCw size={15} style={{ animation: refreshing ? 'spin 0.9s linear infinite' : undefined }} /> Muat Ulang
          </button>
        }
      />

      <div className="alert alert-info mb-3">
        <Info size={17} />
        <div>
          Kenaikan kelas tidak otomatis. Pilih santri yang naik dari kelas Anda pada tahun ajaran sebelumnya, lalu ajukan ke
          admin. Santri yang tidak Anda pilih tidak dinaikkan. Admin akan memproses permintaan di Pusat Persetujuan.
        </div>
      </div>

      <div className="card card-pad mb-3">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="sumber-tahun">Tahun ajaran asal</label>
            <select id="sumber-tahun" className="select" value={sumber?.id ?? ''} onChange={(e) => { setSumberId(e.target.value); setTerpilih(new Set()); }}>
              {tahunSumber.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.nama} (ditutup {formatTanggalWaktu(y.closed_at ?? y.created_at).split(',')[0]})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Kelas asal</label>
            <input className="input" value={kelasSumber ? `Kelas ${kelasSumber.nama}` : '—'} disabled />
          </div>
          <div className="field">
            <label htmlFor="target-kelas">Kelas tujuan (T.A. {tahunAktif.nama})</label>
            <select id="target-kelas" className="select" value={targetKelasId} onChange={(e) => setTargetKelasId(e.target.value)}>
              <option value="">Pilih kelas tujuan…</option>
              {kelasAktif.map((k) => (
                <option key={k.id} value={k.id}>
                  Kelas {k.nama}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Santri terpilih</label>
            <input className="input" value={`${terpilih.size} dari ${santriSumber.length} santri aktif`} disabled />
          </div>
        </div>
      </div>

      <div className="card card-pad mb-3">
        <div className="card-head">
          <div>
            <h3>Santri aktif di kelas {kelasSumber?.nama ?? '—'}</h3>
            <p className="hint">Centang santri yang akan dinaikkan ke tahun ajaran aktif.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={pilihSemua} disabled={santriSumber.length === 0}>
            {terpilih.size === santriSumber.length && santriSumber.length > 0 ? 'Batal pilih semua' : 'Pilih semua'}
          </button>
        </div>
        {santriSumber.length === 0 ? (
          <EmptyState icon={<UsersRound size={22} />} title="Tidak ada santri aktif" text="Tidak ada santri aktif di kelas ini pada tahun ajaran asal." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 44 }}></th>
                  <th>Santri</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {santriSumber.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={terpilih.has(s.id)}
                        onChange={() => toggle(s.id)}
                        style={{ accentColor: 'var(--forest-700)' }}
                      />
                    </td>
                    <td>
                      <div className="cell-person">
                        <Avatar nama={s.nama} />
                        <div>
                          <span className="strong">{s.nama}</span>
                          <span className="sub">NIS {s.nis}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="field mt-3">
          <label htmlFor="alasan-naik">Alasan / keterangan <span className="muted">(opsional)</span></label>
          <textarea id="alasan-naik" className="textarea" style={{ minHeight: 72 }} placeholder="Contoh: Santri lulus ke jenjang berikutnya." value={alasan} onChange={(e) => setAlasan(e.target.value)} disabled={mengirim} />
        </div>
        {error && <div className="form-error">{error}</div>}
        <div className="flex-between mt-3">
          <span className="hint">Santri yang tidak dicentang tidak dinaikkan dan tetap di tahun ajaran asal.</span>
          <button type="button" className="btn btn-primary" onClick={() => void kirim()} disabled={mengirim || terpilih.size === 0 || !targetKelasId}>
            {mengirim ? <span className="loader" /> : <ArrowRight size={14} />}
            {mengirim ? 'Mengirim…' : `Ajukan ${terpilih.size} santri`}
          </button>
        </div>
      </div>

      <div className="card card-pad">
        <div className="card-head">
          <div>
            <h3>Permintaan kenaikan saya</h3>
            <p className="hint">Status permintaan kenaikan kelas yang Anda ajukan.</p>
          </div>
        </div>
        {permintaanSaya.length === 0 ? (
          <EmptyState icon={<Clock3 size={22} />} title="Belum ada permintaan kenaikan" text="Permintaan yang Anda ajukan akan tampil di sini beserta statusnya." />
        ) : (
          <div className="stack-sm">
            {permintaanSaya.map((r) => {
              const santri = workspace.santri.find((s) => s.id === r.santri_id);
              const targetKelas = workspace.classes.find((c) => c.id === r.class_id);
              const fromYear = r.payload.from_year_id ? workspace.academic_years.find((y) => y.id === r.payload.from_year_id) : undefined;
              const fromKelas = r.payload.from_class_id ? workspace.classes.find((c) => c.id === r.payload.from_class_id) : undefined;
              return (
                <div key={r.id} className="approval-card">
                  <div className="approval-head">
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div className="flex flex-wrap" style={{ gap: 7 }}>
                        <span className="approval-title">{santri?.nama ?? 'Santri'} · Kenaikan kelas</span>
                        <StatusBadge status={r.status} />
                        <Badge tone="blue">Kenaikan</Badge>
                      </div>
                      <div className="approval-meta">
                        <span>
                          {fromYear?.nama ?? '—'} kelas {fromKelas?.nama ?? '—'} → {targetKelas ? `kelas ${targetKelas.nama}` : '—'}
                        </span>
                        <span>Diajukan: {formatTanggalWaktu(r.submitted_at)}</span>
                      </div>
                    </div>
                  </div>
                  {r.alasan && (
                    <div className="approval-body">
                      <div className="note-box">{r.alasan}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
