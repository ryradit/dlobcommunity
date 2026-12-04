import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const FALLBACK_SETTINGS_KEY_DLBC = 'dlbc_pengeluaran_entries';

interface PengeluaranRow {
  id: string;
  category: 'court_rent' | 'shuttlecock' | 'others';
  nama: string;
  jumlah: number;
  tanggal: string;
  catatan: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  branch_id: string;
}

function getSupabaseAdmin() {
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function isMissingBranchColumnError(err: any): boolean {
  if (!err) return false;
  const msg = String(err.message || err.details || err.hint || '').toLowerCase();
  const code = String(err.code || '');
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes('branch_id') && (msg.includes('column') || msg.includes('schema cache') || msg.includes('does not exist')))
  );
}

async function verifyAdminAndBranch(req: NextRequest, requestedBranchId: string) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader) return { error: 'Unauthorized', status: 401 as const };

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return { error: 'Unauthorized', status: 401 as const };

  const supabaseAdmin = getSupabaseAdmin();
  const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !user) return { error: 'Unauthorized', status: 401 as const };

  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('id, role, branch_id, email')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile || (profile.role !== 'admin' && profile.role !== 'branch_admin')) {
    return { error: 'Forbidden', status: 403 as const };
  }

  const targetBranch = requestedBranchId === 'dlob-pusat' ? 'dlob-pusat' : 'dlob-cikupa';
  const email = (profile.email || user.email || '').toLowerCase().trim();
  const isGlobalAdmin = profile.role === 'admin' || email.includes('ryradit') || email === 'dlob.official.tng@gmail.com';

  if (!isGlobalAdmin && profile.branch_id && profile.branch_id !== targetBranch) {
    return { error: 'Akses ditolak untuk cabang ini', status: 403 as const };
  }

  return { user, profile, targetBranch, supabaseAdmin };
}

async function readFallbackDlbcEntries(supabaseAdmin: ReturnType<typeof getSupabaseAdmin>): Promise<PengeluaranRow[]> {
  const { data } = await supabaseAdmin
    .from('app_settings')
    .select('value')
    .eq('key', FALLBACK_SETTINGS_KEY_DLBC)
    .maybeSingle();

  if (!data?.value) return [];
  try {
    const parsed = JSON.parse(data.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeFallbackDlbcEntries(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  entries: PengeluaranRow[]
) {
  const { error } = await supabaseAdmin
    .from('app_settings')
    .upsert(
      {
        key: FALLBACK_SETTINGS_KEY_DLBC,
        value: JSON.stringify(entries),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
  if (error) throw error;
}

async function migrateFallbackEntriesIfNeeded(supabaseAdmin: ReturnType<typeof getSupabaseAdmin>) {
  const fallbackEntries = await readFallbackDlbcEntries(supabaseAdmin);
  if (fallbackEntries.length === 0) return;

  const { error } = await supabaseAdmin
    .from('pengeluaran')
    .upsert(fallbackEntries, { onConflict: 'id' });

  if (!error) {
    await writeFallbackDlbcEntries(supabaseAdmin, []);
  }
}

function getMonthRange(year: number, month: number) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  const monthStart = `${year}-${pad(month)}-01`;
  const monthEnd = `${year}-${pad(month)}-${pad(lastDay)}`;
  return { monthStart, monthEnd };
}

// GET /api/admin/keuangan?branch_id=dlob-cikupa&year=2026&month=12
export async function GET(req: NextRequest) {
  try {
    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Database service not configured' }, { status: 500 });
    }

    const searchParams = req.nextUrl.searchParams;
    const requestedBranch = searchParams.get('branch_id') || 'dlob-cikupa';
    const auth = await verifyAdminAndBranch(req, requestedBranch);
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { targetBranch, supabaseAdmin } = auth;
    const now = new Date();
    const year = parseInt(searchParams.get('year') || String(now.getFullYear()), 10) || now.getFullYear();
    const month = parseInt(searchParams.get('month') || String(now.getMonth() + 1), 10) || (now.getMonth() + 1);
    const { monthStart, monthEnd } = getMonthRange(year, month);

    // 1. Fetch Pengeluaran list (with automatic fallback if branch_id column isn't migrated yet)
    let pengeluaranList: PengeluaranRow[] = [];
    let storageMode: 'table' | 'fallback' = 'table';

    let expQuery = supabaseAdmin
      .from('pengeluaran')
      .select('*')
      .gte('tanggal', monthStart)
      .lte('tanggal', monthEnd)
      .order('tanggal', { ascending: false })
      .order('created_at', { ascending: false });

    if (targetBranch === 'dlob-cikupa') {
      expQuery = expQuery.eq('branch_id', 'dlob-cikupa');
    } else {
      expQuery = expQuery.or('branch_id.eq.dlob-pusat,branch_id.is.null');
    }

    const { data: expRows, error: expError } = await expQuery;

    if (expError && isMissingBranchColumnError(expError)) {
      storageMode = 'fallback';
      if (targetBranch === 'dlob-cikupa') {
        const allFallback = await readFallbackDlbcEntries(supabaseAdmin);
        pengeluaranList = allFallback
          .filter((item) => item.tanggal >= monthStart && item.tanggal <= monthEnd)
          .sort((a, b) => {
            if (b.tanggal !== a.tanggal) return b.tanggal.localeCompare(a.tanggal);
            return (b.created_at || '').localeCompare(a.created_at || '');
          });
      } else {
        const { data: pusatRows, error: pusatErr } = await supabaseAdmin
          .from('pengeluaran')
          .select('*')
          .gte('tanggal', monthStart)
          .lte('tanggal', monthEnd)
          .order('tanggal', { ascending: false });
        if (pusatErr) throw pusatErr;
        pengeluaranList = (pusatRows || []) as PengeluaranRow[];
      }
    } else if (expError) {
      throw expError;
    } else {
      // Table has branch_id column! Auto-migrate any DLBC fallback entries if present
      if (targetBranch === 'dlob-cikupa') {
        await migrateFallbackEntriesIfNeeded(supabaseAdmin);
        const { data: refreshedRows } = await supabaseAdmin
          .from('pengeluaran')
          .select('*')
          .eq('branch_id', 'dlob-cikupa')
          .gte('tanggal', monthStart)
          .lte('tanggal', monthEnd)
          .order('tanggal', { ascending: false })
          .order('created_at', { ascending: false });
        pengeluaranList = (refreshedRows || expRows || []) as PengeluaranRow[];
      } else {
        pengeluaranList = (expRows || []) as PengeluaranRow[];
      }
    }

    // 2. Calculate Pendapatan (Revenue) for this branch in the selected month (WIB / UTC+7)
    const monthStartIso = `${monthStart}T00:00:00+07:00`;
    const monthEndIso = `${monthEnd}T23:59:59+07:00`;

    let matchesQuery = supabaseAdmin
      .from('matches')
      .select('id')
      .gte('match_date', monthStartIso)
      .lte('match_date', monthEndIso);

    if (targetBranch === 'dlob-cikupa') {
      matchesQuery = matchesQuery.eq('branch_id', 'dlob-cikupa');
    } else {
      matchesQuery = matchesQuery.or('branch_id.eq.dlob-pusat,branch_id.is.null');
    }

    const { data: monthMatches } = await matchesQuery;
    const matchIds = (monthMatches || []).map((m) => m.id);

    let totalPendapatanMatches = 0;
    if (matchIds.length > 0) {
      const { data: paidMm } = await supabaseAdmin
        .from('match_members')
        .select('total_amount, amount_due, attendance_fee, payment_status')
        .in('match_id', matchIds)
        .eq('payment_status', 'paid');

      totalPendapatanMatches = (paidMm || []).reduce((sum, r: any) => {
        const val = r.total_amount ?? ((Number(r.amount_due) || 0) + (Number(r.attendance_fee) || 0));
        return sum + (Number(val) || 0);
      }, 0);
    }

    let totalPendapatanMemberships = 0;
    if (targetBranch === 'dlob-pusat') {
      const { data: paidMemberships } = await supabaseAdmin
        .from('memberships')
        .select('amount')
        .eq('month', month)
        .eq('year', year)
        .eq('payment_status', 'paid');

      totalPendapatanMemberships = (paidMemberships || []).reduce(
        (sum, m: any) => sum + (Number(m.amount) || 0),
        0
      );
    }

    const totalPendapatan = totalPendapatanMatches + totalPendapatanMemberships;

    // 3. Aggregate Pengeluaran breakdown
    let sewa = 0;
    let shuttlecock = 0;
    let lainnya = 0;

    pengeluaranList.forEach((p) => {
      const val = Number(p.jumlah) || 0;
      if (p.category === 'court_rent') sewa += val;
      else if (p.category === 'shuttlecock') shuttlecock += val;
      else lainnya += val;
    });

    const totalPengeluaran = sewa + shuttlecock + lainnya;

    return NextResponse.json({
      summary: {
        total_pendapatan: totalPendapatan,
        total_pengeluaran: totalPengeluaran,
        keuntungan: totalPendapatan - totalPengeluaran,
        pengeluaran_sewa: sewa,
        pengeluaran_shuttlecock: shuttlecock,
        pengeluaran_lainnya: lainnya,
      },
      pengeluaranList,
      storageMode,
    });
  } catch (err: any) {
    console.error('[API Admin Keuangan GET] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Gagal memuat data keuangan' },
      { status: 500 }
    );
  }
}

// POST /api/admin/keuangan — create new pengeluaran
export async function POST(req: NextRequest) {
  try {
    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Database service not configured' }, { status: 500 });
    }

    const body = await req.json();
    const auth = await verifyAdminAndBranch(req, body.branch_id || 'dlob-cikupa');
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { user, targetBranch, supabaseAdmin } = auth;
    const category = body.category as 'court_rent' | 'shuttlecock' | 'others';
    const nama = String(body.nama || '').trim();
    const jumlah = Number(body.jumlah);
    const tanggal = String(body.tanggal || '').trim();
    const catatan = body.catatan ? String(body.catatan).trim() : null;

    if (!['court_rent', 'shuttlecock', 'others'].includes(category)) {
      return NextResponse.json({ error: 'Kategori pengeluaran tidak valid' }, { status: 400 });
    }
    if (!nama || !tanggal || !Number.isFinite(jumlah) || jumlah <= 0) {
      return NextResponse.json({ error: 'Nama, tanggal, dan jumlah (> 0) wajib diisi' }, { status: 400 });
    }

    const insertPayload = {
      category,
      nama,
      jumlah,
      tanggal,
      catatan,
      created_by: user.id,
      branch_id: targetBranch,
    };

    const { data, error } = await supabaseAdmin
      .from('pengeluaran')
      .insert(insertPayload)
      .select()
      .single();

    if (error && isMissingBranchColumnError(error)) {
      if (targetBranch === 'dlob-cikupa') {
        const nowIso = new Date().toISOString();
        const newEntry: PengeluaranRow = {
          id: crypto.randomUUID(),
          category,
          nama,
          jumlah,
          tanggal,
          catatan,
          created_by: user.id,
          created_at: nowIso,
          updated_at: nowIso,
          branch_id: 'dlob-cikupa',
        };
        const existing = await readFallbackDlbcEntries(supabaseAdmin);
        existing.unshift(newEntry);
        await writeFallbackDlbcEntries(supabaseAdmin, existing);
        return NextResponse.json({ data: newEntry, storageMode: 'fallback' });
      } else {
        const { branch_id: _omit, ...withoutBranch } = insertPayload;
        const { data: pusatData, error: pusatErr } = await supabaseAdmin
          .from('pengeluaran')
          .insert(withoutBranch)
          .select()
          .single();
        if (pusatErr) throw pusatErr;
        return NextResponse.json({ data: pusatData, storageMode: 'table' });
      }
    }

    if (error) throw error;
    return NextResponse.json({ data, storageMode: 'table' });
  } catch (err: any) {
    console.error('[API Admin Keuangan POST] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Gagal menyimpan pengeluaran' },
      { status: 500 }
    );
  }
}

// PATCH /api/admin/keuangan — update existing pengeluaran
export async function PATCH(req: NextRequest) {
  try {
    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Database service not configured' }, { status: 500 });
    }

    const body = await req.json();
    const auth = await verifyAdminAndBranch(req, body.branch_id || 'dlob-cikupa');
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { targetBranch, supabaseAdmin } = auth;
    const id = String(body.id || '').trim();
    const category = body.category as 'court_rent' | 'shuttlecock' | 'others';
    const nama = String(body.nama || '').trim();
    const jumlah = Number(body.jumlah);
    const tanggal = String(body.tanggal || '').trim();
    const catatan = body.catatan ? String(body.catatan).trim() : null;

    if (!id || !nama || !tanggal || !Number.isFinite(jumlah) || jumlah <= 0) {
      return NextResponse.json({ error: 'Data pengeluaran tidak lengkap' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();

    // Check if the record is in the fallback store first (for DLBC)
    if (targetBranch === 'dlob-cikupa') {
      const existing = await readFallbackDlbcEntries(supabaseAdmin);
      const idx = existing.findIndex((item) => item.id === id);
      if (idx !== -1) {
        existing[idx] = {
          ...existing[idx],
          category,
          nama,
          jumlah,
          tanggal,
          catatan,
          updated_at: nowIso,
        };
        await writeFallbackDlbcEntries(supabaseAdmin, existing);
        return NextResponse.json({ data: existing[idx], storageMode: 'fallback' });
      }
    }

    let updateQuery = supabaseAdmin
      .from('pengeluaran')
      .update({
        category,
        nama,
        jumlah,
        tanggal,
        catatan,
        updated_at: nowIso,
      })
      .eq('id', id);

    if (targetBranch === 'dlob-cikupa') {
      updateQuery = updateQuery.eq('branch_id', 'dlob-cikupa');
    }

    const { data, error } = await updateQuery.select().maybeSingle();

    if (error && isMissingBranchColumnError(error)) {
      const { data: fallbackData, error: fallbackErr } = await supabaseAdmin
        .from('pengeluaran')
        .update({ category, nama, jumlah, tanggal, catatan, updated_at: nowIso })
        .eq('id', id)
        .select()
        .maybeSingle();
      if (fallbackErr) throw fallbackErr;
      return NextResponse.json({ data: fallbackData, storageMode: 'table' });
    }

    if (error) throw error;
    return NextResponse.json({ data, storageMode: 'table' });
  } catch (err: any) {
    console.error('[API Admin Keuangan PATCH] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Gagal memperbarui pengeluaran' },
      { status: 500 }
    );
  }
}

// DELETE /api/admin/keuangan?id=...&branch_id=dlob-cikupa
export async function DELETE(req: NextRequest) {
  try {
    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Database service not configured' }, { status: 500 });
    }

    const searchParams = req.nextUrl.searchParams;
    const id = String(searchParams.get('id') || '').trim();
    const requestedBranch = searchParams.get('branch_id') || 'dlob-cikupa';

    const auth = await verifyAdminAndBranch(req, requestedBranch);
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    if (!id) {
      return NextResponse.json({ error: 'ID pengeluaran diperlukan' }, { status: 400 });
    }

    const { targetBranch, supabaseAdmin } = auth;

    // Check fallback store first (for DLBC)
    if (targetBranch === 'dlob-cikupa') {
      const existing = await readFallbackDlbcEntries(supabaseAdmin);
      const filtered = existing.filter((item) => item.id !== id);
      if (filtered.length !== existing.length) {
        await writeFallbackDlbcEntries(supabaseAdmin, filtered);
        return NextResponse.json({ success: true, storageMode: 'fallback' });
      }
    }

    let deleteQuery = supabaseAdmin.from('pengeluaran').delete().eq('id', id);
    if (targetBranch === 'dlob-cikupa') {
      deleteQuery = deleteQuery.eq('branch_id', 'dlob-cikupa');
    }

    const { error } = await deleteQuery;

    if (error && isMissingBranchColumnError(error)) {
      const { error: fallbackErr } = await supabaseAdmin
        .from('pengeluaran')
        .delete()
        .eq('id', id);
      if (fallbackErr) throw fallbackErr;
      return NextResponse.json({ success: true, storageMode: 'table' });
    }

    if (error) throw error;
    return NextResponse.json({ success: true, storageMode: 'table' });
  } catch (err: any) {
    console.error('[API Admin Keuangan DELETE] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Gagal menghapus pengeluaran' },
      { status: 500 }
    );
  }
}
