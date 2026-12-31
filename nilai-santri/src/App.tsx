import type { ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Approvals from './pages/Approvals';
import GradeInput from './pages/GradeInput';
import GradeChanges from './pages/GradeChanges';
import RankingPage from './pages/RankingPage';
import StudentsPage from './pages/StudentsPage';
import WaliStudents from './pages/WaliStudents';
import WaliPromotion from './pages/WaliPromotion';
import AcademicYears from './pages/AcademicYears';
import MasterData from './pages/MasterData';
import TeachingMap from './pages/TeachingMap';
import UsersPage from './pages/UsersPage';
import AuditLogPage from './pages/AuditLogPage';
import type { Role } from './types';
import { BrandMark } from './components/ui';

function Boleh({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { profile } = useApp();
  if (!profile) return <Navigate to="/login" replace />;
  if (!roles.includes(profile.role)) return <Navigate to="/ringkasan" replace />;
  return <>{children}</>;
}

function Terlindungi() {
  const { profile } = useApp();
  if (!profile) return <Navigate to="/login" replace />;
  return <Layout />;
}

function MuatAwal() {
  return (
    <div className="loading-screen">
      <div style={{ display: 'grid', justifyItems: 'center', gap: 14 }}>
        <BrandMark size={50} />
        <div className="loader" />
        <span className="hint">Menyiapkan Nilai Santri…</span>
      </div>
    </div>
  );
}

function IsiAplikasi() {
  const { booting, profile } = useApp();
  if (booting) return <MuatAwal />;
  return (
    <Routes>
      <Route path="/login" element={profile ? <Navigate to="/ringkasan" replace /> : <Login />} />
      <Route element={<Terlindungi />}>
        <Route path="/" element={<Navigate to="/ringkasan" replace />} />
        <Route path="/ringkasan" element={<Dashboard />} />
        <Route
          path="/approval"
          element={
            <Boleh roles={['admin', 'pimpinan']}>
              <Approvals />
            </Boleh>
          }
        />
        <Route
          path="/input-nilai"
          element={
            <Boleh roles={['guru']}>
              <GradeInput />
            </Boleh>
          }
        />
        <Route
          path="/perubahan-nilai"
          element={
            <Boleh roles={['guru']}>
              <GradeChanges />
            </Boleh>
          }
        />
        <Route
          path="/ranking"
          element={
            <Boleh roles={['admin', 'pimpinan', 'wali_kelas']}>
              <RankingPage />
            </Boleh>
          }
        />
        <Route
          path="/santri"
          element={
            <Boleh roles={['admin', 'pimpinan']}>
              <StudentsPage />
            </Boleh>
          }
        />
        <Route
          path="/santri-saya"
          element={
            <Boleh roles={['wali_kelas']}>
              <WaliStudents />
            </Boleh>
          }
        />
        <Route
          path="/kenaikan-kelas"
          element={
            <Boleh roles={['wali_kelas']}>
              <WaliPromotion />
            </Boleh>
          }
        />
        <Route
          path="/tahun-ajaran"
          element={
            <Boleh roles={['admin']}>
              <AcademicYears />
            </Boleh>
          }
        />
        <Route
          path="/master"
          element={
            <Boleh roles={['admin']}>
              <MasterData />
            </Boleh>
          }
        />
        <Route
          path="/pemetaan"
          element={
            <Boleh roles={['admin']}>
              <TeachingMap />
            </Boleh>
          }
        />
        <Route
          path="/akun"
          element={
            <Boleh roles={['admin']}>
              <UsersPage />
            </Boleh>
          }
        />
        <Route
          path="/riwayat"
          element={
            <Boleh roles={['admin', 'pimpinan']}>
              <AuditLogPage />
            </Boleh>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to={profile ? '/ringkasan' : '/login'} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <IsiAplikasi />
      </HashRouter>
    </AppProvider>
  );
}
