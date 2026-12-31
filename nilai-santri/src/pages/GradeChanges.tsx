import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Clock3, FilePenLine, Info, LockKeyhole, Send, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { rapikanPesanError } from '../lib/backend';
import { formatBulan, formatNilai, formatTanggalWaktu } from '../lib/format';
import { santriAktifDiKelas } from '../lib/ranking';
import { Avatar, Badge, EmptyState, PageHead, StatusBadge } from '../components/ui';

interface OpsiBatch {
  key: string;
  class_id: string;
  subject_id: string;
  bulan: number;
  label: string;
}

export default function GradeChanges() {
  const { workspace, profile, refresh, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const tahunAktif = workspace.academic_years.find((y) => y.status === 'aktif');

  const opsi = useMemo<OpsiBatch[]>(() => {
    if (!tahunAktif || !profile) return [];
    const kelasAktif = new Set(workspace.classes.filter((c) => c.academic_year_id === tahunAktif.id).map((c) => c.id));
    const penugasan = workspace.teaching_assignments.filter((t) => t.guru_id === profile.id && kelasAktif.has(t.class_id));
    const hasil: OpsiBatch[] = [];
    for (const t of penugasan) {
      const subs = workspace.grade_submissions
        .filter((s) => s.class_id === t.class_id && s.subject_id === t.subject_id && s.status === 'disetujui')
        .sort((a, b) => a.bulan - b.bulan);
      for (const s of subs) {
        const kelas = workspace.classes.find((c) => c.id === t.class_id)?.nama ?? '—';
        const mapel = workspace.subjects.find((x) => x.id === t.subject_id)?.nama ?? '—';
        hasil.push({
          key: `${t.class_id}|${t.subject_id}|${s.bulan}`,
          class_id: t.class_id,
          subject_id: t.subject_id,
          bulan: s.bulan,
          label: `${mapel} · Kelas ${kelas} · ${formatBulan(s.bulan)}`,
        });
      }

    }
    return hasil;
  }, [workspace, profile, tahunAktif]);

  const qKey = `${searchParams.get('class') ?? ''}|${searchParams.get('subject') ?? ''}|${searchParams.get('bulan') ?? ''}`;
  const [selectedKey, setSelectedKey] = useState(() => (opsi.some((o) => o.key === qKey) ? qKey : opsi[0]?.key ?? ''));
  const [nilaiBaru, setNilaiBaru] = useState<Record<string, string>>({});
  const [alasan, setAlasan] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const batch = opsi.find((o) => o.key === selectedKey) ?? opsi[0];

  useEffect(() => {
    if (opsi.length > 0 && !opsi.some((o) => o.key === selectedKey)) {
      setSelectedKey(opsi[0].key);
    }
  }, [opsi, selectedKey]);

  const santriList = useMemo(() => {
    if (!tahunAktif || !batch) return [];
    return santriAktifDiKelas(workspace, tahunAktif.id, batch.class_id);
  }, [workspace, tahunAktif, batch]);

  const gradeBatch = useMemo(() => {
    if (!tahunAktif || !batch) return [];
    return workspace.grades.filter(
      (g) =>
        g.academic_year_id === tahunAktif.id &&
        g.class_id === batch.class_id &&
        g.subject_id === batch.subject_id &&
        g.bulan === batch.bulan,
    );
  }, [workspace.grades, tahunAktif, batch]);

  const riwayat = useMemo(() => {
    if (!batch) return [];
    return workspace.grade_change_requests
      .filter((r) => r.class_id === batch.class_id && r.subject_id === batch.subject_id && r.bulan === batch.bulan)
      .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  }, [workspace.grade_change_requests, batch]);

  const pending = riwayat.find((r) => r.status === 'menunggu');
  const terkunci = Boolean(pending);

  useEffect(() => {
    const awal: Record<string, string> = {};
    for (const s of santriList) {
      const g = gradeBatch.find((x) => x.santri_id === s.id);
      awal[s.id] = g ? String(g.nilai) : '';
    }
    setNilaiBaru(awal);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch?.key, workspace.grades, workspace.grade_change_requests, workspace.santri, workspace.santri_enrollments]);

  const pilihBatch = (key: string) => {
    setSelectedKey(key);
    setAlasan('');
    setError(null);
    const b = opsi.find((o) => o.key === key);
    if (b) {
      setSearchParams(
        { class: b.class_id, subject: b.subject_id, bulan: String(b.bulan) },
        { replace: true },
      );
    }
  };

  const nilaiLama = (santriId: string): number | null => {
    const g = gradeBatch.find((x) => x.santri_id === santriId);
    return g ? Number(g.nilai) : null;
  };

  const invalid = (santriId: string): boolean => {
    const raw = (nilaiBaru[santriId] ?? '').trim();
    if (raw === '') return true;
    const n = Number(raw);
    return !Number.isFinite(n) || n < 0 || n > 100;
  };

  const items = santriList
    .map((s) => {
      const lama = nilaiLama(s.id);
      const raw = (nilaiBaru[s.id] ?? '').trim();
      const baru = Number(raw);
      const berubah = lama !== null && raw !== '' && Number.isFinite(baru) && Math.abs(Math.round(baru * 100) / 100 - lama) > 0.004;
      return { santri: s, lama, raw, baru, berubah };
    })
    .filter((x) => x.lama !== null);

  const berubahCount = items.filter((x) => x.berubah).length;
  const adaInvalid = items.some((x) => invalid(x.santri.id));

  const kirim = async () => {
    setError(null);
    if (!tahunAktif || !batch) return;
    if (terkunci) {
      setError('Masih ada pengajuan perubahan yang menunggu untuk mapel dan bulan ini.');
      return;
    }
    if (adaInvalid) {
      setError('Semua nilai baru harus berupa angka 0 sampai 100. Isi nilai untuk setiap santri yang ditampilkan.');
      return;
    }
    if (items.length === 0) {
      setError('Belum ada nilai disetujui untuk mapel dan bulan ini.');
      return;
    }
    if (berubahCount === 0) {
      setError('Belum ada nilai yang diubah. Ubah minimal satu nilai baru sebelum mengirim.');
      return;
    }
    if (alasan.trim().length < 5) {
      setError('Alasan perubahan wajib diisi (minimal 5 karakter).');
      return;
    }
    setSaving(true);
    try {
      await api.guruSubmitGradeChange({
        academic_year_id: tahunAktif.id,
        class_id: batch.class_id,
        subject_id: batch.subject_id,
        bulan: batch.bulan,
        alasan: alasan.trim(),
        items: items
          .filter((x) => x.berubah)
          .map((x) => ({
            santri_id: x.santri.id,
            nilai_lama: x.lama as number,
            nilai_baru: Math.round(x.baru * 100) / 100,
          })),
      });
      await refresh();
      setAlasan('');
      notify('success', `Pengajuan perubahan ${berubahCount} nilai terkirim ke admin dan menunggu persetujuan.`);
    } catch (e) {
      setError(rapikanPesanError(e));
    } finally {
      setSaving(false);
    }
  };

  if (!tahunAktif) {
    return (
      <>
        <PageHead eyebrow="Ruang guru" title="Perubahan Nilai" />
        <div className="card card-pad">
          <EmptyState icon={<Info size={22} />} title="Belum ada tahun ajaran aktif" text="Perubahan nilai hanya dapat diajukan pada tahun ajaran yang masih aktif." />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead
        eyebrow={`Tahun ajaran ${tahunAktif.nama}`}
        title="Perubahan Nilai"
        subtitle="Ajukan revisi nilai."
        actions={
          opsi.length > 0 ? (
            <div className="field" style={{ minWidth: 280 }}>
              <label htmlFor="pilih-batch" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
                Pilih mapel dan bulan
              </label>
              <select id="pilih-batch" className="select" value={batch?.key ?? ''} onChange={(e) => pilihBatch(e.target.value)}>
                {opsi.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          ) : undefined
        }
      />

      {opsi.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            icon={<ShieldCheck size={22} />}
            title="Belum ada nilai yang bisa direvisi"
            text="Perubahan nilai hanya tersedia untuk mapel dan bulan yang nilainya sudah disetujui admin. Kirim nilai terlebih dahulu lewat menu Input Nilai."
          />
        </div>
      ) : (
        batch && (
          <>
            {pending && (
              <div className="alert alert-warn mb-3">
                <Clock3 size={18} />
                <div>
                  <strong>Perubahan nilai sedang menunggu persetujuan admin.</strong> Dikirim {formatTanggalWaktu(pending.submitted_at)}.
                  Form dikunci sampai admin menyetujui atau menolak pengajuan ini. Nilai lama masih dipakai di ranking.
                </div>
              </div>
            )}
            {!pending && riwayat[0]?.status === 'ditolak' && (
              <div className="alert alert-danger mb-3">
                <Info size={18} />
                <div>
                  <strong>Perubahan sebelumnya ditolak{riwayat[0].reviewed_at ? ` pada ${formatTanggalWaktu(riwayat[0].reviewed_at)}` : ''}.</strong>
                  {riwayat[0].alasan_penolakan && <div style={{ marginTop: 3 }}>Alasan admin: {riwayat[0].alasan_penolakan}</div>}
                  <div style={{ marginTop: 3 }}>Anda dapat memperbaiki pengajuan dan mengirimkannya kembali.</div>
                </div>
              </div>
            )}

            <div className="grid-main">
              <div className="card card-pad">
                <div className="card-head">
                  <div>
                    <h3>
                      {workspace.subjects.find((s) => s.id === batch.subject_id)?.nama} · Kelas{' '}
                      {workspace.classes.find((c) => c.id === batch.class_id)?.nama} · {formatBulan(batch.bulan)}
                    </h3>

                  </div>
                  <Badge tone="green">Nilai disetujui</Badge>
                </div>

                {items.length === 0 ? (
                  <EmptyState icon={<FilePenLine size={22} />} title="Tidak ada nilai disetujui untuk santri aktif" text="Nilai mungkin hanya dimiliki santri yang sudah tidak aktif." />
                ) : (
                  <>
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Santri</th>
                            <th className="num">Nilai lama</th>
                            <th style={{ width: 130 }} className="center">
                              Nilai baru
                            </th>
                            <th className="num">Selisih</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map(({ santri, lama, baru, berubah }) => {
                            const salah = invalid(santri.id);
                            const selisih = !salah && lama !== null ? Math.round(baru * 100) / 100 - lama : null;
                            return (
                              <tr key={santri.id} className={berubah ? 'row-highlight' : ''}>
                                <td>
                                  <div className="cell-person">
                                    <Avatar nama={santri.nama} />
                                    <div>
                                      <span className="strong">{santri.nama}</span>
                                      <span className="sub">NIS {santri.nis}</span>
                                    </div>
                                  </div>
                                </td>
                                <td className="num">{formatNilai(lama)}</td>
                                <td className="center">
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    max={100}
                                    step="0.01"
                                    className={`input nilai-input${salah ? ' salah' : ''}`}
                                    value={nilaiBaru[santri.id] ?? ''}
                                    disabled={terkunci}
                                    aria-label={`Nilai baru ${santri.nama}`}
                                    onChange={(e) => setNilaiBaru((prev) => ({ ...prev, [santri.id]: e.target.value }))}
                                  />
                                  {salah && <span className="error-text" style={{ fontSize: 10.5 }}>Harus 0–100</span>}
                                </td>
                                <td className="num">
                                  {selisih === null || selisih === 0 ? (
                                    <span className="muted">—</span>
                                  ) : (
                                    <strong style={{ color: selisih > 0 ? 'var(--forest-700)' : 'var(--red-600)' }}>
                                      {selisih > 0 ? '+' : ''}
                                      {formatNilai(selisih)}
                                    </strong>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="field mt-3">
                      <label htmlFor="alasan-perubahan">
                        Alasan perubahan <span className="req">*</span>
                      </label>
                      <textarea
                        id="alasan-perubahan"
                        className="textarea"
                        placeholder="Contoh: Koreksi penjumlahan nilai uraian nomor 5 setelah pencocokan lembar jawaban."
                        value={alasan}
                        onChange={(e) => setAlasan(e.target.value)}
                        disabled={terkunci}
                      />
                      <span className="hint">Alasan akan ditampilkan kepada admin saat memeriksa pengajuan.</span>
                    </div>

                    {error && <div className="form-error mt-3">{error}</div>}

                    <div className="flex-between mt-3">
                      <span className="hint">
                        {terkunci ? (
                          <span className="flex" style={{ gap: 5 }}>
                            <LockKeyhole size={13} /> Form dikunci selama pengajuan menunggu.
                          </span>
                        ) : (
                          `${berubahCount} dari ${items.length} nilai diubah. Hanya baris yang berubah yang dikirim.`
                        )}
                      </span>
                      <button type="button" className="btn btn-primary" onClick={() => void kirim()} disabled={saving || terkunci}>
                        {saving ? <span className="loader" /> : <Send size={15} />}
                        {saving ? 'Mengirim…' : 'Kirim Pengajuan Perubahan'}
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="stack">
                <div className="card card-pad">
                  <div className="card-head">
                    <div>
                      <h3>Riwayat pengajuan</h3>

                    </div>
                  </div>
                  {riwayat.length === 0 ? (
                    <EmptyState icon={<FilePenLine size={22} />} title="Belum ada pengajuan perubahan" text="Pengajuan yang Anda kirim untuk mapel dan bulan ini akan tercatat di sini." />
                  ) : (
                    <div className="stack">
                      {riwayat.map((r) => {
                        const its = workspace.grade_change_items.filter((i) => i.request_id === r.id);
                        return (
                          <div key={r.id} style={{ border: '1px solid var(--line)', borderRadius: 13, padding: 13, background: '#fff' }}>
                            <div className="flex-between">
                              <StatusBadge status={r.status} />
                              <span className="hint">{formatTanggalWaktu(r.submitted_at)}</span>
                            </div>
                            <p className="small mt-2" style={{ fontWeight: 600 }}>
                              {r.alasan}
                            </p>
                            <div className="table-wrap mt-2">
                              <table className="table">
                                <thead>
                                  <tr>
                                    <th>Santri</th>
                                    <th className="num">Lama</th>
                                    <th className="num">Baru</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {its.map((i) => (
                                    <tr key={i.id}>
                                      <td>{workspace.santri.find((s) => s.id === i.santri_id)?.nama ?? 'Santri'}</td>
                                      <td className="num">{formatNilai(i.nilai_lama)}</td>
                                      <td className="num">
                                        <strong>{formatNilai(i.nilai_baru)}</strong>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            {r.status === 'ditolak' && r.alasan_penolakan && (
                              <div className="note-box red mt-2">
                                <strong>Alasan penolakan:</strong> {r.alasan_penolakan}
                              </div>
                            )}
                            {r.status === 'disetujui' && r.reviewed_at && (
                              <p className="hint mt-2">Disetujui admin pada {formatTanggalWaktu(r.reviewed_at)}. Nilai baru sudah dipakai di ranking.</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="card card-pad">
                  <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
                    <span className="stat-ic gold" style={{ width: 35, height: 35, flexBasis: 35 }}>
                      <Info size={16} />
                    </span>
                    <div>
                      <strong style={{ fontSize: 13 }}>Cara kerja revisi</strong>
                      <p className="hint" style={{ marginTop: 4, fontSize: 12.5 }}>
                        Admin melihat nilai lama dan nilai baru berdampingan. Sebelum disetujui, ranking tetap memakai nilai lama.
                        Setelah disetujui, nilai baru langsung dipakai dan seluruh perubahan tercatat di riwayat.
                      </p>
                      <div className="flex mt-2" style={{ gap: 5 }}>
                        <Badge tone="gray">Diajukan</Badge>
                        <ArrowRight size={12} color="var(--muted-2)" />
                        <Badge tone="amber">Diperiksa</Badge>
                        <ArrowRight size={12} color="var(--muted-2)" />
                        <Badge tone="green">Berlaku</Badge>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )
      )}
    </>
  );
}

