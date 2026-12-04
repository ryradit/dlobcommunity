-- ============================================================
-- DLOB Community: DLBC Admin Features Migration
-- Features: Pengeluaran OPEX with branch_id, Branch-aware Keuangan RPC, RLS Policies
-- ============================================================

-- 1. ADD branch_id TO public.pengeluaran TABLE
ALTER TABLE public.pengeluaran
  ADD COLUMN IF NOT EXISTS branch_id TEXT REFERENCES public.branches(id) DEFAULT 'dlob-pusat';

UPDATE public.pengeluaran
  SET branch_id = 'dlob-pusat'
  WHERE branch_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_pengeluaran_branch_tanggal
  ON public.pengeluaran(branch_id, tanggal DESC);

-- 2. UPDATE RLS POLICIES ON public.pengeluaran
ALTER TABLE public.pengeluaran ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage all expenses" ON public.pengeluaran;
DROP POLICY IF EXISTS "Admins and branch admins can view expenses" ON public.pengeluaran;
DROP POLICY IF EXISTS "Admins and branch admins can insert expenses" ON public.pengeluaran;
DROP POLICY IF EXISTS "Admins and branch admins can update expenses" ON public.pengeluaran;
DROP POLICY IF EXISTS "Admins and branch admins can delete expenses" ON public.pengeluaran;
DROP POLICY IF EXISTS "Admins and branch admins can manage expenses" ON public.pengeluaran;

CREATE POLICY "Admins and branch admins can manage expenses"
  ON public.pengeluaran FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
        AND (
          profiles.role = 'admin'
          OR (
            profiles.role = 'branch_admin'
            AND COALESCE(pengeluaran.branch_id, 'dlob-pusat') = profiles.branch_id
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
        AND (
          profiles.role = 'admin'
          OR (
            profiles.role = 'branch_admin'
            AND pengeluaran.branch_id = profiles.branch_id
          )
        )
    )
  );

-- 3. BRANCH-AWARE RPC: get_monthly_keuangan_by_branch
CREATE OR REPLACE FUNCTION public.get_monthly_keuangan_by_branch(
  target_month DATE DEFAULT CURRENT_DATE,
  p_branch_id TEXT DEFAULT 'dlob-pusat'
)
RETURNS TABLE (
  total_pendapatan DECIMAL(12,2),
  total_pengeluaran DECIMAL(12,2),
  keuntungan DECIMAL(12,2),
  pengeluaran_sewa DECIMAL(12,2),
  pengeluaran_shuttlecock DECIMAL(12,2),
  pengeluaran_lainnya DECIMAL(12,2)
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
  month_start DATE;
  month_end DATE;
  v_total_pendapatan DECIMAL(12,2);
  v_pendapatan_matches DECIMAL(12,2);
  v_pendapatan_memberships DECIMAL(12,2);
  v_total_pengeluaran DECIMAL(12,2);
  v_pengeluaran_sewa DECIMAL(12,2);
  v_pengeluaran_shuttlecock DECIMAL(12,2);
  v_pengeluaran_lainnya DECIMAL(12,2);
BEGIN
  month_start := DATE_TRUNC('month', target_month)::DATE;
  month_end := (month_start + INTERVAL '1 month' - INTERVAL '1 day')::DATE;

  SELECT COALESCE(SUM(mm.total_amount), 0)
  INTO v_pendapatan_matches
  FROM public.match_members mm
  INNER JOIN public.matches m ON mm.match_id = m.id
  WHERE mm.payment_status = 'paid'
    AND COALESCE(m.branch_id, 'dlob-pusat') = p_branch_id
    AND m.match_date::DATE BETWEEN month_start AND month_end;

  SELECT COALESCE(SUM(amount), 0)
  INTO v_pendapatan_memberships
  FROM public.memberships
  WHERE payment_status = 'paid'
    AND COALESCE(branch_id, 'dlob-pusat') = p_branch_id
    AND month = EXTRACT(MONTH FROM target_month)::INTEGER
    AND year = EXTRACT(YEAR FROM target_month)::INTEGER;

  v_total_pendapatan := v_pendapatan_matches + v_pendapatan_memberships;

  SELECT COALESCE(SUM(jumlah), 0)
  INTO v_pengeluaran_sewa
  FROM public.pengeluaran
  WHERE category = 'court_rent'
    AND COALESCE(branch_id, 'dlob-pusat') = p_branch_id
    AND tanggal BETWEEN month_start AND month_end;

  SELECT COALESCE(SUM(jumlah), 0)
  INTO v_pengeluaran_shuttlecock
  FROM public.pengeluaran
  WHERE category = 'shuttlecock'
    AND COALESCE(branch_id, 'dlob-pusat') = p_branch_id
    AND tanggal BETWEEN month_start AND month_end;

  SELECT COALESCE(SUM(jumlah), 0)
  INTO v_pengeluaran_lainnya
  FROM public.pengeluaran
  WHERE category = 'others'
    AND COALESCE(branch_id, 'dlob-pusat') = p_branch_id
    AND tanggal BETWEEN month_start AND month_end;

  v_total_pengeluaran := v_pengeluaran_sewa + v_pengeluaran_shuttlecock + v_pengeluaran_lainnya;

  RETURN QUERY SELECT
    v_total_pendapatan,
    v_total_pengeluaran,
    (v_total_pendapatan - v_total_pengeluaran) AS keuntungan,
    v_pengeluaran_sewa,
    v_pengeluaran_shuttlecock,
    v_pengeluaran_lainnya;
END;
$func$;

-- Keep legacy get_monthly_keuangan scoped to dlob-pusat
CREATE OR REPLACE FUNCTION public.get_monthly_keuangan(
  target_month DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  total_pendapatan DECIMAL(12,2),
  total_pengeluaran DECIMAL(12,2),
  keuntungan DECIMAL(12,2),
  pengeluaran_sewa DECIMAL(12,2),
  pengeluaran_shuttlecock DECIMAL(12,2),
  pengeluaran_lainnya DECIMAL(12,2)
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
BEGIN
  RETURN QUERY SELECT * FROM public.get_monthly_keuangan_by_branch(target_month, 'dlob-pusat');
END;
$func$;

-- 4. BRANCH-AWARE RPC: get_next_match_number_by_branch
CREATE OR REPLACE FUNCTION public.get_next_match_number_by_branch(
  p_date TIMESTAMP WITH TIME ZONE,
  p_branch_id TEXT DEFAULT 'dlob-pusat'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
  next_number INTEGER;
BEGIN
  SELECT COALESCE(MAX(match_number), 0) + 1
  INTO next_number
  FROM public.matches
  WHERE DATE(match_date) = DATE(p_date)
    AND COALESCE(branch_id, 'dlob-pusat') = p_branch_id;

  RETURN next_number;
END;
$func$;

-- 5. REFRESH POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
