import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardPenLine,
  Clock3,
  FilePenLine,
  GraduationCap,
  Info,
  Layers3,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  UsersRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hitungRanking, hitungRekapKelas, santriAktifDiKelas } from '../lib/ranking';
import { BULAN_SINGKAT, formatBulan, formatRataRata, formatTanggalWaktu, ROLE_LABEL } from '../lib/format';
import { Badge, EmptyState, PageHead, StatCard, StatusBadge } from '../components/ui';
import { BarChart, DonutChart } from '../components/Charts';

function salam(): string {
  const jam = new Date().getHours();
  if (jam < 11) return 'Selamat pagi';
  if (jam < 15) return 'Selamat siang';
  if (jam < 18) return 'Selamat sore';
  return 'Selamat malam';
}

function RataKelasList({ yearId }: { yearId: string }) {
  const { workspace } = useApp();
  const kelasTahun = workspace.classes.filter((c) => c.academic_year_id === yearId);
  const data = kelasTahun
    .map((k) => {
      const rekap = hitungRekapKelas(workspace, yearId, k.id);
      return { kelas: k, rata: rekap.rata_rata_kelas, jumlah: rekap.jumlah_nilai, santri: santriAktifDiKelas(workspace, yearId, k.id).length };
    })
    .sort((a, b) => (b.rata ?? -1) - (a.rata ?? -1));

  if (data.length === 0) {
    return <EmptyState icon={<Layers3 size={22} />} title="Belum ada kelas" text="Buat kelas di menu Kelas & Mapel untuk tahun ajaran ini." />;
  }
  return (
    <div className="stack-sm">
      {data.map(({ kelas, rata, jumlah, santri }) => (
        <div key={kelas.id}>
          <div className="flex-between" style={{ marginBottom: 5 }}>
            <div className="flex" style={{ gap: 7 }}>
              <strong style={{ fontSize: 13.5 }}>Kelas {kelas.nama}</strong>
              <span className="hint">{santri} santri aktif</span>
            </div>
            <div className="flex" style={{ gap: 8 }}>
              <span className="hint">{jumlah} nilai</span>
              <strong style={{ fontSize: 14, color: 'var(--forest-900)' }}>{rata === null ? '—' : formatRataRata(rata)}</strong>
            </div>
          </div>
          <div className="rekap-bar">
            <span style={{ width: `${rata === null ? 0 : Math.max(3, Math.min(100, rata))}%` }} />
          </div>
        </div>
      ))}
      <p className="hint">Rata-rata dihitung dari seluruh nilai yang sudah disetujui untuk santri aktif di kelas tersebut.</p>
    </div>
  );
}

function AktivitasTerbaru({ batas = 6 }: { batas?: number }) {
  const { workspace } = useApp();
  const logs = [...workspace.audit_logs].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, batas);
  if (logs.length === 0) {
    return <EmptyState icon={<Sparkles size={22} />} title="Belum ada aktivitas" text="Setiap perubahan nilai dan data santri akan tercatat di sini." />;
  }
  return (
    <div className="timeline">
      {logs.map((log) => (
        <div key={log.id} className="timeline-item">
          <span className={`timeline-dot ${log.hasil === 'ditolak' ? 'red' : log.hasil === 'menunggu' ? 'amber' : 'blue'}`} />
          <div className="timeline-content">
            <div className="timeline-title">{log.ringkasan}</div>
            <div className="timeline-meta">
              {log.actor_nama} · {formatTanggalWaktu(log.created_at)}
            </div>
          </div>
          <StatusBadge status={log.hasil} />
        </div>
      ))}
    </div>
  );
}

function AdminDashboard({ tahunAktifId }: { tahunAktifId: string }) {
  const { workspace, profile } = useApp();
  const navigate = useNavigate();
  const tahun = workspace.academic_years.find((y) => y.id === tahunAktifId)!;
  const kelasIds = new Set(workspace.classes.filter((c) => c.academic_year_id === tahunAktifId).map((c) => c.id));
  const aktifIds = new Set(
    workspace.santri_enrollments.filter((e) => e.academic_year_id === tahunAktifId).map((e) => e.santri_id),
  );
  const santriAktif = workspace.santri.filter((s) => aktifIds.has(s.id) && s.status === 'aktif' && !s.deleted_at).length;
  const guruAktif = workspace.profiles.filter((p) => p.role === 'guru' && p.aktif).length;
  const pendingNilai = workspace.grade_submissions.filter((s) => s.status === 'menunggu');
  const pendingChange = workspace.grade_change_requests.filter((r) => r.status === 'menunggu');
  const pendingSantri = workspace.santri_requests.filter((r) => r.status === 'menunggu');
  const totalPending = pendingNilai.length + pendingChange.length + pendingSantri.length;
  const nilaiDisetujui = workspace.grades.filter((g) => g.academic_year_id === tahunAktifId).length;

  const pendingItems = [
    ...pendingNilai.map((s) => ({
      key: `n-${s.id}`,
      jenis: 'Nilai',
      judul: `${workspace.subjects.find((x) => x.id === s.subject_id)?.nama ?? 'Mapel'} · ${workspace.classes.find((x) => x.id === s.class_id)?.nama ?? 'Kelas'}`,
      detail: `Bulan ${formatBulan(s.bulan)} · ${workspace.profiles.find((p) => p.id === s.guru_id)?.nama ?? 'Guru'}`,
      waktu: s.submitted_at ?? s.updated_at,
    })),
    ...pendingChange.map((r) => ({
      key: `c-${r.id}`,
      jenis: 'Perubahan nilai',
      judul: `${workspace.subjects.find((x) => x.id === r.subject_id)?.nama ?? 'Mapel'} · ${workspace.classes.find((x) => x.id === r.class_id)?.nama ?? 'Kelas'}`,
      detail: `Bulan ${formatBulan(r.bulan)} · ${workspace.grade_change_items.filter((i) => i.request_id === r.id).length} santri`,
      waktu: r.submitted_at,
    })),
    ...pendingSantri.map((r) => ({
      key: `s-${r.id}`,
      jenis: r.request_type === 'tambah' ? 'Tambah santri' : r.request_type === 'edit' ? 'Edit santri' : 'Hapus santri',
      judul: r.payload.nama ?? r.data_lama?.nama?.toString() ?? 'Santri',
      detail: `Kelas ${workspace.classes.find((x) => x.id === r.class_id)?.nama ?? '—'} · ${workspace.profiles.find((p) => p.id === r.diajukan_oleh)?.nama ?? 'Wali kelas'}`,
      waktu: r.submitted_at,
    })),
  ].sort((a, b) => b.waktu.localeCompare(a.waktu));

  return (
    <>
      <PageHead
        eyebrow={`Tahun ajaran ${tahun.nama}`}
        title={`${salam()}, ${profile?.nama.split(' ').slice(0, 2).join(' ')}`}
        actions={
          <>
            <Link to="/ranking" className="btn btn-secondary">
              <Trophy size={16} /> Lihat Ranking
            </Link>
            <Link to="/approval" className="btn btn-primary">
              <ShieldCheck size={16} /> Pusat Persetujuan
              {totalPending > 0 && <span className="nav-count">{totalPending}</span>}
            </Link>
          </>
        }
      />

      <div className="stat-grid">
        <StatCard label="Santri Aktif" value={santriAktif} foot="Terdaftar di tahun ajaran aktif" icon={<UsersRound size={17} />} />
        <StatCard label="Guru Aktif" value={guruAktif} foot="Akun guru yang dapat mengajar" icon={<GraduationCap size={17} />} tone="gold" />
        <StatCard
          label="Kelas & Nilai Disetujui"
          value={kelasIds.size}
          foot={`${nilaiDisetujui} nilai sudah masuk rekap`}
          icon={<BookOpenCheck size={17} />}
          tone="blue"
        />
        <StatCard
          label="Menunggu Persetujuan"
          value={totalPending}
          foot={`${pendingNilai.length} nilai · ${pendingChange.length} perubahan · ${pendingSantri.length} santri`}
          icon={<Clock3 size={17} />}
          tone={totalPending > 0 ? 'red' : 'violet'}
        />
      </div>

      <div className="grid-2 mb-3">
        <div className="card card-pad">
          <div className="card-head">
            <div>
              <h3>Tren nilai per bulan</h3>
              <p>Rata-rata nilai yang sudah disetujui pada tahun ajaran ini.</p>
            </div>
          </div>
          <BarChart
            data={Array.from({ length: 12 }, (_, i) => {
              const b = i + 1;
              const nilai = workspace.grades.filter((g) => g.academic_year_id === tahunAktifId && g.bulan === b);
              const rata = nilai.length ? nilai.reduce((a, g) => a + Number(g.nilai), 0) / nilai.length : 0;
              return { label: BULAN_SINGKAT[i], value: rata };
            })}
          />
        </div>
        <div className="card card-pad">
          <div className="card-head">
            <div>
              <h3>Komposisi status santri</h3>
              <p>Seluruh santri terdaftar (aktif maupun nonaktif).</p>
            </div>
          </div>
          <DonutChart
            segments={[
              { label: 'Aktif', value: workspace.santri.filter((s) => s.status === 'aktif' && !s.deleted_at).length, color: '#12a37a' },
              { label: 'Lulus', value: workspace.santri.filter((s) => s.status === 'lulus' && !s.deleted_at).length, color: '#3a7bd5' },
              { label: 'Keluar', value: workspace.santri.filter((s) => s.status === 'keluar' && !s.deleted_at).length, color: '#e05a5a' },
              { label: 'Pindah', value: workspace.santri.filter((s) => s.status === 'pindah' && !s.deleted_at).length, color: '#b87a1f' },
            ]}
            centerLabel="santri"
            centerValue={workspace.santri.filter((s) => !s.deleted_at).length}
          />
        </div>
      </div>

      <div className="grid-main">
        <div className="stack">
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Menunggu persetujuan Anda</h3>
              </div>
              <button type="button" className="link-btn" onClick={() => navigate('/approval')}>
                Buka semua <ArrowRight size={14} />
              </button>
            </div>
            {pendingItems.length === 0 ? (
              <EmptyState icon={<CheckCircle2 size={22} />} title="Semua pengajuan sudah diproses" text="Tidak ada nilai atau permintaan santri yang menunggu persetujuan saat ini." />
            ) : (
              <div className="stack-sm">
                {pendingItems.slice(0, 5).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className="mini-item"
                    style={{ textAlign: 'left', width: '100%' }}
                    onClick={() => navigate('/approval')}
                  >
                    <span className="stat-ic gold" style={{ width: 34, height: 34, flexBasis: 34 }}>
                      {item.jenis === 'Nilai' ? <ClipboardPenLine size={15} /> : item.jenis === 'Perubahan nilai' ? <FilePenLine size={15} /> : <UsersRound size={15} />}
                    </span>
                    <span className="who">
                      <strong>
                        {item.jenis} · {item.judul}
                      </strong>
                      <span>{item.detail}</span>
                    </span>
                    <Badge tone="amber">Menunggu</Badge>
                  </button>
                ))}
                {pendingItems.length > 5 && <p className="hint">+{pendingItems.length - 5} pengajuan lainnya menunggu di Pusat Persetujuan.</p>}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Aktivitas terbaru</h3>
              </div>
              <Link to="/riwayat" className="link-btn">
                Riwayat lengkap <ArrowRight size={14} />
              </Link>
            </div>
            <AktivitasTerbaru />
          </div>
        </div>

        <div className="stack">
          <div className="card card-pad hero-card">
            <div className="eyebrow">Langkah berikutnya</div>
            <h3>Siapkan tahun ajaran dengan tertib</h3>
            <div className="hero-actions">
              <Link to="/pemetaan" className="btn btn-gold btn-sm">
                Pemetaan Guru
              </Link>
              <Link to="/tahun-ajaran" className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.12)', color: '#f5ecd8', borderColor: 'rgba(255,255,255,0.2)' }}>
                Kelola Tahun Ajaran
              </Link>
            </div>
          </div>
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Rata-rata per kelas</h3>
              </div>
            </div>
            <RataKelasList yearId={tahunAktifId} />
          </div>
        </div>
      </div>
    </>
  );
}

function GuruDashboard({ tahunAktifId }: { tahunAktifId: string }) {
  const { workspace, profile } = useApp();
  const navigate = useNavigate();
  const kelasTahun = workspace.classes.filter((c) => c.academic_year_id === tahunAktifId);
  const kelasIds = new Set(kelasTahun.map((c) => c.id));
  const penugasan = workspace.teaching_assignments.filter((t) => t.guru_id === profile?.id && kelasIds.has(t.class_id));
  const pending = workspace.grade_submissions.filter((s) => s.guru_id === profile?.id && s.academic_year_id === tahunAktifId && s.status === 'menunggu');
  const ditolak = workspace.grade_submissions.filter((s) => s.guru_id === profile?.id && s.academic_year_id === tahunAktifId && s.status === 'ditolak');
  const disetujui = workspace.grade_submissions.filter((s) => s.guru_id === profile?.id && s.academic_year_id === tahunAktifId && s.status === 'disetujui');
  const pendingChange = workspace.grade_change_requests.filter((r) => r.guru_id === profile?.id && r.academic_year_id === tahunAktifId && r.status === 'menunggu');

  return (
    <>
      <PageHead
        eyebrow="Ruang kerja guru"
        title={`${salam()}, ${profile?.nama.split(' ').slice(0, 2).join(' ')}`}
        actions={
          <Link to="/input-nilai" className="btn btn-primary">
            <ClipboardPenLine size={16} /> Mulai Input Nilai
          </Link>
        }
      />

      <div className="stat-grid">
        <StatCard label="Kelas–Mapel Diajar" value={penugasan.length} foot="Sesuai pemetaan admin" icon={<BookOpenCheck size={17} />} />
        <StatCard label="Menunggu Persetujuan" value={pending.length} foot={`${pendingChange.length} perubahan nilai menunggu`} icon={<Clock3 size={17} />} tone="gold" />
        <StatCard label="Perlu Diperbaiki" value={ditolak.length} foot="Pengajuan ditolak admin" icon={<FilePenLine size={17} />} tone={ditolak.length ? 'red' : 'blue'} />
        <StatCard label="Sudah Disetujui" value={disetujui.length} foot="Batch nilai masuk rekap" icon={<CheckCircle2 size={17} />} tone="violet" />
      </div>

      {penugasan.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            icon={<BookOpenCheck size={22} />}
            title="Belum ada penugasan mengajar"
            text="Admin belum memetakan Anda ke kelas dan mata pelajaran di tahun ajaran aktif. Hubungi admin agar Anda dapat mulai menginput nilai."
          />
        </div>
      ) : (
        <>
          {ditolak.length > 0 && (
            <div className="alert alert-danger mb-3">
              <Info size={17} />
              <div>
                <strong>{ditolak.length} pengajuan nilai ditolak</strong> dan perlu diperbaiki. Buka Input Nilai, pilih kelas, mapel,
                dan bulan yang ditolak, lalu perbaiki dan kirim ulang.
              </div>
            </div>
          )}
          <div className="page-head" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="section-title">Kelas yang Anda ajar</h2>
              <p className="section-sub">Status setiap bulan tampil di kartu. Bulan kosong belum diisi.</p>
            </div>
            <div className="flex flex-wrap" style={{ gap: 6 }}>
              <Badge tone="green">Disetujui</Badge>
              <Badge tone="amber">Menunggu</Badge>
              <Badge tone="red">Ditolak</Badge>
              <Badge tone="blue">Draf</Badge>
            </div>
          </div>
          <div className="grid-2">
            {penugasan.map((ta) => {
              const kelas = kelasTahun.find((c) => c.id === ta.class_id);
              const mapel = workspace.subjects.find((s) => s.id === ta.subject_id);
              const jumlahSantri = santriAktifDiKelas(workspace, tahunAktifId, ta.class_id).length;
              return (
                <div key={ta.id} className="card card-pad">
                  <div className="class-card-top">
                    <div>
                      <div className="class-name">Kelas {kelas?.nama ?? '—'}</div>
                      <div className="class-meta">
                        {mapel?.nama ?? 'Mapel'} ({mapel?.kode}) · {jumlahSantri} santri aktif
                      </div>
                    </div>
                    <span className="stat-ic">
                      <BookOpenCheck size={17} />
                    </span>
                  </div>
                  <div className="month-grid mt-3">
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((b) => {
                      const sub = workspace.grade_submissions.find(
                        (s) => s.class_id === ta.class_id && s.subject_id === ta.subject_id && s.bulan === b,
                      );
                      const cls = sub ? sub.status : '';
                      const title = sub
                        ? `${formatBulan(b)}: ${sub.status === 'disetujui' ? 'disetujui' : sub.status === 'menunggu' ? 'menunggu' : sub.status === 'ditolak' ? 'ditolak' : 'draf'}`
                        : `${formatBulan(b)}: belum diisi`;
                      return (
                        <button
                          key={b}
                          type="button"
                          className={`month-dot ${cls}`}
                          title={title}
                          aria-label={title}
                          onClick={() => navigate(`/input-nilai?class=${ta.class_id}&subject=${ta.subject_id}&bulan=${b}`)}
                        >
                          {BULAN_SINGKAT[b - 1]}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex-between mt-3">
                    <span className="hint">Klik bulan untuk membuka form nilai.</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => navigate(`/input-nilai?class=${ta.class_id}&subject=${ta.subject_id}`)}
                    >
                      Buka Input Nilai <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="card card-pad mt-4">
            <div className="card-head">
              <div>
                <h3>Alur pengajuan nilai</h3>
              </div>
            </div>
            <div className="grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
              {[
                { n: '1', t: 'Isi & kirim', d: 'Isi nilai semua santri aktif untuk satu mapel dan satu bulan, lalu kirim ke admin.' },
                { n: '2', t: 'Admin memeriksa', d: 'Admin menyetujui atau menolak dengan alasan. Nilai yang ditolak dapat diperbaiki dan dikirim ulang.' },
                { n: '3', t: 'Revisi lewat pengajuan', d: 'Nilai yang sudah disetujui hanya bisa diubah melalui Perubahan Nilai dan persetujuan admin.' },
              ].map((x) => (
                <div key={x.n} className="mini-item" style={{ alignItems: 'flex-start' }}>
                  <span className="rank-medal top1">{x.n}</span>
                  <span className="who">
                    <strong style={{ whiteSpace: 'normal' }}>{x.t}</strong>
                    <span style={{ whiteSpace: 'normal', lineHeight: 1.5 }}>{x.d}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}

function WaliDashboard({ tahunAktifId }: { tahunAktifId: string }) {
  const { workspace, profile } = useApp();
  const kelasWali = workspace.classes.find((c) => c.academic_year_id === tahunAktifId && c.wali_kelas_id === profile?.id);
  const requests = workspace.santri_requests
    .filter((r) => r.diajukan_oleh === profile?.id)
    .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));

  if (!kelasWali) {
    return (
      <>
        <PageHead eyebrow="Ruang wali kelas" title={`${salam()}, ${profile?.nama.split(' ').slice(0, 2).join(' ')}`} />
        <div className="card card-pad">
          <EmptyState
            icon={<UserCheck size={22} />}
            title="Anda belum dipetakan ke kelas"
            text="Admin belum menunjuk Anda sebagai wali kelas di tahun ajaran aktif. Setelah dipetakan, ranking kelas dan pengajuan santri akan tersedia di sini."
          />
        </div>
      </>
    );
  }

  const santriAktif = santriAktifDiKelas(workspace, tahunAktifId, kelasWali.id);
  const ranking = hitungRanking(workspace, { academicYearId: tahunAktifId, classId: kelasWali.id });
  const rekap = hitungRekapKelas(workspace, tahunAktifId, kelasWali.id);
  const menunggu = requests.filter((r) => r.status === 'menunggu').length;

  return (
    <>
      <PageHead
        eyebrow={`Wali kelas ${kelasWali.nama} · T.A. ${workspace.academic_years.find((y) => y.id === tahunAktifId)?.nama}`}
        title={`${salam()}, ${profile?.nama.split(' ').slice(0, 2).join(' ')}`}
        actions={
          <>
            <Link to="/ranking" className="btn btn-secondary">
              <Trophy size={16} /> Ranking Kelas
            </Link>
            <Link to="/santri-saya" className="btn btn-primary">
              <UsersRound size={16} /> Santri & Pengajuan
            </Link>
          </>
        }
      />

      <div className="stat-grid">
        <StatCard label="Santri Aktif" value={santriAktif.length} foot={`Kelas ${kelasWali.nama}`} icon={<UsersRound size={17} />} />
        <StatCard
          label="Rata-rata Kelas"
          value={rekap.rata_rata_kelas === null ? '—' : formatRataRata(rekap.rata_rata_kelas)}
          foot={`${rekap.jumlah_nilai} nilai disetujui`}
          icon={<Award size={17} />}
          tone="gold"
        />
        <StatCard
          label="Peringkat 1 Sementara"
          value={ranking.rows[0] ? formatRataRata(ranking.rows[0].rata_rata) : '—'}
          foot={ranking.rows[0]?.santri.nama ?? 'Belum ada nilai disetujui'}
          icon={<Trophy size={17} />}
          tone="blue"
        />
        <StatCard
          label="Pengajuan Menunggu"
          value={menunggu}
          foot="Permintaan santri ke admin"
          icon={<Clock3 size={17} />}
          tone={menunggu ? 'red' : 'violet'}
        />
      </div>

      <div className="grid-main">
        <div className="card card-pad">
          <div className="card-head">
            <div>
              <h3>Tiga peringkat teratas kelas {kelasWali.nama}</h3>

            </div>
            <Link to="/ranking" className="link-btn">
              Lihat ranking lengkap <ArrowRight size={14} />
            </Link>
          </div>
          {ranking.rows.length === 0 ? (
            <EmptyState
              icon={<Trophy size={22} />}
              title="Belum ada nilai yang disetujui"
              text="Ranking akan muncul setelah guru mengirim nilai dan admin menyetujuinya."
            />
          ) : (
            <div className="stack-sm">
              {ranking.rows.slice(0, 3).map((row) => (
                <div key={row.santri.id} className="mini-item">
                  <span className={`rank-medal${row.peringkat <= 3 ? ` top${row.peringkat}` : ''}`}>{row.peringkat}</span>
                  <span className="who">
                    <strong>{row.santri.nama}</strong>
                    <span>
                      NIS {row.santri.nis} · {row.jumlah_nilai} nilai{row.kembar ? ' · nilai kembar' : ''}
                    </span>
                  </span>
                  <strong style={{ fontFamily: 'var(--serif)', fontSize: 20, color: 'var(--forest-900)' }}>{formatRataRata(row.rata_rata)}</strong>
                </div>
              ))}
              {ranking.belum_ada_nilai.length > 0 && (
                <p className="hint">{ranking.belum_ada_nilai.length} santri aktif belum memiliki nilai yang disetujui.</p>
              )}
            </div>
          )}
        </div>

        <div className="stack">
          <div className="card card-pad hero-card">
            <div className="eyebrow">Perubahan data santri</div>
            <h3>Semua perubahan lewat persetujuan</h3>
            <p>
              Tambah, edit, atau hapus data santri di kelas Anda dengan mengajukan permintaan. Admin akan memeriksa dan memberi
              keputusan.
            </p>
            <div className="hero-actions">
              <Link to="/santri-saya?aksi=tambah" className="btn btn-gold btn-sm">
                Ajukan Tambah Santri
              </Link>
              <Link to="/santri-saya" className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.12)', color: '#f5ecd8', borderColor: 'rgba(255,255,255,0.2)' }}>
                Lihat Data Kelas
              </Link>
            </div>
          </div>
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Pengajuan terakhir</h3>
              </div>
            </div>
            {requests.length === 0 ? (
              <EmptyState icon={<FilePenLine size={22} />} title="Belum ada pengajuan" text="Permintaan Anda akan tampil di sini beserta keputusan admin." />
            ) : (
              <div className="timeline">
                {requests.slice(0, 4).map((r) => (
                  <div key={r.id} className="timeline-item">
                    <span className={`timeline-dot ${r.status === 'ditolak' ? 'red' : r.status === 'menunggu' ? 'amber' : ''}`} />
                    <div className="timeline-content">
                      <div className="timeline-title">
                        {r.request_type === 'tambah' ? 'Tambah' : r.request_type === 'edit' ? 'Edit' : 'Hapus'} ·{' '}
                        {r.payload.nama ?? r.data_lama?.nama?.toString() ?? 'Santri'}
                      </div>
                      <div className="timeline-meta">{formatTanggalWaktu(r.submitted_at)}</div>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function PimpinanDashboard({ tahunAktifId }: { tahunAktifId: string }) {
  const { workspace, profile } = useApp();
  const tahun = workspace.academic_years.find((y) => y.id === tahunAktifId)!;
  const kelasTahun = workspace.classes.filter((c) => c.academic_year_id === tahunAktifId);
  const kelasIds = new Set(kelasTahun.map((c) => c.id));
  const aktifIds = new Set(workspace.santri_enrollments.filter((e) => e.academic_year_id === tahunAktifId).map((e) => e.santri_id));
  const santriAktif = workspace.santri.filter((s) => aktifIds.has(s.id) && s.status === 'aktif' && !s.deleted_at).length;
  const nilaiDisetujui = workspace.grades.filter((g) => g.academic_year_id === tahunAktifId).length;
  const pending =
    workspace.grade_submissions.filter((s) => s.status === 'menunggu').length +
    workspace.grade_change_requests.filter((r) => r.status === 'menunggu').length +
    workspace.santri_requests.filter((r) => r.status === 'menunggu').length;
  const terbaik = kelasTahun
    .flatMap((k) => {
      const r = hitungRanking(workspace, { academicYearId: tahunAktifId, classId: k.id });
      return r.rows.map((row) => ({ ...row, kelas: k.nama }));
    })
    .sort((a, b) => b.rata_rata - a.rata_rata || a.santri.nama.localeCompare(b.santri.nama, 'id'))
    .slice(0, 5);

  return (
    <>
      <PageHead
        eyebrow={`Pantauan pimpinan · T.A. ${tahun.nama}`}
        title={`${salam()}, ${profile?.nama}`}
        actions={
          <Link to="/ranking" className="btn btn-primary">
            <Trophy size={16} /> Buka Ranking & Rekap
          </Link>
        }
      />

      <div className="stat-grid">
        <StatCard label="Santri Aktif" value={santriAktif} foot={`${kelasIds.size} kelas aktif`} icon={<UsersRound size={17} />} />
        <StatCard label="Nilai Disetujui" value={nilaiDisetujui} foot="Masuk rekap dan ranking" icon={<CheckCircle2 size={17} />} tone="gold" />
        <StatCard label="Pengajuan Menunggu" value={pending} foot="Nilai, perubahan, permintaan santri" icon={<Clock3 size={17} />} tone={pending ? 'red' : 'blue'} />
        <StatCard label="Guru & Wali Kelas" value={workspace.profiles.filter((p) => ['guru', 'wali_kelas'].includes(p.role) && p.aktif).length} foot="Akun aktif" icon={<GraduationCap size={17} />} tone="violet" />
      </div>

      <div className="grid-main">
        <div className="stack">
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Lima capaian terbaik tahun ini</h3>
              </div>
              <Badge tone="green">
                <ShieldCheck size={12} /> Baca saja
              </Badge>
            </div>
            {terbaik.length === 0 ? (
              <EmptyState icon={<Trophy size={22} />} title="Belum ada nilai disetujui" text="Rekap dan ranking akan tampil setelah nilai pertama disetujui admin." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Santri</th>
                      <th>Kelas</th>
                      <th className="num">Rata-rata</th>
                      <th className="num">Nilai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {terbaik.map((row, idx) => (
                      <tr key={row.santri.id}>
                        <td>
                          <span className={`rank-medal${idx === 0 ? ' top1' : idx === 1 ? ' top2' : idx === 2 ? ' top3' : ''}`}>{idx + 1}</span>
                        </td>
                        <td>
                          <span className="strong">{row.santri.nama}</span>
                          <span className="sub">NIS {row.santri.nis}</span>
                        </td>
                        <td>{row.kelas}</td>
                        <td className="num">
                          <strong style={{ color: 'var(--forest-900)' }}>{formatRataRata(row.rata_rata)}</strong>
                        </td>
                        <td className="num">{row.jumlah_nilai}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Aktivitas terbaru</h3>

              </div>
              <Link to="/riwayat" className="link-btn">
                Riwayat lengkap <ArrowRight size={14} />
              </Link>
            </div>
            <AktivitasTerbaru />
          </div>
        </div>
        <div className="stack">
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Rata-rata per kelas</h3>
                <p>Tahun ajaran {tahun.nama}.</p>
              </div>
            </div>
            <RataKelasList yearId={tahunAktifId} />
          </div>
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <h3>Status persetujuan</h3>

              </div>
            </div>
            <div className="stack-sm">
              {[
                { label: 'Nilai bulanan', jumlah: workspace.grade_submissions.filter((s) => s.status === 'menunggu').length },
                { label: 'Perubahan nilai', jumlah: workspace.grade_change_requests.filter((r) => r.status === 'menunggu').length },
                { label: 'Permintaan santri', jumlah: workspace.santri_requests.filter((r) => r.status === 'menunggu').length },
              ].map((x) => (
                <div key={x.label} className="flex-between">
                  <span className="small" style={{ fontWeight: 600 }}>{x.label}</span>
                  <Badge tone={x.jumlah ? 'amber' : 'green'}>{x.jumlah ? `${x.jumlah} menunggu` : 'Bersih'}</Badge>
                </div>
              ))}
            </div>
            <Link to="/approval" className="btn btn-secondary btn-sm btn-block mt-3">
              Lihat status persetujuan <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

export default function Dashboard() {
  const { workspace, profile, resetDemo, notify } = useApp();
  const tahunAktif = workspace.academic_years.find((y) => y.status === 'aktif');

  if (!profile) return null;

  if (!tahunAktif) {
    return (
      <>
        <PageHead
          eyebrow={ROLE_LABEL[profile.role]}
          title={`${salam()}, ${profile.nama.split(' ').slice(0, 2).join(' ')}`}
          subtitle="Belum ada tahun ajaran aktif. Tahun ajaran yang sudah ditutup tetap dapat dilihat di menu Ranking & Rekap."
        />
        <div className="card card-pad">
          <EmptyState
            icon={<Layers3 size={22} />}
            title="Tahun ajaran sedang ditutup"
            text={
              profile.role === 'admin'
                ? 'Buat tahun ajaran baru di menu Tahun Ajaran, salin kelas, lalu naikkan santri aktif ke kelas barunya.'
                : 'Admin sedang menyiapkan tahun ajaran baru. Silakan kembali lagi setelah tahun ajaran aktif dibuat.'
            }
            action={
              profile.role === 'admin' ? (
                <Link to="/tahun-ajaran" className="btn btn-primary">
                  Buka Tahun Ajaran <ArrowRight size={15} />
                </Link>
              ) : undefined
            }
          />
        </div>
      </>
    );
  }

  return (
    <>
      {profile.role === 'admin' && <AdminDashboard tahunAktifId={tahunAktif.id} />}
      {profile.role === 'guru' && <GuruDashboard tahunAktifId={tahunAktif.id} />}
      {profile.role === 'wali_kelas' && <WaliDashboard tahunAktifId={tahunAktif.id} />}
      {profile.role === 'pimpinan' && <PimpinanDashboard tahunAktifId={tahunAktif.id} />}
      {profile.role === 'admin' && (
        <div className="flex-between mt-4" style={{ opacity: 0.9 }}>
          <span className="hint">Data lokal tersimpan di browser ini. Gunakan tombol ini hanya saat ingin mengulang uji coba dari awal.</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (window.confirm('Kembalikan semua data contoh lokal ke kondisi awal? Perubahan Anda akan hilang.')) {
                void resetDemo().catch((e) => notify('error', e instanceof Error ? e.message : 'Gagal mereset data.'));
              }
            }}
          >
            Kembalikan data contoh
          </button>
        </div>
      )}
    </>
  );
}
