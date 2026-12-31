// Edge Function: admin-users
// Mengelola akun login (Supabase Auth) dengan service role di sisi server.
// Service role key TIDAK pernah dikirim ke browser.
//
// Deploy:  supabase functions deploy admin-users
// Fungsi ini wajib memakai JWT pengguna; pemanggil harus admin yang aktif.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ROLE_DIIZINKAN = ['guru', 'wali_kelas', 'pimpinan'];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function rapikanUsername(username: unknown): string {
  return String(username ?? '').trim().toLowerCase();
}

function usernameValid(username: string): boolean {
  return /^[a-z0-9_.-]{3,30}$/.test(username);
}

function emailDariUsername(username: string): string {
  return `${username}@nilaisantri.local`;
}

async function catatAudit(
  admin: SupabaseClient,
  aktor: { id: string; nama: string; role: string },
  data: {
    aksi: string;
    ringkasan: string;
    entitas_id: string;
    data_lama?: unknown;
    data_baru?: unknown;
  },
) {
  await admin.from('audit_logs').insert({
    actor_id: aktor.id,
    actor_nama: aktor.nama,
    actor_role: aktor.role,
    aksi: data.aksi,
    entitas: 'akun',
    entitas_id: data.entitas_id,
    ringkasan: data.ringkasan,
    data_lama: data.data_lama ?? null,
    data_baru: data.data_baru ?? null,
    hasil: 'selesai',
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Metode tidak diizinkan.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json({ error: 'Konfigurasi fungsi belum lengkap di server.' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) return json({ error: 'Sesi tidak ditemukan.' }, 401);

  // Klien pertama memakai JWT pemanggil untuk memastikan identitas admin.
  const pemanggil = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await pemanggil.auth.getUser();
  if (userError || !userData.user) return json({ error: 'Sesi tidak valid. Silakan masuk kembali.' }, 401);

  const { data: profil, error: profilError } = await pemanggil
    .from('profiles')
    .select('id, nama, role, aktif')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profilError) return json({ error: `Gagal memeriksa profil: ${profilError.message}` }, 500);
  if (!profil || profil.role !== 'admin' || !profil.aktif) {
    return json({ error: 'Akses ditolak: hanya admin aktif yang dapat mengelola akun.' }, 403);
  }

  // Klien kedua memakai service role; hanya hidup di server.
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'Format permintaan tidak valid.' }, 400);
  }
  const action = String(body.action ?? '');

  try {
    if (action === 'create') {
      const nama = String(body.nama ?? '').trim();
      const username = rapikanUsername(body.username);
      const password = String(body.password ?? '');
      const role = String(body.role ?? '');
      if (!nama) return json({ error: 'Nama wajib diisi.' }, 400);
      if (!usernameValid(username)) return json({ error: 'Username harus 3-30 karakter (huruf, angka, titik, garis bawah, atau garis).' }, 400);
      if (password.length < 6) return json({ error: 'Kata sandi minimal 6 karakter.' }, 400);
      if (!ROLE_DIIZINKAN.includes(role)) return json({ error: 'Role akun tidak valid.' }, 400);
      const email = emailDariUsername(username);

      const { data: dibuat, error: buatError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { nama, username },
      });
      if (buatError || !dibuat.user) {
        const pesan = (buatError?.message ?? '').toLowerCase();
        if (pesan.includes('already') || pesan.includes('registered') || pesan.includes('exists')) {
          return json({ error: 'Username sudah terdaftar.' }, 409);
        }
        return json({ error: buatError?.message ?? 'Akun gagal dibuat.' }, 400);
      }

      const { error: insertError } = await admin.from('profiles').insert({
        id: dibuat.user.id,
        nama,
        username,
        email,
        role,
        aktif: true,
      });
      if (insertError) {
        await admin.auth.admin.deleteUser(dibuat.user.id);
        return json({ error: `Profil gagal dibuat: ${insertError.message}` }, 500);
      }

      await catatAudit(admin, profil, {
        aksi: 'akun.dibuat',
        entitas_id: dibuat.user.id,
        ringkasan: `Membuat akun ${role.replace('_', ' ')} untuk ${nama} (${username})`,
        data_baru: { nama, username, role, aktif: true },
      });
      return json({ ok: true, id: dibuat.user.id });
    }

    if (action === 'update') {
      const userId = String(body.user_id ?? '');
      const namaBaru = body.nama !== undefined ? String(body.nama).trim() : undefined;
      const usernameBaru = body.username !== undefined ? rapikanUsername(body.username) : undefined;
      if (!userId) return json({ error: 'Akun tidak ditemukan.' }, 400);

      const { data: target, error: targetError } = await admin
        .from('profiles')
        .select('id, nama, username, email, role')
        .eq('id', userId)
        .maybeSingle();
      if (targetError) return json({ error: targetError.message }, 500);
      if (!target) return json({ error: 'Akun tidak ditemukan.' }, 404);
      if (target.role === 'admin') return json({ error: 'Akun admin tidak diubah dari halaman ini.' }, 400);

      const updateProfil: Record<string, unknown> = {};
      if (namaBaru !== undefined) {
        if (!namaBaru) return json({ error: 'Nama wajib diisi.' }, 400);
        updateProfil.nama = namaBaru;
      }
      if (usernameBaru !== undefined) {
        if (!usernameValid(usernameBaru)) return json({ error: 'Username harus 3-30 karakter (huruf, angka, titik, garis bawah, atau garis).' }, 400);
        // cek duplikat
        const { data: dup } = await admin.from('profiles').select('id').eq('username', usernameBaru).maybeSingle();
        if (dup && dup.id !== userId) return json({ error: 'Username sudah terdaftar.' }, 409);
        updateProfil.username = usernameBaru;
        updateProfil.email = emailDariUsername(usernameBaru);
      }

      if (Object.keys(updateProfil).length > 0) {
        const { error: updErr } = await admin.from('profiles').update(updateProfil).eq('id', userId);
        if (updErr) return json({ error: updErr.message }, 500);
      }
      if (usernameBaru !== undefined) {
        const { error: authErr } = await admin.auth.admin.updateUserById(userId, { email: emailDariUsername(usernameBaru) });
        if (authErr) return json({ error: authErr.message }, 400);
      }

      await catatAudit(admin, profil, {
        aksi: 'akun.diubah',
        entitas_id: userId,
        ringkasan: `Mengubah data akun ${namaBaru ?? target.nama} (${usernameBaru ?? target.username})`,
        data_baru: updateProfil,
      });
      return json({ ok: true });
    }

    if (action === 'reset_password') {
      const userId = String(body.user_id ?? '');
      const password = String(body.password ?? '');
      if (!userId) return json({ error: 'Akun tidak ditemukan.' }, 400);
      if (password.length < 6) return json({ error: 'Kata sandi minimal 6 karakter.' }, 400);

      const { data: target, error: targetError } = await admin
        .from('profiles')
        .select('id, nama, username, email')
        .eq('id', userId)
        .maybeSingle();
      if (targetError) return json({ error: targetError.message }, 500);
      if (!target) return json({ error: 'Akun tidak ditemukan.' }, 404);

      const { error: resetError } = await admin.auth.admin.updateUserById(userId, { password });
      if (resetError) return json({ error: resetError.message }, 400);

      await catatAudit(admin, profil, {
        aksi: 'akun.reset_sandi',
        entitas_id: userId,
        ringkasan: `Mereset kata sandi akun ${target.nama} (${target.username})`,
      });
      return json({ ok: true });
    }

    if (action === 'set_active') {
      const userId = String(body.user_id ?? '');
      const active = Boolean(body.active);
      if (!userId) return json({ error: 'Akun tidak ditemukan.' }, 400);
      if (userId === profil.id) return json({ error: 'Anda tidak dapat menonaktifkan akun sendiri.' }, 400);

      const { data: target, error: targetError } = await admin
        .from('profiles')
        .select('id, nama, username, email, role, aktif')
        .eq('id', userId)
        .maybeSingle();
      if (targetError) return json({ error: targetError.message }, 500);
      if (!target) return json({ error: 'Akun tidak ditemukan.' }, 404);
      if (target.role === 'admin') return json({ error: 'Akun admin tidak dapat diubah dari halaman ini.' }, 400);
      if (target.aktif === active) return json({ ok: true });

      // Blokir login di Supabase Auth sekaligus tandai profil nonaktif.
      const { error: banError } = await admin.auth.admin.updateUserById(userId, {
        ban_duration: active ? 'none' : '876000h',
      });
      if (banError) return json({ error: banError.message }, 400);
      const { error: updateError } = await admin.from('profiles').update({ aktif: active }).eq('id', userId);
      if (updateError) return json({ error: updateError.message }, 500);

      await catatAudit(admin, profil, {
        aksi: active ? 'akun.diaktifkan' : 'akun.dinonaktifkan',
        entitas_id: userId,
        ringkasan: `${active ? 'Mengaktifkan kembali' : 'Menonaktifkan'} akun ${target.nama} (${target.username})`,
        data_lama: { aktif: !active },
        data_baru: { aktif: active },
      });
      return json({ ok: true });
    }

    return json({ error: 'Aksi tidak dikenal.' }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Terjadi kesalahan di server.' }, 500);
  }
});
