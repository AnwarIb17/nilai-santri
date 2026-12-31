import { useMemo, useState } from 'react';
import { BarChart3, CalendarRange, Info, Layers3, Lock, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BULAN, formatBulan, formatRataRata, formatTanggal } from '../lib/format';
import { hitungRanking, hitungRekapKelas, santriAktifDiKelas } from '../lib/ranking';
import { Badge, EmptyState, PageHead, StatCard } from '../components/ui';
import { BarChart } from '../components/Charts';
import RankingView from '../components/RankingView';

type JenisTampilan = 'tahunan' | 'bulanan' | 'rekap';

export default function RankingPage() {
  const { workspace, profile } = useApp();
  const isWali = profile?.role === 'wali_kelas';

  const tahunOptions = useMemo(() => {
    const urut = (a: { created_at: string }, b: { created_at: string }) => b.created_at.localeCompare(a.created_at);
    if (isWali && profile) {
      return workspace.academic_years
        .filter((y) => workspace.classes.some((c) => c.academic_year_id === y.id && c.wali_kelas_id === profile.id))
        .sort(urut);
    }
    return [...workspace.academic_years].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'aktif' ? -1 : 1;
      return urut(a, b);
    });
  }, [workspace.academic_years, workspace.classes, isWali, profile]);

  const [tahunId, setTahunId] = useState(() => tahunOptions[0]?.id ?? '');
  const tahunEfektif = tahunOptions.find((y) => y.id === tahunId) ?? tahunOptions[0];

  const kelasOptions = useMemo(() => {
    if (!tahunEfektif) return [];
    return workspace.classes
      .filter((c) => c.academic_year_id === tahunEfektif.id && (!isWali || c.wali_kelas_id === profile?.id))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }));
  }, [workspace.classes, tahunEfektif, isWali, profile]);

  const [kelasId, setKelasId] = useState(() => kelasOptions[0]?.id ?? '');
  const kelasEfektif = kelasOptions.find((k) => k.id === kelasId) ?? kelasOptions[0];

  const [jenis, setJenis] = useState<JenisTampilan>('tahunan');
  const [bulan, setBulan] = useState(() => new Date().getMonth() + 1);

  const pilihTahun = (id: string) => {
    setTahunId(id);
    const kelasPertama = workspace.classes
      .filter((c) => c.academic_year_id === id && (!isWali || c.wali_kelas_id === profile?.id))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }))[0];
    setKelasId(kelasPertama?.id ?? '');
  };

  const santriAktif = tahunEfektif && kelasEfektif ? santriAktifDiKelas(workspace, tahunEfektif.id, kelasEfektif.id) : [];
  const rankingTahunan = useMemo(
    () =>
      tahunEfektif && kelasEfektif
        ? hitungRanking(workspace, { academicYearId: tahunEfektif.id, classId: kelasEfektif.id })
        : { rows: [], belum_ada_nilai: [], mapel_terlibat: [], bulan_terlibat: [] },
    [workspace, tahunEfektif, kelasEfektif],
  );
  const rekap = useMemo(
    () => (tahunEfektif && kelasEfektif ? hitungRekapKelas(workspace, tahunEfektif.id, kelasEfektif.id) : { bulan_terlibat: [], rows: [], rata_rata_kelas: null, jumlah_nilai: 0 }),
    [workspace, tahunEfektif, kelasEfektif],
  );

  const bulanTersedia = useMemo(
    () =>
      tahunEfektif && kelasEfektif
        ? [...new Set(workspace.grades.filter((g) => g.academic_year_id === tahunEfektif.id && g.class_id === kelasEfektif.id).map((g) => g.bulan))].sort((a, b) => a - b)
        : [],
    [workspace.grades, tahunEfektif, kelasEfektif],
  );
  const bulanEfektif = bulanTersedia.includes(bulan) ? bulan : bulanTersedia[bulanTersedia.length - 1] ?? bulan;

  if (!profile) return null;

  if (tahunOptions.length === 0) {
    return (
      <>
        <PageHead eyebrow="Pantauan" title={isWali ? 'Ranking Kelas' : 'Ranking & Rekap'} />
        <div className="card card-pad">
          <EmptyState
            icon={<Trophy size={22} />}
            title={isWali ? 'Anda belum menjadi wali kelas' : 'Belum ada tahun ajaran'}
            text={
              isWali
                ? 'Admin belum memetakan Anda sebagai wali kelas di tahun ajaran mana pun. Ranking kelas akan tampil setelah Anda dipetakan.'
                : 'Ranking dan rekap akan tersedia setelah admin membuat tahun ajaran dan nilai disetujui.'
            }
          />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead
        eyebrow={tahunEfektif ? `Tahun ajaran ${tahunEfektif.nama}${tahunEfektif.status === 'ditutup' ? ' · Final' : ''}` : 'Pantauan'}
        title={isWali ? 'Ranking Kelas' : 'Ranking & Rekap'}
        subtitle={isWali ? `Ranking kelas ${kelasEfektif?.nama ?? '—'}` : 'Ranking dan rekap nilai.'}
        actions={
          tahunEfektif?.status === 'ditutup' ? (
            <Badge tone="blue">
              <Lock size={12} /> Tahun ajaran ditutup
            </Badge>
          ) : undefined
        }
      />

      <div className="card card-pad mb-3">
        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <div className="field">
            <label htmlFor="ranking-tahun">Tahun ajaran</label>
            <select id="ranking-tahun" className="select" value={tahunEfektif?.id ?? ''} onChange={(e) => pilihTahun(e.target.value)}>
              {tahunOptions.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.nama} {y.status === 'aktif' ? '(aktif)' : '(ditutup)'}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ranking-kelas">Kelas</label>
            <select id="ranking-kelas" className="select" value={kelasEfektif?.id ?? ''} onChange={(e) => setKelasId(e.target.value)} disabled={isWali}>
              {kelasOptions.map((k) => (
                <option key={k.id} value={k.id}>
                  Kelas {k.nama}
                </option>
              ))}
            </select>
            {isWali && <span className="hint">Hanya kelas yang Anda wali yang dapat dilihat.</span>}
          </div>
          {jenis === 'bulanan' && (
            <div className="field">
              <label htmlFor="ranking-bulan">Bulan</label>
              <select id="ranking-bulan" className="select" value={bulanEfektif} onChange={(e) => setBulan(Number(e.target.value))}>
                {BULAN.map((nama, i) => (
                  <option key={nama} value={i + 1}>
                    {nama} {bulanTersedia.includes(i + 1) ? '· ada nilai' : '· belum ada nilai'}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="divider" style={{ margin: '15px 0 13px' }} />
        <div className="segmented">
          <button type="button" className={jenis === 'tahunan' ? 'active' : ''} onClick={() => setJenis('tahunan')}>
            <Trophy size={13} style={{ verticalAlign: -2, marginRight: 4 }} /> Ranking Tahunan
          </button>
          <button type="button" className={jenis === 'bulanan' ? 'active' : ''} onClick={() => setJenis('bulanan')}>
            <CalendarRange size={13} style={{ verticalAlign: -2, marginRight: 4 }} /> Ranking Bulanan
          </button>
          {!isWali && (
            <button type="button" className={jenis === 'rekap' ? 'active' : ''} onClick={() => setJenis('rekap')}>
              <BarChart3 size={13} style={{ verticalAlign: -2, marginRight: 4 }} /> Rekap per Mapel
            </button>
          )}
        </div>
      </div>

      {!kelasEfektif ? (
        <div className="card card-pad">
          <EmptyState
            icon={<Layers3 size={22} />}
            title="Belum ada kelas pada tahun ajaran ini"
            text={isWali ? 'Anda belum dipetakan ke kelas di tahun ajaran ini. Pilih tahun ajaran lain atau hubungi admin.' : 'Buat kelas terlebih dahulu di menu Kelas & Mapel.'}
          />
        </div>
      ) : (
        <>
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))' }}>
            <StatCard label="Santri Aktif" value={santriAktif.length} foot={`Kelas ${kelasEfektif.nama}`} icon={<Trophy size={17} />} />
            <StatCard
              label="Rata-rata Kelas"
              value={rekap.rata_rata_kelas === null ? '—' : formatRataRata(rekap.rata_rata_kelas)}
              foot={`${rekap.jumlah_nilai} nilai disetujui`}
              icon={<BarChart3 size={17} />}
              tone="gold"
            />
            <StatCard
              label="Sudah Diranking"
              value={rankingTahunan.rows.length}
              foot={`${rankingTahunan.belum_ada_nilai.length} santri belum ada nilai`}
              icon={<Trophy size={17} />}
              tone="blue"
            />
            <StatCard
              label="Mapel & Bulan Tercatat"
              value={`${rekap.rows.length} / ${rekap.bulan_terlibat.length}`}
              foot={rekap.bulan_terlibat.length ? rekap.bulan_terlibat.map((b) => formatBulan(b)).join(', ') : 'Belum ada nilai'}
              icon={<CalendarRange size={17} />}
              tone="violet"
            />
          </div>

          {tahunEfektif?.status === 'ditutup' && (
            <div className="alert alert-info mb-3">
              <Lock size={17} />
              <div>
                Tahun ajaran <strong>{tahunEfektif.nama}</strong> sudah ditutup dan difinalisasi
                {tahunEfektif.closed_at ? ` pada ${formatTanggal(tahunEfektif.closed_at)}` : ''}. Nilai dan ranking bersifat final.
              </div>
            </div>
          )}

          <div className="card card-pad mb-3">
            <div className="card-head">
              <div>
                <h3>Tren nilai per bulan · kelas {kelasEfektif.nama}</h3>
                <p>Rata-rata nilai yang sudah disetujui setiap bulan.</p>
              </div>
            </div>
            <BarChart
              data={Array.from({ length: 12 }, (_, i) => {
                const b = i + 1;
                const nilai = workspace.grades.filter(
                  (g) => g.academic_year_id === tahunEfektif?.id && g.class_id === kelasEfektif.id && g.bulan === b,
                );
                const rata = nilai.length ? nilai.reduce((a, g) => a + Number(g.nilai), 0) / nilai.length : 0;
                return { label: BULAN[i], value: rata };
              })}
            />
          </div>

          <div className="card card-pad">
            {jenis === 'tahunan' && (
              <>
                <div className="card-head">
                  <div>
                    <h3>Ranking tahunan kelas {kelasEfektif.nama}</h3>
                  </div>
                </div>
                {tahunEfektif && <RankingView workspace={workspace} academicYearId={tahunEfektif.id} classId={kelasEfektif.id} mode="tahunan" />}
              </>
            )}
            {jenis === 'bulanan' && (
              <>
                <div className="card-head">
                  <div>
                    <h3>Ranking bulan {formatBulan(bulanEfektif)} · kelas {kelasEfektif.nama}</h3>
                  </div>
                </div>
                {tahunEfektif && (
                  <RankingView workspace={workspace} academicYearId={tahunEfektif.id} classId={kelasEfektif.id} mode="bulanan" bulan={bulanEfektif} />
                )}
              </>
            )}
            {jenis === 'rekap' && (
              <>
                <div className="card-head">
                  <div>
                    <h3>Rekap nilai per mapel · kelas {kelasEfektif.nama}</h3>
                  </div>
                  <Badge tone="green">T.A. {tahunEfektif?.nama}</Badge>
                </div>
                {rekap.rows.length === 0 ? (
                  <EmptyState
                    icon={<BarChart3 size={22} />}
                    title="Belum ada nilai disetujui"
                    text="Rekap per mapel akan tampil setelah admin menyetujui pengajuan nilai dari guru."
                  />
                ) : (
                  <>
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Mata Pelajaran</th>
                            {rekap.bulan_terlibat.map((b) => (
                              <th key={b} className="num">
                                {formatBulan(b)}
                              </th>
                            ))}
                            <th className="num">Rata-rata Mapel</th>
                            <th className="num">Jumlah Nilai</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rekap.rows.map((row) => (
                            <tr key={row.subject_id}>
                              <td className="strong">{workspace.subjects.find((s) => s.id === row.subject_id)?.nama ?? 'Mapel'}</td>
                              {rekap.bulan_terlibat.map((b) => (
                                <td key={b} className="num">
                                  {row.per_bulan[b] ? (
                                    <>
                                      <strong>{formatRataRata(row.per_bulan[b].rata_rata)}</strong>
                                      <span className="sub">{row.per_bulan[b].jumlah} santri</span>
                                    </>
                                  ) : (
                                    <span className="muted">—</span>
                                  )}
                                </td>
                              ))}
                              <td className="num">
                                <strong style={{ color: 'var(--forest-900)', fontSize: 14 }}>{formatRataRata(row.rata_rata)}</strong>
                              </td>
                              <td className="num">{row.jumlah_nilai}</td>
                            </tr>
                          ))}
                          <tr className="row-highlight">
                            <td className="strong">Rata-rata kelas</td>
                            {rekap.bulan_terlibat.map((b) => <td key={b} className="muted">—</td>)}
                            <td className="num">
                              <strong style={{ color: 'var(--forest-900)', fontSize: 14 }}>
                                {rekap.rata_rata_kelas === null ? '—' : formatRataRata(rekap.rata_rata_kelas)}
                              </strong>
                            </td>
                            <td className="num">{rekap.jumlah_nilai}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <p className="hint mt-3">
                      <Info size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                      Angka pada kolom bulan adalah rata-rata nilai mapel tersebut di bulan itu. Santri yang lulus, keluar, pindah,
                      atau dihapus tidak dihitung dalam rekap aktif. Rata-rata kelas adalah rata-rata seluruh nilai yang disetujui.
                    </p>
                  </>
                )}
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
