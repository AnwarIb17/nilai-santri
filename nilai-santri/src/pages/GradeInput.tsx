import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  ClipboardPenLine,
  Clock3,
  FilePenLine,
  Info,
  LockKeyhole,
  Save,
  Send,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import { BULAN, formatBulan, formatRataRata, formatTanggalWaktu, formatNilai, ROLE_LABEL } from '../lib/format';
import { santriAktifDiKelas } from '../lib/ranking';
import { Avatar, Badge, EmptyState, PageHead, StatusBadge } from '../components/ui';

export default function GradeInput() {
  const { workspace, profile, refresh, notify } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tahunAktif = workspace.academic_years.find((y) => y.status === 'aktif');

  const penugasan = useMemo(() => {
    if (!tahunAktif || !profile) return [];
    const kelasIds = new Set(workspace.classes.filter((c) => c.academic_year_id === tahunAktif.id).map((c) => c.id));
    return workspace.teaching_assignments.filter((t) => t.guru_id === profile.id && kelasIds.has(t.class_id));
  }, [workspace, profile, tahunAktif]);

  const kelasOptions = useMemo(() => {
    const ids = [...new Set(penugasan.map((t) => t.class_id))];
    return ids
      .map((id) => workspace.classes.find((c) => c.id === id))
      .filter((k): k is NonNullable<typeof k> => Boolean(k))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }));
  }, [penugasan, workspace.classes]);

  const qKelas = searchParams.get('class');
  const qMapel = searchParams.get('subject');
  const qBulan = Number(searchParams.get('bulan'));

  const kelasAwal =
    kelasOptions.find((k) => k.id === qKelas)?.id ??
    (qKelas ? kelasOptions[0]?.id : undefined) ??
    kelasOptions[0]?.id ??
    '';
  const mapelUntukKelas = penugasan.filter((t) => t.class_id === kelasAwal).map((t) => t.subject_id);
  const mapelAwal =
    mapelUntukKelas.find((id) => id === qMapel) ??
    mapelUntukKelas[0] ??
    '';
  const bulanAwal = Number.isInteger(qBulan) && qBulan >= 1 && qBulan <= 12 ? qBulan : new Date().getMonth() + 1;

  const [kelasId, setKelasId] = useState(kelasAwal);
  const [mapelId, setMapelId] = useState(mapelAwal);
  const [bulan, setBulan] = useState(bulanAwal);
  const [nilai, setNilai] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<'draft' | 'kirim' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mapelOptions = penugasan
    .filter((t) => t.class_id === kelasId)
    .map((t) => workspace.subjects.find((s) => s.id === t.subject_id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const santriList = useMemo(() => {
    if (!tahunAktif || !kelasId) return [];
    return santriAktifDiKelas(workspace, tahunAktif.id, kelasId);
  }, [workspace, tahunAktif, kelasId]);

  const submission = tahunAktif
    ? workspace.grade_submissions.find((s) => s.class_id === kelasId && s.subject_id === mapelId && s.bulan === bulan)
    : undefined;

  const entriesSub = submission ? workspace.grade_entries.filter((e) => e.submission_id === submission.id) : [];
  const status = submission?.status ?? null;
  const bisaEdit = status === null || status === 'draft' || status === 'ditolak';

  useEffect(() => {
    const awal: Record<string, string> = {};
    for (const s of santriList) {
      const entry = entriesSub.find((e) => e.santri_id === s.id);
      awal[s.id] = entry ? String(entry.nilai) : '';
    }
    setNilai(awal);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kelasId, mapelId, bulan, submission?.id, submission?.status, submission?.updated_at, workspace.santri, workspace.santri_enrollments]);

  const pilihKelas = (id: string) => {
    setKelasId(id);
    const mapelPertama = penugasan.find((t) => t.class_id === id)?.subject_id ?? '';
    setMapelId(mapelPertama);
    const next = new URLSearchParams(searchParams);
    next.set('class', id);
    if (mapelPertama) next.set('subject', mapelPertama);
    next.set('bulan', String(bulan));
    setSearchParams(next, { replace: true });
  };

  const pilihMapel = (id: string) => {
    setMapelId(id);
    const next = new URLSearchParams(searchParams);
    next.set('class', kelasId);
    next.set('subject', id);
    next.set('bulan', String(bulan));
    setSearchParams(next, { replace: true });
  };

  const pilihBulan = (b: number) => {
    setBulan(b);
    const next = new URLSearchParams(searchParams);
    if (kelasId) next.set('class', kelasId);
    if (mapelId) next.set('subject', mapelId);
    next.set('bulan', String(b));
    setSearchParams(next, { replace: true });
  };

  const nilaiNum = (santriId: string): number | null => {
    const raw = (nilai[santriId] ?? '').trim();
    if (raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  };

  const tidakValid = (santriId: string): boolean => {
    const raw = (nilai[santriId] ?? '').trim();
    if (raw === '') return false;
    const n = Number(raw);
    return !Number.isFinite(n) || n < 0 || n > 100;
  };

  const terisi = santriList.filter((s) => (nilai[s.id] ?? '').trim() !== '' && !tidakValid(s.id));
  const rata = terisi.length ? terisi.reduce((acc, s) => acc + (nilaiNum(s.id) ?? 0), 0) / terisi.length : null;
  const adaInvalid = santriList.some((s) => tidakValid(s.id));

  const simpan = async (mode: 'draft' | 'kirim') => {
    setError(null);
    if (!tahunAktif || !kelasId || !mapelId) return;
    if (santriList.length === 0) {
      setError('Belum ada santri aktif di kelas ini.');
      return;
    }
    if (adaInvalid) {
      setError('Ada nilai yang tidak valid. Nilai harus berupa angka 0 sampai 100, tidak boleh minus dan tidak boleh lebih dari 100.');
      return;
    }
    if (mode === 'kirim') {
      const kosong = santriList.filter((s) => (nilai[s.id] ?? '').trim() === '');
      if (kosong.length > 0) {
        setError(`Masih ada ${kosong.length} santri yang belum diisi nilainya: ${kosong.map((s) => s.nama).join(', ')}.`);
        return;
      }
    }
    const entries = santriList
      .filter((s) => (nilai[s.id] ?? '').trim() !== '')
      .map((s) => ({ santri_id: s.id, nilai: Math.round(Number(nilai[s.id]) * 100) / 100 }));
    setSaving(mode);
    try {
      await api.guruSaveGrades({
        academic_year_id: tahunAktif.id,
        class_id: kelasId,
        subject_id: mapelId,
        bulan,
        entries,
        mode,
      });
      await refresh();
      if (mode === 'kirim') {
        notify('success', `Nilai ${mapelOptions.find((m) => m.id === mapelId)?.nama ?? ''} bulan ${formatBulan(bulan)} berhasil dikirim ke admin.`);
      } else {
        notify('success', 'Draf nilai berhasil disimpan.');
      }
    } catch (e) {
      setError(rapikanPesanError(e));
    } finally {
      setSaving(null);
    }
  };

  if (!profile) return null;

  if (!tahunAktif) {
    return (
      <>
        <PageHead eyebrow="Ruang guru" title="Input Nilai" />
        <div className="card card-pad">
          <EmptyState icon={<Info size={22} />} title="Belum ada tahun ajaran aktif" text="Tahun ajaran sedang ditutup atau belum dibuat. Hubungi admin." />
        </div>
      </>
    );
  }

  if (kelasOptions.length === 0) {
    return (
      <>
        <PageHead eyebrow={`Tahun ajaran ${tahunAktif.nama}`} title="Input Nilai" />
        <div className="card card-pad">
          <EmptyState
            icon={<BookOpenCheck size={22} />}
            title="Belum ada kelas yang Anda ajar"
            text="Admin belum memetakan Anda ke kelas dan mata pelajaran di tahun ajaran aktif. Hubungi admin untuk mendapatkan pemetaan."
          />
        </div>
      </>
    );
  }

  const kelas = kelasOptions.find((k) => k.id === kelasId);
  const mapel = mapelOptions.find((m) => m.id === mapelId);

  return (
    <>
      <PageHead
        eyebrow={`Tahun ajaran ${tahunAktif.nama}`}
        title="Input Nilai"
        subtitle="Isi nilai lalu kirim pengajuan."
      />

      <div className="card card-pad mb-3">
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
          <div className="field">
            <label htmlFor="pilih-kelas">Kelas yang diajar</label>
            <select id="pilih-kelas" className="select" value={kelasId} onChange={(e) => pilihKelas(e.target.value)}>
              {kelasOptions.map((k) => (
                <option key={k.id} value={k.id}>
                  Kelas {k.nama}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="pilih-mapel">Mata pelajaran</label>
            <select id="pilih-mapel" className="select" value={mapelId} onChange={(e) => pilihMapel(e.target.value)}>
              {mapelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nama} ({m.kode})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="pilih-bulan">Bulan ulangan</label>
            <select id="pilih-bulan" className="select" value={bulan} onChange={(e) => pilihBulan(Number(e.target.value))}>
              {BULAN.map((nama, i) => (
                <option key={nama} value={i + 1}>
                  {nama}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {status === 'disetujui' && (
        <div className="alert alert-info mb-3">
          <CheckCircle2 size={18} />
          <div style={{ flex: 1 }}>
            <strong>Nilai sudah disetujui admin{submission?.reviewed_at ? ` pada ${formatTanggalWaktu(submission.reviewed_at)}` : ''}.</strong>{' '}
            Nilai ini sudah masuk rekap dan ranking. Untuk mengubahnya, ajukan permintaan perubahan nilai kepada admin.
            <div className="mt-2">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigate(`/perubahan-nilai?class=${kelasId}&subject=${mapelId}&bulan=${bulan}`)}
              >
                <FilePenLine size={14} /> Ajukan Perubahan Nilai
              </button>
            </div>
          </div>
        </div>
      )}
      {status === 'menunggu' && (
        <div className="alert alert-warn mb-3">
          <Clock3 size={18} />
          <div>
            <strong>Sedang menunggu persetujuan admin.</strong> Dikirim {formatTanggalWaktu(submission?.submitted_at)}. Nilai belum
            masuk rekap dan ranking sampai disetujui, dan belum dapat diubah selama menunggu.
          </div>
        </div>
      )}
      {status === 'ditolak' && (
        <div className="alert alert-danger mb-3">
          <AlertTriangle size={18} />
          <div>
            <strong>Pengajuan ditolak admin{submission?.reviewed_at ? ` pada ${formatTanggalWaktu(submission.reviewed_at)}` : ''}.</strong>
            {submission?.alasan_penolakan && <div style={{ marginTop: 3 }}>Alasan: {submission.alasan_penolakan}</div>}
            <div style={{ marginTop: 3 }}>Perbaiki nilai di bawah, lalu kirim ulang sebagai pengajuan baru.</div>
          </div>
        </div>
      )}
      {status === 'draft' && (
        <div className="alert alert-info mb-3">
          <Save size={18} />
          <div>
            <strong>Draf tersimpan{submission?.updated_at ? ` ${formatTanggalWaktu(submission.updated_at)}` : ''}.</strong> Draf belum
            dikirim ke admin. Lengkapi nilai lalu tekan "Kirim ke Admin".
          </div>
        </div>
      )}

      <div className="grid-main">
        <div className="card card-pad">
          <div className="card-head">
            <div>
              <h3>
                {mapel?.nama ?? 'Mapel'} · Kelas {kelas?.nama ?? ''} · {formatBulan(bulan)}
              </h3>
              <p>
                {santriList.length} santri aktif · {terisi.length} nilai terisi
              </p>
            </div>
            <div className="flex flex-wrap" style={{ gap: 6 }}>
              {status && <StatusBadge status={status} />}
              {!bisaEdit && (
                <Badge tone="gray">
                  <LockKeyhole size={12} /> Hanya baca
                </Badge>
              )}
            </div>
          </div>

          {santriList.length === 0 ? (
            <EmptyState icon={<ClipboardPenLine size={22} />} title="Belum ada santri aktif" text="Belum ada santri aktif yang terdaftar di kelas ini untuk tahun ajaran aktif." />
          ) : (
            <>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ width: 42 }}>No</th>
                      <th>Santri</th>
                      <th style={{ width: 128 }} className="center">
                        Nilai (0–100)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {santriList.map((s, i) => {
                      const invalid = tidakValid(s.id);
                      return (
                        <tr key={s.id}>
                          <td className="muted">{i + 1}</td>
                          <td>
                            <div className="cell-person">
                              <Avatar nama={s.nama} />
                              <div>
                                <span className="strong">{s.nama}</span>
                                <span className="sub">NIS {s.nis}</span>
                              </div>
                            </div>
                          </td>
                          <td className="center">
                            {bisaEdit ? (
                              <>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  max={100}
                                  step="0.01"
                                  className={`input nilai-input${invalid ? ' salah' : ''}`}
                                  value={nilai[s.id] ?? ''}
                                  placeholder="—"
                                  aria-label={`Nilai ${s.nama}`}
                                  onChange={(e) => setNilai((prev) => ({ ...prev, [s.id]: e.target.value }))}
                                />
                                {invalid && <span className="error-text" style={{ fontSize: 10.5 }}>Harus 0–100</span>}
                              </>
                            ) : (
                              <strong style={{ fontSize: 16, color: 'var(--forest-900)' }}>{formatNilai(entriesSub.find((e) => e.santri_id === s.id)?.nilai)}</strong>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {error && <div className="form-error mt-3">{error}</div>}

              {bisaEdit ? (
                <div className="flex-between mt-3">
                  <span className="hint">
                    Nilai harus angka 0–100. Saat dikirim, semua santri aktif wajib memiliki nilai.
                  </span>
                  <div className="flex flex-wrap">
                    <button type="button" className="btn btn-secondary" onClick={() => void simpan('draft')} disabled={saving !== null}>
                      {saving === 'draft' ? <span className="loader" style={{ borderColor: 'var(--line-2)', borderTopColor: 'var(--forest-700)' }} /> : <Save size={15} />}
                      Simpan Draf
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => void simpan('kirim')} disabled={saving !== null}>
                      {saving === 'kirim' ? <span className="loader" /> : <Send size={15} />}
                      {saving === 'kirim' ? 'Mengirim…' : status === 'ditolak' ? 'Kirim Ulang ke Admin' : 'Kirim ke Admin'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="hint mt-3">
                  {status === 'disetujui'
                    ? 'Form dikunci karena nilai sudah disetujui. Gunakan tombol "Ajukan Perubahan Nilai" di atas untuk revisi.'
                    : 'Form dikunci sementara pengajuan menunggu keputusan admin.'}
                </p>
              )}
            </>
          )}
        </div>

        <div className="stack">
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Ringkasan pengisian</h3>
               </div>
            </div>
            <div className="stack-sm">
              <div className="flex-between">
                <span className="small muted">Santri aktif</span>
                <strong>{santriList.length}</strong>
              </div>
              <div className="flex-between">
                <span className="small muted">Nilai terisi</span>
                <strong>
                  {terisi.length} / {santriList.length}
                </strong>
              </div>
              <div className="rekap-bar">
                <span style={{ width: `${santriList.length ? (terisi.length / santriList.length) * 100 : 0}%` }} />
              </div>
              <div className="flex-between">
                <span className="small muted">Rata-rata sementara</span>
                <strong style={{ fontFamily: 'var(--serif)', fontSize: 23, color: 'var(--forest-900)' }}>{rata === null ? '—' : formatRataRata(rata)}</strong>
              </div>
              {adaInvalid && (
                <div className="form-error">Ada nilai di luar rentang 0–100. Perbaiki sebelum menyimpan.</div>
              )}
            </div>
          </div>
          <div className="card card-pad">
            <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
              <span className="stat-ic gold" style={{ width: 35, height: 35, flexBasis: 35 }}>
                <Info size={16} />
              </span>
              <div>
                <strong style={{ fontSize: 13 }}>Aturan pengajuan</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 17, display: 'grid', gap: 5, fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.55 }}>
                  <li>Satu pengajuan = satu kelas, satu mapel, satu bulan.</li>
                  <li>Nilai 0–100, tanpa minus dan tidak lebih dari 100.</li>
                  <li>Nilai menunggu atau ditolak belum dihitung di ranking.</li>
                  <li>Setelah disetujui, perubahan hanya lewat pengajuan revisi.</li>
                </ul>
              </div>
            </div>
          </div>
          <div className="card card-pad">
            <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
              <span className="stat-ic" style={{ width: 35, height: 35, flexBasis: 35 }}>
                <BookOpenCheck size={16} />
              </span>
              <div>
                <strong style={{ fontSize: 13 }}>Penugasan Anda</strong>
                <p className="hint" style={{ marginTop: 4, fontSize: 12.5 }}>
                  {ROLE_LABEL[profile.role]} · {penugasan.length} kelas–mapel diajar di tahun ajaran {tahunAktif.nama}.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
