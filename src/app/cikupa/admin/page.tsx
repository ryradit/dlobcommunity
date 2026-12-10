'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { 
  Users, Zap, TrendingUp, Calendar, Shield, Activity, UserPlus, Edit, 
  Award, Target, DollarSign, TrendingDown, Bell, HelpCircle, ShoppingBag, 
  ChevronRight, QrCode, X, ExternalLink, Loader2, CreditCard, Sparkles,
  BarChart3, Trophy, Printer, AlertTriangle
} from 'lucide-react';
import Image from 'next/image';
import { StatCardSkeleton, ActivityItemSkeleton } from '@/components/LoadingSkeletons';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import SystemHealthMonitor from '@/components/admin/SystemHealthMonitor';
import BranchBadge from '@/components/BranchBadge';
import BranchSelector from '@/components/BranchSelector';
import DlbcSessionSheetPrintModal from '@/components/DlbcSessionSheetPrintModal';

const BRANCH_ID = 'dlob-cikupa';
const ACCENT = '#10B981';

interface AdminStats {
  totalMembers: number;
  totalAdmins: number;
  totalMatches: number;
  pendingPayments: number;
}

interface ActivityItem {
  id: string;
  type: 'registration' | 'update' | 'payment_pending';
  user: string;
  timestamp: string;
  icon: any;
  color: string;
}

interface PerformanceMember {
  id: string;
  name: string;
  streak: number;
  type: 'win' | 'loss';
}

interface SessionRevenuePoint {
  dateKey: string;
  shortLabel: string;
  fullLabel: string;
  lapangan: number;
  kok: number;
  total: number;
  players: number;
  matches: number;
}

interface MonthlyRevenuePoint {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  lapangan: number;
  kok: number;
  total: number;
  sessions: number;
  matches: number;
  isCurrentMonth: boolean;
}

const toLocalDateKey = (dateStr?: string | null): string | null => {
  if (!dateStr) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const parseLocalDate = (dateKey: string): Date => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

const formatYAxisCurrency = (v: number): string => {
  if (v === 0) return 'Rp 0';
  if (v >= 1_000_000) {
    const jt = v / 1_000_000;
    return `Rp ${Number.isInteger(jt) ? jt : jt.toFixed(1)}jt`;
  }
  return `Rp ${Math.round(v / 1000)}k`;
};

export default function CikupaAdminPage() {
  const { user, isSuperAdmin } = useAuth();
  const pathname = usePathname();
  const [stats, setStats] = useState<AdminStats>({
    totalMembers: 0,
    totalAdmins: 0,
    totalMatches: 0,
    pendingPayments: 0,
  });
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [topPerformers, setTopPerformers] = useState<PerformanceMember[]>([]);
  const [mostActivePlayers, setMostActivePlayers] = useState<{ id: string; name: string; matches: number }[]>([]);
  const [chartMode, setChartMode] = useState<'session' | 'monthly'>('session');
  const [sessionRevenueData, setSessionRevenueData] = useState<SessionRevenuePoint[]>([]);
  const [monthlyRevenueData, setMonthlyRevenueData] = useState<MonthlyRevenuePoint[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [avgSessionRevenue, setAvgSessionRevenue] = useState(0);
  const [totalSessionCount, setTotalSessionCount] = useState(0);

  // QRIS shortcut modal state
  const [showQrisModal, setShowQrisModal] = useState(false);
  const [qrisImageUrl, setQrisImageUrl] = useState<string | null>(null);
  const [qrisLoading, setQrisLoading] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Fetch QRIS image for quick shortcut specifically for DLBC
  useEffect(() => {
    let isMounted = true;
    setQrisLoading(true);
    fetch('/api/payment-info?branch=dlob-cikupa')
      .then(res => res.json())
      .then(data => {
        if (isMounted) {
          setQrisImageUrl(data?.qrisImageUrl || null);
        }
      })
      .catch(err => console.error('Failed to fetch DLBC QRIS image:', err))
      .finally(() => {
        if (isMounted) setQrisLoading(false);
      });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function fetchAdminStats() {
      if (!mounted) return;
      setLoading(true);

      try {
        const now = new Date();

        // 1. Fetch branch stats in parallel
        const [membersRes, adminsRes, matchesRes, pendingMatchRes, recentProfilesRes] = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('branch_id', BRANCH_ID).eq('is_active', true),
          supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('branch_id', BRANCH_ID).or('role.eq.admin,role.eq.branch_admin'),
          supabase.from('matches').select('id', { count: 'exact', head: true }).eq('branch_id', BRANCH_ID),
          supabase.from('match_members').select('id, member_name, created_at, payment_proof').eq('branch_id', BRANCH_ID).eq('payment_status', 'pending').limit(15),
          supabase.from('profiles').select('id, full_name, created_at, updated_at').eq('branch_id', BRANCH_ID).order('created_at', { ascending: false }).limit(10),
        ]);

        const pendingTotal = pendingMatchRes.data?.length || 0;

        if (mounted) {
          setStats({
            totalMembers: membersRes.count ?? 0,
            totalAdmins: adminsRes.count ?? 0,
            totalMatches: matchesRes.count ?? 0,
            pendingPayments: pendingTotal,
          });
        }

        // 2. Build live activity feed
        const activityList: ActivityItem[] = [];

        if (recentProfilesRes.data) {
          recentProfilesRes.data.forEach(p => {
            activityList.push({
              id: `reg-${p.id}`,
              type: 'registration',
              user: p.full_name || 'Member Baru DLBC',
              timestamp: p.created_at,
              icon: UserPlus,
              color: 'text-emerald-400',
            });
          });
        }

        if (pendingMatchRes.data) {
          pendingMatchRes.data.forEach(p => {
            activityList.push({
              id: `match-pay-${p.id}`,
              type: 'payment_pending',
              user: `${p.member_name} - Match DLBC`,
              timestamp: p.created_at,
              icon: Bell,
              color: 'text-amber-400',
            });
          });
        }

        activityList.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        if (mounted) setActivities(activityList.slice(0, 8));

        // 3. Fetch DLBC matches + paid match_members in parallel for revenue charts & player stats
        const [{ data: dlbcMatches }, { data: paidMembers }] = await Promise.all([
          supabase
            .from('matches')
            .select('id, match_date, created_at, team1_player1, team1_player2, team2_player1, team2_player2, team1_score, team2_score, winner')
            .eq('branch_id', BRANCH_ID)
            .order('match_date', { ascending: false })
            .limit(500),
          supabase
            .from('match_members')
            .select('match_id, member_name, amount_due, attendance_fee, total_amount, paid_at')
            .eq('branch_id', BRANCH_ID)
            .eq('payment_status', 'paid')
            .limit(5000),
        ]);

        const matchDateById = new Map<string, string>();
        const matchesPerDate: Record<string, number> = {};

        (dlbcMatches || []).forEach(m => {
          const dk = toLocalDateKey(m.match_date || m.created_at);
          if (dk) {
            matchDateById.set(m.id, dk);
            matchesPerDate[dk] = (matchesPerDate[dk] || 0) + 1;
          }
        });

        const sessionAcc: Record<
          string,
          { lapangan: number; kok: number; total: number; players: Set<string>; matchIds: Set<string> }
        > = {};

        (paidMembers || []).forEach(row => {
          const dk = matchDateById.get(row.match_id) || toLocalDateKey(row.paid_at);
          if (!dk) return;

          const lapangan = Math.max(0, Number(row.attendance_fee || 0));
          const rawTotal = Math.max(0, Number(row.total_amount || 0));
          const rawKok = Math.max(0, Number(row.amount_due || 0));
          const kok = rawTotal >= lapangan ? Math.max(0, rawTotal - lapangan) : rawKok;
          const total = lapangan + kok;

          if (!sessionAcc[dk]) {
            sessionAcc[dk] = { lapangan: 0, kok: 0, total: 0, players: new Set(), matchIds: new Set() };
          }
          sessionAcc[dk].lapangan += lapangan;
          sessionAcc[dk].kok += kok;
          sessionAcc[dk].total += total;
          if (row.member_name) {
            sessionAcc[dk].players.add(row.member_name.trim().toLowerCase());
          }
          if (row.match_id) {
            sessionAcc[dk].matchIds.add(row.match_id);
          }
        });

        // Build Per-Session (Jumat mabar) series sorted chronologically, keeping latest 10 sessions
        const allSessionKeys = Object.keys(sessionAcc).sort();
        const allSessionPoints: SessionRevenuePoint[] = allSessionKeys.map(dk => {
          const entry = sessionAcc[dk];
          const dt = parseLocalDate(dk);
          return {
            dateKey: dk,
            shortLabel: dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
            fullLabel: dt.toLocaleDateString('id-ID', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            }),
            lapangan: entry.lapangan,
            kok: entry.kok,
            total: entry.total,
            players: entry.players.size,
            matches: Math.max(matchesPerDate[dk] || 0, entry.matchIds.size),
          };
        });

        const recentSessionPoints = allSessionPoints.slice(-10);
        const avgPerSess =
          allSessionPoints.length > 0
            ? Math.round(allSessionPoints.reduce((s, p) => s + p.total, 0) / allSessionPoints.length)
            : 0;

        // Build Monthly series auto-trimmed from first active month (no pre-launch zero months)
        const monthAcc: Record<
          string,
          { lapangan: number; kok: number; total: number; sessions: number; matches: number }
        > = {};

        allSessionPoints.forEach(sp => {
          const mk = sp.dateKey.slice(0, 7);
          if (!monthAcc[mk]) {
            monthAcc[mk] = { lapangan: 0, kok: 0, total: 0, sessions: 0, matches: 0 };
          }
          monthAcc[mk].lapangan += sp.lapangan;
          monthAcc[mk].kok += sp.kok;
          monthAcc[mk].total += sp.total;
          monthAcc[mk].sessions += 1;
          monthAcc[mk].matches += sp.matches;
        });

        const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const activeMonthKeys = Object.keys(monthAcc).sort();
        const monthlyPoints: MonthlyRevenuePoint[] = [];

        if (activeMonthKeys.length > 0) {
          const firstKey = activeMonthKeys[0];
          const lastKey = activeMonthKeys[activeMonthKeys.length - 1] > currentMonthKey
            ? activeMonthKeys[activeMonthKeys.length - 1]
            : currentMonthKey;

          const [startY, startM] = firstKey.split('-').map(Number);
          const [endY, endM] = lastKey.split('-').map(Number);
          const spansMultipleYears = startY !== endY;

          let y = startY;
          let m = startM;
          while (y < endY || (y === endY && m <= endM)) {
            const mk = `${y}-${String(m).padStart(2, '0')}`;
            const d = new Date(y, m - 1, 1);
            const acc = monthAcc[mk] || { lapangan: 0, kok: 0, total: 0, sessions: 0, matches: 0 };
            const shortMonth = d.toLocaleDateString('id-ID', { month: 'short' });
            monthlyPoints.push({
              monthKey: mk,
              shortLabel: spansMultipleYears ? `${shortMonth} '${String(y).slice(-2)}` : shortMonth,
              fullLabel: d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }),
              lapangan: acc.lapangan,
              kok: acc.kok,
              total: acc.total,
              sessions: acc.sessions,
              matches: acc.matches,
              isCurrentMonth: mk === currentMonthKey,
            });
            m += 1;
            if (m > 12) {
              m = 1;
              y += 1;
            }
          }
        }

        const trimmedMonthlyPoints = monthlyPoints.slice(-12);
        const currentMonthTotal = monthAcc[currentMonthKey]?.total || 0;

        if (mounted) {
          setSessionRevenueData(recentSessionPoints);
          setMonthlyRevenueData(trimmedMonthlyPoints);
          setTotalRevenue(currentMonthTotal);
          setAvgSessionRevenue(avgPerSess);
          setTotalSessionCount(allSessionPoints.length);
        }

        // 4. Compute Top Performers & Most Active in DLBC from recent 100 matches
        const recentMatches = (dlbcMatches || []).slice(0, 100);
        const playerMatchCount: Record<string, number> = {};
        const playerStreaks: Record<string, { name: string; currentStreak: number; type: 'win' | 'loss' }> = {};

        if (recentMatches.length > 0) {
          recentMatches.forEach(m => {
            const players = [m.team1_player1, m.team1_player2, m.team2_player1, m.team2_player2].filter(Boolean);
            players.forEach(p => {
              const name = p.trim();
              playerMatchCount[name] = (playerMatchCount[name] || 0) + 1;
            });

            if (m.winner) {
              const winningPlayers = m.winner === 'team1' ? [m.team1_player1, m.team1_player2] : [m.team2_player1, m.team2_player2];
              winningPlayers.filter(Boolean).forEach(p => {
                const name = p.trim();
                if (!playerStreaks[name]) {
                  playerStreaks[name] = { name, currentStreak: 1, type: 'win' };
                } else if (playerStreaks[name].type === 'win') {
                  playerStreaks[name].currentStreak += 1;
                }
              });
            }
          });
        }

        // Top 3 performers
        const sortedPerformers = Object.values(playerStreaks)
          .filter(p => p.currentStreak >= 1)
          .sort((a, b) => b.currentStreak - a.currentStreak)
          .slice(0, 3)
          .map((p, idx) => ({ id: `perf-${idx}`, name: p.name, streak: p.currentStreak, type: p.type }));

        // Top 5 active
        const sortedActive = Object.entries(playerMatchCount)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([name, count], idx) => ({ id: `act-${idx}`, name, matches: count }));

        if (mounted) {
          setTopPerformers(sortedPerformers);
          setMostActivePlayers(sortedActive);
        }

      } catch (err) {
        console.error('Error in fetchAdminStats:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    fetchAdminStats();

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-[#09090e] transition-colors duration-300">
      {/* Aurora ambient */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="aurora-a absolute top-[-5%] right-[5%] w-[40vw] h-[40vw] rounded-full bg-emerald-500/8 dark:bg-emerald-500/6 blur-[110px]" />
        <div className="aurora-b absolute bottom-[10%] left-[-5%] w-[35vw] h-[35vw] rounded-full bg-[#4382C8]/6 blur-[100px]" />
      </div>
      <div className="relative z-10 space-y-6 pb-20 px-4 sm:px-6 lg:px-8 pt-20 lg:pt-8">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-premium p-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <Shield className="w-6 h-6 text-emerald-500 dark:text-emerald-400" />
              Admin Dashboard DLBC
            </h1>
            <BranchBadge branchId={BRANCH_ID} />
          </div>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Pusat komando & monitoring operasional cabang Cikupa
          </p>
        </div>

        <div className="flex items-center gap-2">
          <BranchSelector />
          <button
            onClick={() => setShowQrisModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-emerald-700 dark:text-emerald-400 text-xs font-bold rounded-xl border border-emerald-500/30 transition-colors"
          >
            <QrCode className="w-3.5 h-3.5" />
            QRIS DLBC
          </button>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <motion.div whileHover={{ y: -2 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
          <Link href="/cikupa/admin/members" className="block group">
            <div className="glass-premium stat-card-glow p-4 sm:p-5 h-full flex flex-col justify-between">
              <div>
                <div className="h-0.5 w-8 rounded-full mb-3 bg-emerald-500" />
                <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">
                  {stats.totalMembers}
                </div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">
                  Anggota DLBC
                </p>
              </div>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-2 font-medium flex items-center gap-1">
                Kelola anggota <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
              </p>
            </div>
          </Link>
        </motion.div>

        <motion.div whileHover={{ y: -2 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
          <Link href="/cikupa/admin/pembayaran" className="block group">
            <div className={`glass-premium stat-card-glow p-4 sm:p-5 h-full flex flex-col justify-between ${stats.pendingPayments > 0 ? 'ring-1 ring-amber-400/30' : ''}`}>
              <div>
                <div className="h-0.5 w-8 rounded-full mb-3 bg-amber-500" />
                <div className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tracking-tight tabular-nums">
                  {stats.pendingPayments}
                </div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">
                  Menunggu Bayar
                </p>
              </div>
              <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-2 font-medium flex items-center gap-1">
                Validasi bayar <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
              </p>
            </div>
          </Link>
        </motion.div>

        <motion.div whileHover={{ y: -2 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
          <Link href="/cikupa/admin/analitik" className="block group">
            <div className="glass-premium stat-card-glow p-4 sm:p-5 h-full flex flex-col justify-between">
              <div>
                <div className="h-0.5 w-8 rounded-full mb-3 bg-blue-500" />
                <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">
                  {stats.totalMatches}
                </div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">
                  Pertandingan DLBC
                </p>
              </div>
              <p className="text-[11px] text-blue-600 dark:text-blue-400 mt-2 font-medium flex items-center gap-1">
                Skor & Analitik <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
              </p>
            </div>
          </Link>
        </motion.div>

        <motion.div whileHover={{ y: -2 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}>
          <Link href="/cikupa/admin/keuangan" className="block group">
            <div className="glass-premium stat-card-glow p-4 sm:p-5 h-full flex flex-col justify-between">
              <div>
                <div className="h-0.5 w-8 rounded-full mb-3 bg-purple-500" />
                <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">
                  Rp {totalRevenue.toLocaleString('id-ID')}
                </div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-1">
                  Kas Masuk Bulan Ini
                </p>
              </div>
              <p className="text-[11px] text-purple-600 dark:text-purple-400 mt-2 font-medium flex items-center gap-1">
                Buku Kas DLBC <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
              </p>
            </div>
          </Link>
        </motion.div>
      </div>

      {/* Revenue Chart Section */}
      <div className="glass-premium p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-5 gap-4">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
              {chartMode === 'session' ? 'Pendapatan DLBC Per Sesi Mabar' : 'Pendapatan Bulanan DLBC'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              {chartMode === 'session'
                ? 'Rincian kas masuk lunas per hari main (Biaya Lapangan & Kok)'
                : 'Ringkasan kas masuk sejak DLBC mulai aktif (otomatis tanpa bulan kosong)'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 sm:gap-4">
            {/* Mode Toggle */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-zinc-800/80 border border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setChartMode('session')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  chartMode === 'session'
                    ? 'bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                }`}
              >
                Per Sesi
              </button>
              <button
                type="button"
                onClick={() => setChartMode('monthly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  chartMode === 'monthly'
                    ? 'bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                }`}
              >
                Bulanan
              </button>
            </div>

            {/* Honest Metric Summary */}
            <div className="flex items-center gap-2.5 pl-1">
              <div className="text-right">
                <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  {chartMode === 'session' ? 'Rata-rata / Sesi' : 'Bulan Berjalan'}
                </div>
                <div className="text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  Rp {(chartMode === 'session' ? avgSessionRevenue : totalRevenue).toLocaleString('id-ID')}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                {chartMode === 'session'
                  ? `${totalSessionCount} Sesi`
                  : new Date().toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })}
              </span>
            </div>
          </div>
        </div>

        {/* Inline Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-200/70 dark:border-white/5">
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-zinc-300">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
              Biaya Lapangan
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-zinc-300">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
              Biaya Kok
            </span>
          </div>
          <span className="text-[11px] text-slate-400 dark:text-zinc-500">
            {chartMode === 'session'
              ? `Menampilkan ${sessionRevenueData.length} sesi terakhir · berdasarkan tanggal main`
              : `${monthlyRevenueData.length} bulan aktif · bulan berjalan belum tutup buku`}
          </span>
        </div>

        {loading ? (
          <div className="h-64 flex items-center justify-center text-slate-400 dark:text-zinc-500 text-xs gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
            <span>Memuat data pendapatan DLBC...</span>
          </div>
        ) : (chartMode === 'session' ? sessionRevenueData.length === 0 : monthlyRevenueData.length === 0) ? (
          <div className="h-64 flex flex-col items-center justify-center text-center text-slate-400 dark:text-zinc-500 text-xs gap-2">
            <BarChart3 className="w-8 h-8 opacity-40" />
            <p>Belum ada data pembayaran lunas yang tercatat di DLBC.</p>
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartMode === 'session' ? sessionRevenueData : monthlyRevenueData}
                margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
                barCategoryGap="24%"
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b825" />
                <XAxis
                  dataKey="shortLabel"
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: '#94a3b835' }}
                />
                <YAxis
                  width={68}
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatYAxisCurrency}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)', radius: 8 }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0]?.payload as SessionRevenuePoint & MonthlyRevenuePoint;
                    return (
                      <div className="rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 shadow-xl p-3 min-w-[205px] text-xs">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {item.fullLabel}
                          </span>
                          {chartMode === 'monthly' && item.isCurrentMonth && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400">
                              Berjalan
                            </span>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-4">
                            <span className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                              <span className="w-2 h-2 rounded-sm bg-emerald-500" />
                              Biaya Lapangan
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                              Rp {item.lapangan.toLocaleString('id-ID')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                              <span className="w-2 h-2 rounded-sm bg-sky-400" />
                              Biaya Kok
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                              Rp {item.kok.toLocaleString('id-ID')}
                            </span>
                          </div>
                          <div className="pt-1.5 mt-1.5 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-4">
                            <span className="font-bold text-slate-700 dark:text-zinc-300">Total Masuk</span>
                            <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                              Rp {item.total.toLocaleString('id-ID')}
                            </span>
                          </div>
                        </div>
                        <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-white/5 text-[11px] text-slate-400 dark:text-zinc-500">
                          {chartMode === 'session'
                            ? `${item.players} pemain · ${item.matches} match`
                            : `${item.sessions} sesi mabar · ${item.matches} match`}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="lapangan"
                  name="Biaya Lapangan"
                  stackId="revenue"
                  fill={ACCENT}
                  maxBarSize={44}
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="kok"
                  name="Biaya Kok"
                  stackId="revenue"
                  fill="#38BDF8"
                  maxBarSize={44}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Grid: Live Activity Feed + Top Performers + Most Active */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Live Activity Feed */}
        <div className="glass-premium p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-500 dark:text-emerald-400 animate-pulse" />
              Aktivitas Terkini DLBC
            </h3>
            <span className="text-[11px] text-slate-400 dark:text-zinc-500 font-medium">Real-time Cikupa</span>
          </div>

          <div className="space-y-3">
            {activities.length === 0 ? (
              <div className="text-center py-10 text-slate-500 dark:text-zinc-500 text-xs">
                Belum ada aktivitas tercatat di cabang Cikupa
              </div>
            ) : (
              activities.map(act => {
                const Icon = act.icon;
                return (
                  <div key={act.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-gray-100 dark:border-white/5">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg bg-slate-100 dark:bg-zinc-800 ${act.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{act.user}</p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {act.type === 'registration' && 'Pendaftaran Akun Anggota'}
                          {act.type === 'payment_pending' && 'Menunggu Konfirmasi Bukti'}
                          {act.type === 'update' && 'Pembaruan Profil'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                      {new Date(act.timestamp).toLocaleDateString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Top Performers & Most Active Players */}
        <div className="space-y-5">
          {/* Top Performers */}
          <div className="glass-premium p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                Win Streak Tertinggi DLBC
              </h3>
            </div>

            <div className="space-y-2.5">
              {topPerformers.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-500 py-4 text-center">Belum ada streak tercatat</p>
              ) : (
                topPerformers.map((p, idx) => (
                  <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800/50 border border-gray-100 dark:border-white/5">
                    <div className="flex items-center gap-2.5">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                        idx === 0 ? 'bg-amber-400 text-black' : idx === 1 ? 'bg-slate-300 dark:bg-zinc-300 text-black' : 'bg-amber-700 text-white'
                      }`}>
                        {idx + 1}
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{p.name}</span>
                    </div>
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                      🔥 {p.streak} Win
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Most Active */}
          <div className="glass-premium p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                Pemain Paling Aktif DLBC
              </h3>
            </div>

            <div className="space-y-2">
              {mostActivePlayers.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-500 py-4 text-center">Belum ada data match</p>
              ) : (
                mostActivePlayers.map((p, idx) => (
                  <div key={p.id} className="flex items-center justify-between text-xs py-1.5 border-b border-gray-100 dark:border-white/5 last:border-0">
                    <span className="text-slate-700 dark:text-zinc-300 font-semibold">{p.name}</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">{p.matches} Match</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Action Navigation Grid */}
      <div className="glass-premium p-5">
        <h3 className="text-sm font-black text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <Zap className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
          Aksi Cepat Admin DLBC
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link
            href="/cikupa/admin/pembayaran"
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/60 dark:border-white/[0.06] hover:border-emerald-500/40 transition-all flex flex-col items-center text-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
              <CreditCard className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Input Match & Kasir</span>
          </Link>

          <Link
            href="/cikupa/admin/members"
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/60 dark:border-white/[0.06] hover:border-emerald-500/40 transition-all flex flex-col items-center text-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
              <Users className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Kelola Anggota</span>
          </Link>

          <Link
            href="/cikupa/admin/team-optimizer"
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/60 dark:border-white/[0.06] hover:border-emerald-500/40 transition-all flex flex-col items-center text-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
              <Sparkles className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Racik Tim Pintar</span>
          </Link>

          <Link
            href="/cikupa/admin/member-statistik"
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/60 dark:border-white/[0.06] hover:border-emerald-500/40 transition-all flex flex-col items-center text-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
              <Trophy className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Statistik Member</span>
          </Link>

          <Link
            href="/cikupa/admin/analitik"
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/60 dark:border-white/[0.06] hover:border-emerald-500/40 transition-all flex flex-col items-center text-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
              <BarChart3 className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Skor & Analitik</span>
          </Link>

          <Link
            href="/cikupa/admin/keuangan"
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/60 dark:border-white/[0.06] hover:border-emerald-500/40 transition-all flex flex-col items-center text-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
              <TrendingUp className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Buku Kas DLBC</span>
          </Link>

          <button
            onClick={() => setShowPrintModal(true)}
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/60 dark:border-white/[0.06] hover:border-emerald-500/40 transition-all flex flex-col items-center text-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
              <Printer className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Cetak Lembar Sesi</span>
          </button>

          <button
            onClick={() => setShowQrisModal(true)}
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] border border-slate-200/60 dark:border-white/[0.06] hover:border-emerald-500/40 transition-all flex flex-col items-center text-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
              <QrCode className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">Barcode QRIS</span>
          </button>
        </div>
      </div>

      {/* System Health Monitor Scoped */}
      <SystemHealthMonitor />

      {/* QRIS Modal */}
      {showQrisModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 rounded-2xl p-6 shadow-2xl text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <QrCode className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                QRIS Resmi DLBC (Cikupa)
              </h3>
              <button
                onClick={() => setShowQrisModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-zinc-800/80 p-4 rounded-xl border border-gray-200 dark:border-white/5 flex flex-col items-center justify-center min-h-[220px]">
              {qrisLoading ? (
                <Loader2 className="w-8 h-8 text-emerald-500 dark:text-emerald-400 animate-spin" />
              ) : qrisImageUrl ? (
                <div className="bg-white p-3 rounded-xl border border-gray-200 dark:border-white/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrisImageUrl} alt="QRIS DLBC" className="max-h-64 object-contain mx-auto" />
                </div>
              ) : (
                <div className="text-center py-4 space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 mb-1">
                      Belum Dikonfigurasi
                    </span>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">QRIS DLBC Belum Aktif</h4>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 max-w-[240px] mx-auto leading-relaxed">
                      Metode QRIS khusus DLBC Cikupa belum dikonfigurasi. Member saat ini melakukan pembayaran via Bank Transfer / Tunai.
                    </p>
                  </div>
                  <Link
                    href="/cikupa/admin/settings"
                    onClick={() => setShowQrisModal(false)}
                    aria-label="Konfigurasi QRIS di Pengaturan"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-500/30 transition-all"
                  >
                    <span>Konfigurasi QRIS di Pengaturan</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              {qrisImageUrl ? 'Gunakan barcode ini untuk verifikasi pembayaran pemain cabang Cikupa' : 'Upload QRIS cabang Cikupa melalui Pengaturan Admin DLBC'}
            </p>

            <button
              onClick={() => setShowQrisModal(false)}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-900 dark:text-white text-xs font-bold rounded-xl transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Session Sheet Print Modal */}
      <DlbcSessionSheetPrintModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
      />
      </div>{/* end relative z-10 */}
    </div>
  );
}
