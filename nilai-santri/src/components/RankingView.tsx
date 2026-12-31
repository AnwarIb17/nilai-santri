import { Award, Info, Medal, Users } from 'lucide-react';
import type { Workspace } from '../types';
import { hitungRanking } from '../lib/ranking';
import { BULAN, formatBulan, formatRataRata, predikat } from '../lib/format';
import { Avatar, Badge, EmptyState } from './ui';

export default function RankingView({
  workspace,
  academicYearId,
  classId,
  mode,
  bulan,
}: {
  workspace: Workspace;
  academicYearId: string;
  classId: string;
  mode: 'tahunan' | 'bulanan';
  bulan?: number | null;
}) {
  const hasil = hitungRanking(workspace, {
    academicYearId,
    classId,
    bulan: mode === 'bulanan' ? bulan ?? null : null,
  });
  const namaMapel = (id: string) => workspace.subjects.find((s) => s.id === id)?.nama ?? 'Mapel';
  const kelas = workspace.classes.find((c) => c.id === classId);

  if (hasil.rows.length === 0) {
    return (
      <EmptyState
        icon={<Award size={22} />}
        title={mode === 'bulanan' ? `Belum ada nilai disetujui untuk ${bulan ? formatBulan(bulan) : 'bulan ini'}` : 'Belum ada nilai disetujui'}
        text={
          <>
            Ranking hanya memakai nilai yang sudah disetujui admin. Nilai yang masih menunggu atau ditolak belum dihitung.
            {hasil.belum_ada_nilai.length > 0 && ` Ada ${hasil.belum_ada_nilai.length} santri aktif yang belum memiliki nilai.`}
          </>
        }
      />
    );
  }

  const podium = hasil.rows.slice(0, 3);

  return (
    <div>
      <div className="podium">
        {podium.map((row) => (
          <div key={row.santri.id} className={`podium-card${row.peringkat === 1 ? ' first' : ''}`}>
            <div className="podium-rank">{row.peringkat}</div>
            <div className="podium-info">
              <div className="podium-name">{row.santri.nama}</div>
              <div className="podium-meta">
                NIS {row.santri.nis} · {row.jumlah_nilai} nilai
              </div>
              <div className="podium-nis">{kelas ? `Kelas ${kelas.nama}` : ''}</div>
            </div>
            <div className="podium-score">{formatRataRata(row.rata_rata)}</div>
          </div>
        ))}
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 74 }}>Peringkat</th>
              <th>Santri</th>
              <th className="num">Rata-rata</th>
              <th>Kategori</th>
              <th className="num">Nilai</th>
              <th className="num">Tertinggi</th>
              <th className="num">Terendah</th>
            </tr>
          </thead>
          <tbody>
            {hasil.rows.map((row) => (
              <tr key={row.santri.id} className={row.peringkat <= 3 ? 'row-highlight' : ''}>
                <td>
                  <span className={`rank-medal${row.peringkat <= 3 ? ` top${row.peringkat}` : ''}`}>{row.peringkat}</span>
                </td>
                <td>
                  <div className="cell-person">
                    <Avatar nama={row.santri.nama} gold={row.peringkat === 1} />
                    <div>
                      <span className="strong">{row.santri.nama}</span>
                      <span className="sub">
                        NIS {row.santri.nis}
                        {row.kembar && (
                          <span style={{ marginLeft: 7 }}>
                            <Badge tone="amber">Nilai kembar</Badge>
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="num">
                  <strong style={{ fontSize: 15, color: 'var(--forest-900)' }}>{formatRataRata(row.rata_rata)}</strong>
                </td>
                <td>
                  <Badge tone={row.rata_rata >= 80 ? 'green' : row.rata_rata >= 70 ? 'blue' : row.rata_rata >= 60 ? 'amber' : 'red'}>
                    {predikat(row.rata_rata)}
                  </Badge>
                </td>
                <td className="num">{row.jumlah_nilai}</td>
                <td className="num">{formatRataRata(row.nilai_tertinggi)}</td>
                <td className="num">{formatRataRata(row.nilai_terendah)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap mt-3" style={{ gap: 8 }}>
        <span className="chip">
          <Info size={13} /> {mode === 'tahunan' ? 'Rata-rata seluruh nilai disetujui pada tahun ajaran ini' : `Rata-rata nilai disetujui bulan ${bulan ? formatBulan(bulan) : ''}`}
        </span>
        <span className="chip">
          <Medal size={13} /> {hasil.mapel_terlibat.length} mapel · {hasil.bulan_terlibat.map((b) => BULAN[b - 1]).join(', ')}
        </span>
        <span className="chip">
          <Users size={13} /> {hasil.rows.length} santri aktif diranking
        </span>
      </div>
      <p className="hint mt-2">
        Mapel yang dihitung: {hasil.mapel_terlibat.map(namaMapel).join(', ')}. Santri dengan rata-rata sama mendapat peringkat
        yang sama; peringkat berikutnya melompat sesuai jumlah santri di atasnya. Santri yang lulus, keluar, pindah, atau dihapus
        tidak diranking.
      </p>
      {hasil.belum_ada_nilai.length > 0 && (
        <div className="alert alert-warn mt-3">
          <Info size={17} />
          <div>
            <strong>{hasil.belum_ada_nilai.length} santri aktif belum memiliki nilai disetujui</strong> dan belum masuk ranking:{' '}
            {hasil.belum_ada_nilai.map((s) => s.nama).join(', ')}.
          </div>
        </div>
      )}
    </div>
  );
}
