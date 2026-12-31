import type { Profile, Workspace } from '../types';

export interface LocalAccount {
  id: string;
  username: string;
  email: string;
  password: string;
}

export interface LocalStore extends Workspace {
  akun: LocalAccount[];
}

const PROFILES: Profile[] = [
  {
    id: 'u-admin',
    nama: 'Ustadz Hasan Basri',
    username: 'admin',
    email: 'admin@nilaisantri.local',
    role: 'admin',
    aktif: true,
    created_at: '2026-07-01T08:00:00+07:00',
  },
];

export const DEMO_ACCOUNTS = [
  { role: 'Admin', username: 'admin', password: 'admin123', nama: 'Ustadz Hasan Basri' },
];

export function buatStoreDemo(): LocalStore {
  const store: LocalStore = {
    profiles: [...PROFILES],
    academic_years: [],
    classes: [],
    subjects: [],
    teaching_assignments: [],
    santri: [],
    santri_enrollments: [],
    santri_status_history: [],
    grade_submissions: [],
    grade_entries: [],
    grades: [],
    grade_change_requests: [],
    grade_change_items: [],
    santri_requests: [],
    audit_logs: [],
    akun: [
      { id: 'u-admin', username: 'admin', email: 'admin@nilaisantri.local', password: 'admin123' },
    ],
  };
  return store;
}
