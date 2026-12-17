import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  AlertTriangle,
  UserPlus,
  Plus,
  RefreshCw,
  Wallet,
  CheckCircle2,
  Users,
  TrendingUp,
  Package,
  Truck,
  Clock,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { deliveryService } from '../../services/deliveryService';
import { agentService } from '../../services/agentService';
import { useToast } from '../../components/common';
import type { Delivery } from '../../types/delivery';
import type { Agent } from '../../types/agent';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, isGuest } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [delRes, agRes] = await Promise.all([
        deliveryService.getDeliveries({ pageSize: 100 }),
        agentService.getAgents({ pageSize: 50 }),
      ]);

      setDeliveries(delRes.data || []);
      setAgents(agRes.data || []);
    } catch {
      setError('Failed to load dashboard data. Please try again.');
      toast.error('Failed to load dashboard data. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Real delivery counts
  const totalCount = deliveries.length;
  const createdCount = deliveries.filter(
    (d) => !d.agentId || ['Order Created', 'Received at Hub', 'Ready for Dispatch'].includes(d.status)
  ).length;
  const assignedCount = deliveries.filter(
    (d) => d.agentId && d.status === 'Assigned'
  ).length;
  const inTransitCount = deliveries.filter(
    (d) => d.status === 'Out for Delivery' || d.status === 'Picked Up'
  ).length;
  const deliveredCount = deliveries.filter((d) => d.status === 'Delivered').length;

  // Real financial metrics
  const cashToCollect = deliveries
    .filter((d) => d.paymentStatus !== 'Paid' && d.paymentStatus !== 'paid')
    .reduce((sum, d) => sum + (d.codAmount || d.amount || 0), 0);

  const collectedSoFar = deliveries
    .filter((d) => d.paymentStatus === 'Paid' || d.paymentStatus === 'paid')
    .reduce((sum, d) => sum + (d.codAmount || d.amount || 0), 0);

  const unpaidCount = deliveries.filter(
    (d) => d.paymentStatus !== 'Paid' && d.paymentStatus !== 'paid'
  ).length;
  const paidCount = deliveries.filter(
    (d) => d.paymentStatus === 'Paid' || d.paymentStatus === 'paid'
  ).length;

  // Real agent metrics
  const activeAgentsCount = agents.filter(
    (a) => a.status === 'Active' || a.status === 'On Delivery'
  ).length;
  const offDutyCount = agents.filter(
    (a) => a.status === 'Off Duty' || a.status === 'Inactive'
  ).length;

  const successRate =
    totalCount > 0 ? Math.round((deliveredCount / totalCount) * 100) : 0;

  // Pipeline stage relative bar widths
  const maxStageCount = Math.max(createdCount, assignedCount, inTransitCount, deliveredCount, 1);

  // Dynamic Weekly deliveries chart data computed from real deliveries
  const chartData = useMemo(() => {
    const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const today = new Date();
    const daysMap: Record<string, { day: string; delivered: number; pending: number; failed: number }> = {};
    const dayKeys: string[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const dayName = daysOfWeek[d.getDay()];
      const dateStr = d.toISOString().slice(0, 10);
      daysMap[dateStr] = { day: dayName, delivered: 0, pending: 0, failed: 0 };
      dayKeys.push(dateStr);
    }

    let matchedAny = false;
    deliveries.forEach((del) => {
      const dStr = String(del.date || del.createdAt || '').slice(0, 10);
      if (daysMap[dStr]) {
        matchedAny = true;
        if (del.status === 'Delivered') daysMap[dStr].delivered++;
        else if (['Failed', 'Returned to Hub', 'Returned to Merchant'].includes(del.status)) daysMap[dStr].failed++;
        else daysMap[dStr].pending++;
      }
    });

    if (!matchedAny && deliveries.length > 0) {
      const dateGroups = new Map<string, { day: string; delivered: number; pending: number; failed: number }>();
      deliveries.forEach((del) => {
        const dStr = String(del.date || del.createdAt || '').slice(0, 10) || 'Recent';
        const parsedDate = new Date(dStr);
        const dayName = isNaN(parsedDate.getTime()) ? dStr.slice(-5) : daysOfWeek[parsedDate.getDay()];
        const cur = dateGroups.get(dStr) || { day: dayName, delivered: 0, pending: 0, failed: 0 };
        if (del.status === 'Delivered') cur.delivered++;
        else if (['Failed', 'Returned to Hub', 'Returned to Merchant'].includes(del.status)) cur.failed++;
        else cur.pending++;
        dateGroups.set(dStr, cur);
      });

      return Array.from(dateGroups.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-7)
        .map(([, val]) => val);
    }

    return dayKeys.map((k) => daysMap[k]);
  }, [deliveries]);

  // Real agents list
  const displayAgents = useMemo(() => {
    return agents.slice(0, 5).map((ag) => {
      const completed = ag.completedDeliveriesCount || 0;
      const assigned = ag.assignedDeliveriesCount || 0;
      const target = completed + assigned || 1;
      const pct = target > 0 ? Math.round((completed / target) * 100) : 0;
      const initials = ag.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

      return {
        id: ag.id,
        name: ag.name,
        initials,
        completed,
        target,
        pct,
      };
    });
  }, [agents]);

  // Real filtered deliveries
  const filteredDeliveries = useMemo(() => {
    if (statusFilter === 'all') return deliveries;

    return deliveries.filter((d) => {
      if (statusFilter === 'delivered') return d.status === 'Delivered';
      if (statusFilter === 'transit') return d.status === 'Out for Delivery' || d.status === 'Picked Up';
      if (statusFilter === 'pending') return ['Order Created', 'Received at Hub', 'Ready for Dispatch', 'Assigned'].includes(d.status);
      if (statusFilter === 'failed') return ['Failed', 'Returned to Hub', 'Returned to Merchant'].includes(d.status);
      return true;
    });
  }, [deliveries, statusFilter]);

  // Greeting helper
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const todayFormatted = useMemo(() => {
    return new Date().toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  }, []);

  const formatInr = (num: number) => {
    return num > 0 ? `₹${num.toLocaleString('en-IN')}` : 'Prepaid';
  };

  const getStatusClass = (status: string) => {
    const s = status.toLowerCase();
    if (s.includes('delivered')) return 'bg-[#DDF3E7] text-[#1E8E5A]';
    if (s.includes('transit') || s.includes('picked')) return 'bg-[#E0EAFB] text-[#2563C9]';
    if (s.includes('pending') || s.includes('assigned')) return 'bg-[#FCEFCF] text-[#A66A00]';
    if (s.includes('fail') || s.includes('return')) return 'bg-[#FADFDF] text-[#C23B3B]';
    return 'bg-canvas text-muted';
  };

  const getStatusLabel = (status: string) => {
    const s = status.toLowerCase();
    if (s.includes('delivered')) return 'Delivered';
    if (s.includes('transit') || s.includes('picked')) return 'Out for delivery';
    if (s.includes('pending') || s.includes('assigned')) return 'Awaiting agent';
    if (s.includes('fail') || s.includes('return')) return 'Failed';
    return status;
  };

  return (
    <div className="space-y-5 max-w-[1280px] mx-auto">
      {/* ── 1. Hello / Header Section ── */}
      <section className="relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl px-5 py-5 sm:px-7 sm:py-6 text-white bg-linear-to-br from-brand-500 via-brand-600 to-brand-800 shadow-[0_18px_40px_-18px_rgb(110_79_224/0.65)]">
        {/* decoration */}
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 w-72 h-72 rounded-full bg-white/10" />
        <span aria-hidden="true" className="pointer-events-none absolute right-40 -bottom-24 w-56 h-56 rounded-full bg-white/[0.06]" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_0%,rgb(255_255_255/0.18),transparent_45%)]" />

        <div className="relative">
          <p className="text-[12px] font-semibold text-white/70 uppercase tracking-[0.12em]">{todayFormatted}</p>
          <div className="flex items-center gap-2.5 flex-wrap mt-1.5">
            <h1 className="text-[24px] sm:text-[30px] font-extrabold font-head leading-tight tracking-[-0.03em]">
              {greeting}, {user?.name?.split(' ')[0] || 'Admin'} 👋
            </h1>
            {isGuest && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 ring-1 ring-white/25 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                <Sparkles className="w-3 h-3" />
                Guest demo
              </span>
            )}
          </div>
          <p className="text-[13px] text-white/80 mt-1.5">
            {createdCount > 0 ? (
              <>
                <span className="inline-flex items-center rounded-full bg-amber-300 text-amber-950 font-bold px-2 py-0.5 text-[11px] mr-1.5">
                  {createdCount}
                </span>
                {createdCount === 1 ? 'delivery is' : 'deliveries are'} waiting for an agent
              </>
            ) : (
              'All deliveries are assigned and on schedule'
            )}
          </p>
        </div>

        <div className="relative flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadDashboardData}
            title="Refresh dashboard data"
            aria-label="Refresh dashboard data"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => navigate('/customers/add')}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-white/10 ring-1 ring-white/20 hover:bg-white/20 text-white font-semibold text-[12px] transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add customer</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/deliveries/new')}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-white hover:bg-brand-50 text-brand-700 font-bold text-[12px] transition-colors cursor-pointer shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>New delivery</span>
          </button>
        </div>
      </section>

      {/* In-page Error Banner */}
      {error && (
        <div className="p-3.5 bg-[#FADFDF] border border-[#C23B3B]/30 rounded-xl flex items-center justify-between text-[#C23B3B] text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadDashboardData}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── 2. KPIs Section ── */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-line rounded-2xl p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-muted">Cash to collect</span>
            <span className="w-10 h-10 rounded-xl bg-[#FCEFCF] text-[#A66A00] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[26px] font-extrabold text-ink font-head mt-3 mb-1 tabular-nums tracking-tight leading-none">
            ₹{cashToCollect.toLocaleString('en-IN')}
          </div>
          <div className="text-xs font-medium text-[#A66A00]">
            {unpaidCount} orders pending payment
          </div>
        </div>

        <div className="bg-white border border-line rounded-2xl p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-muted">Collected so far</span>
            <span className="w-10 h-10 rounded-xl bg-[#DDF3E7] text-[#1E8E5A] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[26px] font-extrabold text-ink font-head mt-3 mb-1 tabular-nums tracking-tight leading-none">
            ₹{collectedSoFar.toLocaleString('en-IN')}
          </div>
          <div className="text-xs font-medium text-[#1E8E5A]">
            {paidCount} orders successfully settled
          </div>
        </div>

        <div className="bg-white border border-line rounded-2xl p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-muted">Agents on duty</span>
            <span className="w-10 h-10 rounded-xl bg-[#E0EAFB] text-[#2563C9] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[26px] font-extrabold text-ink font-head mt-3 mb-1 tabular-nums tracking-tight leading-none">
            {activeAgentsCount} <span className="text-sm font-semibold text-muted">of {agents.length}</span>
          </div>
          <div className="text-xs font-medium text-muted">
            {offDutyCount} off duty / inactive
          </div>
        </div>

        <div className="bg-white border border-line rounded-2xl p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-muted">Completion rate</span>
            <span className="w-10 h-10 rounded-xl bg-brand-600/10 text-brand-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[26px] font-extrabold text-ink font-head mt-3 mb-1 tabular-nums tracking-tight leading-none">
            {successRate}%
          </div>
          <div className="text-xs font-medium text-[#1E8E5A]">
            {deliveredCount} of {totalCount} completed
          </div>
        </div>
      </section>

      {/* ── 3. Signature Pipeline ── */}
      <section className="bg-white border border-line rounded-2xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-ink font-head">
              Today’s delivery flow
            </h2>
            <p className="text-xs text-muted">Live pipeline across all order stages</p>
          </div>
          <span className="rounded-full bg-canvas border border-line px-3 py-1 text-xs font-semibold text-ink">
            {totalCount} total orders
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0">
          {/* Stage 1: Created */}
          <div className="lg:pr-5 lg:border-r border-line lg:border-dashed">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted mb-1.5">
              <Package className="w-3.5 h-3.5 text-[#8AA3A0]" />
              <span>Created</span>
            </div>
            <div className="text-2xl font-bold text-ink font-head leading-none tabular-nums">
              {createdCount}
            </div>
            <div className="h-2 rounded-full bg-canvas overflow-hidden mt-2.5">
              <div
                className="h-full rounded-full bg-brand-400 transition-all duration-300 origin-left animate-bar-grow"
                style={{ width: `${Math.round((createdCount / maxStageCount) * 100)}%` }}
              />
            </div>
            <div className="text-xs text-muted mt-2">
              Waiting to be assigned: {createdCount}
            </div>
          </div>

          {/* Stage 2: Assigned */}
          <div className="lg:px-5 lg:border-r border-line lg:border-dashed">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted mb-1.5">
              <Clock className="w-3.5 h-3.5 text-[#A66A00]" />
              <span>Assigned</span>
            </div>
            <div className="text-2xl font-bold text-ink font-head leading-none tabular-nums">
              {assignedCount}
            </div>
            <div className="h-2 rounded-full bg-canvas overflow-hidden mt-2.5">
              <div
                className="h-full rounded-full bg-[#A66A00] transition-all duration-300 origin-left animate-bar-grow"
                style={{ width: `${Math.round((assignedCount / maxStageCount) * 100)}%` }}
              />
            </div>
            <div className="text-xs text-muted mt-2">
              Agent accepted: {assignedCount}
            </div>
          </div>

          {/* Stage 3: Out for delivery */}
          <div className="lg:px-5 lg:border-r border-line lg:border-dashed">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted mb-1.5">
              <Truck className="w-3.5 h-3.5 text-[#2563C9]" />
              <span>Out for delivery</span>
            </div>
            <div className="text-2xl font-bold text-ink font-head leading-none tabular-nums">
              {inTransitCount}
            </div>
            <div className="h-2 rounded-full bg-canvas overflow-hidden mt-2.5">
              <div
                className="h-full rounded-full bg-[#2563C9] transition-all duration-300 origin-left animate-bar-grow"
                style={{ width: `${Math.round((inTransitCount / maxStageCount) * 100)}%` }}
              />
            </div>
            <div className="text-xs text-muted mt-2">
              On the road right now: {inTransitCount}
            </div>
          </div>

          {/* Stage 4: Delivered */}
          <div className="lg:pl-5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted mb-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E8E5A]" />
              <span>Delivered</span>
            </div>
            <div className="text-2xl font-bold text-ink font-head leading-none tabular-nums">
              {deliveredCount}
            </div>
            <div className="h-2 rounded-full bg-canvas overflow-hidden mt-2.5">
              <div
                className="h-full rounded-full bg-[#1E8E5A] transition-all duration-300 origin-left animate-bar-grow"
                style={{ width: `${Math.round((deliveredCount / maxStageCount) * 100)}%` }}
              />
            </div>
            <div className="text-xs text-muted mt-2">{successRate}% completed</div>
          </div>
        </div>
      </section>

      {/* ── 4. Two Columns: Chart & Agents ── */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-4">
        {/* Deliveries this week chart */}
        <div className="bg-white border border-line rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
            <div>
              <h2 className="text-base font-bold text-ink font-head">
                Deliveries this week
              </h2>
              <p className="text-xs text-muted">Completed vs. pending &amp; failed per day</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#1E8E5A]" /> Delivered
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#A66A00]" /> Pending
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#C23B3B]" /> Failed
              </span>
            </div>
          </div>

          <div className="h-[170px] w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barCategoryGap="22%">
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#667085', fontSize: 12 }} />
                <YAxis hide />
                <Tooltip
                  cursor={{ fill: 'rgba(15,42,46,0.03)' }}
                  contentStyle={{
                    backgroundColor: '#6E4FE0',
                    borderRadius: '10px',
                    border: 'none',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="delivered" stackId="a" fill="#1E8E5A" radius={[0, 0, 0, 0]} />
                <Bar dataKey="pending" stackId="a" fill="#A66A00" radius={[0, 0, 0, 0]} />
                <Bar dataKey="failed" stackId="a" fill="#C23B3B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Agents on duty */}
        <div className="bg-white border border-line rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3.5">
            <div>
              <h2 className="text-base font-bold text-ink font-head">
                Agents on duty
              </h2>
              <p className="text-xs text-muted">Stops completed today</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/agents')}
              className="inline-flex items-center gap-0.5 text-[#2563C9] hover:underline font-semibold text-xs cursor-pointer"
            >
              <span>View all</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3 my-auto">
            {displayAgents.length > 0 ? (
              displayAgents.map((ag) => (
                <div key={ag.id} className="grid grid-cols-[auto_1fr_auto] gap-2.5 items-center">
                  <span className="w-8 h-8 rounded-full bg-brand-600/5 text-brand-600 border border-line flex items-center justify-center font-semibold text-xs">
                    {ag.initials}
                  </span>

                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-xs truncate">{ag.name}</div>
                    <div className="h-1.5 rounded-full bg-canvas overflow-hidden mt-1.5">
                      <div
                        className={`h-full rounded-full transition-all duration-300 origin-left animate-bar-grow ${
                          ag.pct < 50 ? 'bg-[#A66A00]' : 'bg-[#1E8E5A]'
                        }`}
                        style={{ width: `${ag.pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="text-xs text-muted text-right whitespace-nowrap tabular-nums">
                    <b className="text-ink">{ag.completed}</b>/{ag.target}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-6 text-xs text-muted">
                No field agents found.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── 5. Recent Deliveries Table ── */}
      <section className="bg-white border border-line rounded-2xl p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3.5">
          <div>
            <h2 className="text-base font-bold text-ink font-head">
              Recent deliveries
            </h2>
            <p className="text-xs text-muted">
              Showing {filteredDeliveries.slice(0, 7).length} of {deliveries.length} latest orders
            </p>
          </div>

          {/* Filter Chips */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all', label: 'All' },
              { id: 'delivered', label: 'Delivered' },
              { id: 'transit', label: 'Out for delivery' },
              { id: 'pending', label: 'Awaiting agent' },
              { id: 'failed', label: 'Failed' },
            ].map((chip) => {
              const isActive = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={`border rounded-full px-3 py-1 text-xs transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-brand-600 text-white border-brand-600 font-medium'
                      : 'border-line text-muted hover:bg-canvas'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[640px] text-left">
            <thead>
              <tr className="border-b border-line text-xs font-medium text-muted">
                <th className="py-2 px-2.5">Order</th>
                <th className="py-2 px-2.5">Customer</th>
                <th className="py-2 px-2.5">Agent</th>
                <th className="py-2 px-2.5">Status</th>
                <th className="py-2 px-2.5 text-right">To collect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-xs text-ink">
              {filteredDeliveries.length > 0 ? (
                filteredDeliveries.slice(0, 7).map((d) => (
                  <tr key={d.id} className="hover:bg-canvas/60 transition-colors">
                    <td className="py-2.5 px-2.5 font-semibold font-mono">
                      <Link
                        to={`/deliveries/${d.id}`}
                        className="hover:text-[#2563C9] transition-colors"
                      >
                        {d.trackingNumber || `DLV-${d.id.slice(-4)}`}
                      </Link>
                    </td>
                    <td className="py-2.5 px-2.5">
                      <div className="font-semibold leading-tight">{d.customerName}</div>
                      <span className="block text-[11px] text-muted truncate max-w-[220px] mt-0.5">
                        {d.deliveryAddress}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5">
                      {d.agentName ? (
                        <span className="text-ink font-medium">{d.agentName}</span>
                      ) : (
                        <span className="text-muted italic">Not assigned</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getStatusClass(
                          d.status
                        )}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {getStatusLabel(d.status)}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-semibold tabular-nums">
                      {formatInr(d.codAmount || d.amount || 0)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted text-xs">
                    No deliveries match. Clear the search or pick another status.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
