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
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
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

interface RevenueData {
  month: string;
  label: string;
  amount: number;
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

const formatYAxisShort = (v: number): string => {
  if (v === 0) return '0';
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  return `${Math.round(v / 1000)}k`;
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
  const [revenueData, setRevenueData] = useState<RevenueData[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalAllRevenue, setTotalAllRevenue] = useState(0);
  const [revenueChange, setRevenueChange] = useState(0);
  const [revenuePeriodLabel, setRevenuePeriodLabel] = useState('Sejak mulai aktif hingga sekarang');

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

        // 3. Fetch DLBC matches + paid match_members in parallel (same structure as DLOB Pusat, auto-starting from first active month)
        const [{ data: dlbcMatches }, { data: paidMembers }] = await Promise.all([
          supabase
            .from('matches')
            .select('id, match_date, created_at, team1_player1, team1_player2, team2_player1, team2_player2, team1_score, team2_score, winner')
            .eq('branch_id', BRANCH_ID)
            .order('match_date', { ascending: false })
            .limit(500),
          supabase
            .from('match_members')
            .select('match_id, total_amount, paid_at')
            .eq('branch_id', BRANCH_ID)
            .eq('payment_status', 'paid')
            .limit(5000),
        ]);

        const matchDateById = new Map<string, string>();
        (dlbcMatches || []).forEach(m => {
          const dk = toLocalDateKey(m.match_date || m.created_at);
          if (dk) matchDateById.set(m.id, dk);
        });

        const monthAcc: Record<string, number> = {};
        let cumulativeTotal = 0;

        (paidMembers || []).forEach(row => {
          const dk = matchDateById.get(row.match_id) || toLocalDateKey(row.paid_at);
          if (!dk) return;
          const amount = Number(row.total_amount || 0);
          const mk = dk.slice(0, 7);
          monthAcc[mk] = (monthAcc[mk] || 0) + amount;
          cumulativeTotal += amount;
        });

        const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const activeMonthKeys = Object.keys(monthAcc).filter(mk => monthAcc[mk] > 0).sort();
        const chartData: RevenueData[] = [];

        if (activeMonthKeys.length > 0) {
          const firstKey = activeMonthKeys[0];
          const lastKey =
            activeMonthKeys[activeMonthKeys.length - 1] > currentMonthKey
              ? activeMonthKeys[activeMonthKeys.length - 1]
              : currentMonthKey;

          const [startY, startM] = firstKey.split('-').map(Number);
          const [endY, endM] = lastKey.split('-').map(Number);

          let y = startY;
          let m = startM;
          while (y < endY || (y === endY && m <= endM)) {
            const mk = `${y}-${String(m).padStart(2, '0')}`;
            const d = new Date(y, m - 1, 1);
            chartData.push({
              month: mk,
              label: d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' }),
              amount: monthAcc[mk] || 0,
            });
            m += 1;
            if (m > 12) {
              m = 1;
              y += 1;
            }
          }
        }

        const currentMonthTotal = monthAcc[currentMonthKey] || 0;
        let changePct = 0;
        if (chartData.length >= 2) {
          const last = chartData[chartData.length - 1].amount;
          const prev = chartData[chartData.length - 2].amount;
          changePct = prev > 0 ? ((last - prev) / prev) * 100 : 0;
        }

        if (mounted) {
          setRevenueData(chartData);
          setTotalRevenue(currentMonthTotal);
          setTotalAllRevenue(cumulativeTotal);
          setRevenueChange(changePct);
          if (chartData.length > 0) {
            setRevenuePeriodLabel(`${chartData[0].label} hingga sekarang`);
          } else {
            setRevenuePeriodLabel('Sejak mulai aktif hingga sekarang');
          }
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

      {/* ── Revenue Chart (matching DLOB Pusat AreaChart style) ── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32, delay: 0.22 }}
        className="glass-premium p-5 sm:p-6 revenue-chart"
      >
        <div className="flex items-start justify-between mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Pertumbuhan Pendapatan</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{revenuePeriodLabel}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="text-xs text-slate-400 dark:text-slate-500">Total</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {totalAllRevenue >= 1_000_000
                  ? `Rp ${(totalAllRevenue / 1_000_000).toFixed(1)}M`
                  : `Rp ${totalAllRevenue.toLocaleString('id-ID')}`}
              </p>
            </div>
            <div className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold ${revenueChange >= 0 ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'}`}>
              {revenueChange >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {revenueChange >= 0 ? '+' : ''}{revenueChange.toFixed(1)}%
            </div>
          </div>
        </div>

        {loading ? (
          <div className="h-64 flex items-center justify-center">
            <span className="text-sm text-slate-400 dark:text-slate-500">Memuat grafik...</span>
          </div>
        ) : revenueData.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center gap-2">
            <DollarSign className="w-8 h-8 text-slate-300 dark:text-slate-600" strokeWidth={1.5} />
            <p className="text-sm text-slate-400 dark:text-slate-500">Data pendapatan belum tersedia</p>
          </div>
        ) : (
          <div className="h-64 rounded-xl overflow-hidden">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="dlbcRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis dataKey="label" stroke="#94a3b8" tick={{ fill: '#94a3b8', fontSize: 10 }} tickLine={false} axisLine={false} angle={-35} textAnchor="end" height={60} />
                <YAxis stroke="#94a3b8" tick={{ fill: '#94a3b8', fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={formatYAxisShort} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', padding: '8px 12px', color: '#0f172a' }}
                  formatter={(value: any) => [`Rp ${Number(value).toLocaleString('id-ID')}`, 'Pendapatan']}
                  cursor={{ stroke: '#10b981', strokeWidth: 1, strokeDasharray: '4 4' }}
                />
                <Area type="monotone" dataKey="amount" stroke="#10b981" strokeWidth={2} fill="url(#dlbcRevenueGradient)" dot={false} activeDot={{ r: 5, fill: '#10b981', stroke: '#fff', strokeWidth: 2 }} animationDuration={1200} animationEasing="ease-in-out" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </motion.div>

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
