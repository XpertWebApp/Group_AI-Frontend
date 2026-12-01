'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, SquarePen, Trash2, Check, X, Plus, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Header } from '@/components/layout/Header';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ModalOverlay } from '@/components/ui/ModalOverlay';
import { Switch } from '@/components/ui/Switch';
import { PrioritySelect, PRIORITY_STYLES } from '@/components/ui/PrioritySelect';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { settingsApi, type SupplierLimit, type SupplierPriority } from '@/lib/api/settings';
import { cn } from '@/lib/utils/cn';

/**
 * Ordered list of priority tiers — used for the dropdown option order
 * and for computing the summary breakdown counts. Kept outside the
 * component so the option list doesn't get re-created on every render.
 */
const PRIORITY_ORDER: SupplierPriority[] = ['HIGH', 'MEDIUM', 'LOW', 'AVOID'];

/**
 * Map a tier enum value to its localised label. `t` is the language
 * bundle from useLanguage — only the supplierLimits slice's four
 * priority* labels are read. Kept as a plain function (not a hook)
 * so the same helper works inside PATCH callbacks and JSX alike.
 */
function tierLabel(
  tier: SupplierPriority,
  t: { supplierLimits: { priorityHigh: string; priorityMedium: string; priorityLow: string; priorityAvoid: string } },
): string {
  switch (tier) {
    case 'HIGH':
      return t.supplierLimits.priorityHigh;
    case 'MEDIUM':
      return t.supplierLimits.priorityMedium;
    case 'LOW':
      return t.supplierLimits.priorityLow;
    case 'AVOID':
      return t.supplierLimits.priorityAvoid;
  }
}

const PAGE_LIMIT = 6;

type SupplierForm = {
  supplierCode: string;
  providerName: string;
  accCode: string;
  maxRooms: number;
};

const EMPTY_FORM: SupplierForm = { supplierCode: '', providerName: '', accCode: '', maxRooms: 9 };

export default function SupplierLimitsPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<SupplierLimit[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Inline row edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<SupplierForm>(EMPTY_FORM);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Add modal
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<SupplierForm>(EMPTY_FORM);
  const [addErrors, setAddErrors] = useState<{ code?: string; name?: string }>({});
  const [savingAdd, setSavingAdd] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<SupplierLimit | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Per-row toggle-in-flight tracking. Keyed by supplier id — allows the
  // toggle for a specific row to render its loading state without
  // disabling the whole table. Also guards against double-clicks.
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  // Same idea for the priority dropdown — one row can be saving while
  // others stay responsive.
  const [priorityUpdatingIds, setPriorityUpdatingIds] = useState<Set<string>>(new Set());

  // Aggregate counts for the summary line + all-disabled / all-AVOID
  // warning banners. Only known after the fetch resolves. Priority
  // distribution added per Neha's 2026-07-17 handover so the summary
  // line can show HIGH/MEDIUM/LOW/AVOID counts alongside enabled/disabled.
  const [countsAll, setCountsAll] = useState<{
    total: number;
    enabled: number;
    disabled: number;
    priorityCounts: Record<SupplierPriority, number>;
  } | null>(null);

  const fetchData = useCallback(async (p: number, q: string) => {
    setLoading(true);
    try {
      const res = await settingsApi.getSupplierLimits({ page: p, limit: PAGE_LIMIT, search: q || undefined });
      setSuppliers(res.data);
      setTotal(res.total);
    } catch {
      // handled by api client
    } finally {
      setLoading(false);
    }
  }, []);

  // Separate fetch for aggregate counts — unfiltered by search, unpaginated,
  // so the "X enabled / Y disabled" summary reflects the WHOLE table state.
  // Cheap (one request, no pagination) and refreshes on toggle so the
  // summary stays in sync without a full page reload.
  const fetchCounts = useCallback(async () => {
    try {
      // High limit so we get everything in one shot. Adjust if the
      // supplier table ever grows past this — currently ~27 rows.
      const res = await settingsApi.getSupplierLimits({ page: 1, limit: 500 });
      const rows = res.data ?? [];
      const enabled = rows.filter((r) => r.groupsAllowed).length;
      const priorityCounts: Record<SupplierPriority, number> = {
        HIGH: 0, MEDIUM: 0, LOW: 0, AVOID: 0,
      };
      for (const r of rows) {
        // Defensive default — BE promises never-null but treat unknown
        // values as MEDIUM (neutral) rather than blowing up the tally.
        const p = (r.priority ?? 'MEDIUM') as SupplierPriority;
        if (p in priorityCounts) priorityCounts[p] += 1;
      }
      setCountsAll({
        total: rows.length,
        enabled,
        disabled: rows.length - enabled,
        priorityCounts,
      });
    } catch {
      // Non-critical — summary just won't render if this fails
    }
  }, []);

  useEffect(() => {
    fetchData(page, search);
  }, [page, search, fetchData]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  const totalPages = Math.ceil(total / PAGE_LIMIT);

  /* ── Inline edit ── */
  const startEdit = (s: SupplierLimit) => {
    setEditingId(s.id);
    setEditForm({
      supplierCode: s.supplierCode,
      providerName: s.providerName,
      accCode: s.accCode ?? '',
      maxRooms: s.maxRooms,
    });
    setEditError('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError('');
  };

  const saveEdit = async (original: SupplierLimit) => {
    if (!editForm.supplierCode.trim()) { setEditError(t.supplierLimits.codeRequired); return; }
    if (!editForm.providerName.trim()) { setEditError(t.supplierLimits.nameRequired); return; }
    setSavingEdit(true);
    try {
      // Target the row by its internal id — supplierCode is not unique.
      const updated = await settingsApi.updateSupplierLimit(original.id, {
        supplierCode: editForm.supplierCode.trim(),
        providerName: editForm.providerName.trim(),
        accCode: editForm.accCode.trim() || null,
        maxRooms: editForm.maxRooms,
      });
      setSuppliers((prev) => prev.map((s) => (s.id === original.id ? { ...s, ...updated } : s)));
      toast.success(t.toasts.settingsSaved);
      setEditingId(null);
    } catch {
      toast.error(t.supplierLimits.saveFailed);
    } finally {
      setSavingEdit(false);
    }
  };

  /* ── Add ── */
  const openAdd = () => {
    setAddForm(EMPTY_FORM);
    setAddErrors({});
    setAddOpen(true);
  };

  const submitAdd = async () => {
    const errors: { code?: string; name?: string } = {};
    if (!addForm.supplierCode.trim()) errors.code = t.supplierLimits.codeRequired;
    if (!addForm.providerName.trim()) errors.name = t.supplierLimits.nameRequired;
    setAddErrors(errors);
    if (errors.code || errors.name) return;

    setSavingAdd(true);
    try {
      await settingsApi.createSupplierLimit({
        supplierCode: addForm.supplierCode.trim(),
        providerName: addForm.providerName.trim(),
        accCode: addForm.accCode.trim() || null,
        maxRooms: addForm.maxRooms,
      });
      toast.success(t.supplierLimits.supplierCreated);
      setAddOpen(false);
      fetchData(page, search);
      fetchCounts();
    } catch {
      // Duplicate codes are allowed (keyed by id), so any failure is generic.
      toast.error(t.supplierLimits.saveFailed);
    } finally {
      setSavingAdd(false);
    }
  };

  /* ── Delete ── */
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await settingsApi.deleteSupplierLimit(deleteTarget.id);
      toast.success(t.supplierLimits.supplierDeleted);
      setDeleteTarget(null);
      // If we just removed the last row on this page, step back a page.
      const nextPage = suppliers.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) setPage(nextPage);
      else fetchData(page, search);
      fetchCounts();
    } catch {
      toast.error(t.supplierLimits.saveFailed);
    } finally {
      setDeleting(false);
    }
  };

  /* ── Toggle enable/disable ── per handover 2026-07-15.
     Optimistic update: flip the row visual immediately, then fire PATCH.
     On failure, revert the local state and toast the error. Aggregate
     counts are refreshed from the network after the mutation resolves
     so the summary line stays honest even under concurrent edits. */
  const toggleSupplier = async (original: SupplierLimit, next: boolean) => {
    if (togglingIds.has(original.id)) return; // guard double-click
    setTogglingIds((prev) => new Set(prev).add(original.id));

    // Optimistic: flip visible state so the switch feels instant.
    setSuppliers((prev) =>
      prev.map((s) => (s.id === original.id ? { ...s, groupsAllowed: next } : s)),
    );
    // Optimistic count adjust — reverted on failure below.
    setCountsAll((c) =>
      c
        ? {
          ...c,
          enabled: c.enabled + (next ? 1 : -1),
          disabled: c.disabled + (next ? -1 : 1),
        }
        : c,
    );

    try {
      const updated = await settingsApi.updateSupplierLimit(original.id, { groupsAllowed: next });
      // Re-apply BE's authoritative row so we don't drift on any field
      // the BE tweaked as a side effect (e.g. updatedAt).
      setSuppliers((prev) => prev.map((s) => (s.id === original.id ? { ...s, ...updated } : s)));
      const toastCopy = next ? t.supplierLimits.supplierEnabled : t.supplierLimits.supplierDisabled;
      toast.success(toastCopy.replace('{name}', original.providerName));
      // Refresh authoritative counts so the summary stays in sync with the DB.
      fetchCounts();
    } catch {
      // Revert on failure.
      setSuppliers((prev) =>
        prev.map((s) => (s.id === original.id ? { ...s, groupsAllowed: original.groupsAllowed } : s)),
      );
      setCountsAll((c) =>
        c
          ? {
            ...c,
            enabled: c.enabled + (next ? -1 : 1),
            disabled: c.disabled + (next ? 1 : -1),
          }
          : c,
      );
      toast.error(t.supplierLimits.supplierToggleFailed.replace('{name}', original.providerName));
    } finally {
      setTogglingIds((prev) => {
        const nextSet = new Set(prev);
        nextSet.delete(original.id);
        return nextSet;
      });
    }
  };

  /* ── Update priority ── per handover 2026-07-17.
     Mirrors toggleSupplier's pattern: optimistic update (chip colour flips
     immediately), PATCH fires, rollback + failure toast on error. Priority
     counts on countsAll are optimistically adjusted so the summary line
     stays in sync during the network round-trip; fetchCounts() re-syncs
     from the authoritative DB after success. */
  const updatePriority = async (original: SupplierLimit, next: SupplierPriority) => {
    if (priorityUpdatingIds.has(original.id)) return;
    if (next === original.priority) return;
    setPriorityUpdatingIds((prev) => new Set(prev).add(original.id));

    // Optimistic row + counts flip.
    setSuppliers((prev) =>
      prev.map((s) => (s.id === original.id ? { ...s, priority: next } : s)),
    );
    setCountsAll((c) => {
      if (!c) return c;
      const pc = { ...c.priorityCounts };
      const oldTier = original.priority;
      pc[oldTier] = Math.max(0, pc[oldTier] - 1);
      pc[next] += 1;
      return { ...c, priorityCounts: pc };
    });

    try {
      const updated = await settingsApi.updateSupplierLimit(original.id, { priority: next });
      setSuppliers((prev) => prev.map((s) => (s.id === original.id ? { ...s, ...updated } : s)));
      // Localised level label — the toast reads better with the human word
      // (High/Medium/Low/Avoid) than the raw enum value.
      const levelLabel = tierLabel(next, t);
      toast.success(
        t.supplierLimits.priorityUpdated
          .replace('{name}', original.providerName)
          .replace('{level}', levelLabel),
      );
      fetchCounts();
    } catch {
      // Revert row + counts.
      setSuppliers((prev) =>
        prev.map((s) => (s.id === original.id ? { ...s, priority: original.priority } : s)),
      );
      setCountsAll((c) => {
        if (!c) return c;
        const pc = { ...c.priorityCounts };
        pc[next] = Math.max(0, pc[next] - 1);
        pc[original.priority] += 1;
        return { ...c, priorityCounts: pc };
      });
      toast.error(t.supplierLimits.priorityUpdateFailed);
    } finally {
      setPriorityUpdatingIds((prev) => {
        const nextSet = new Set(prev);
        nextSet.delete(original.id);
        return nextSet;
      });
    }
  };

  // Compact cell input used during inline edit.
  const cellInputCls =
    'font-montserrat text-[14px] text-[#1D1D1D] focus:outline-none focus:border-sett-primary';
  const cellInputStyle: React.CSSProperties = {
    height: 33, borderRadius: 6, border: '1px solid #E6EAF0', padding: '8px 10px',
  };

  // Doc §"Optional but recommended — filter or badge": zero-enabled warning
  // when every supplier is disabled. Non-blocking banner sits above the table.
  const showAllDisabledWarning = countsAll != null && countsAll.total > 0 && countsAll.enabled === 0;
  // All suppliers in AVOID → doc §6 warning. Non-blocking, sits above the
  // table alongside (or in place of) the all-disabled banner.
  const showAllAvoidWarning =
    countsAll != null && countsAll.total > 0 && countsAll.priorityCounts.AVOID === countsAll.total;

  // Dropdown options built once per render — labels come from i18n so
  // they update on locale switch. Order matches PRIORITY_ORDER.
  const priorityOptions = PRIORITY_ORDER.map((v) => ({
    value: v,
    label: tierLabel(v, t),
  }));

  return (
    <>
      <Header title={t.settings.title} />
      <div className="p-4 md:p-6">
        <div className="flex items-center mb-6" style={{ gap: 14 }}>
          <button
            type="button"
            onClick={() => router.push('/settings')}
            className="flex items-center gap-1.5 font-montserrat text-[14px] font-medium text-sett-text-secondary hover:text-sett-text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.supplierLimits.back}
          </button>
          <span className="text-[#E6EAF0]">|</span>
          <h2 className="font-montserrat font-medium text-[18px] leading-none text-[#1D1D1D]">
            {t.supplierLimits.title}
          </h2>
        </div>

        {/* Limit Enforcement Banner */}
        <div
          className="flex items-start gap-2 p-5 mb-6"
          style={{ borderRadius: 14, border: '1px solid #FAAEB2', background: '#F9E5E7' }}
        >
          <div className="flex flex-col" style={{ gap: 8 }}>
            <span className="font-montserrat font-semibold text-[14px] leading-none" style={{ color: '#FB2C36' }}>
              {t.supplierLimits.limitEnforcement}
            </span>
            <span className="font-montserrat font-normal text-[14px] leading-none" style={{ color: '#FB2C36' }}>
              {t.supplierLimits.limitEnforcementDesc}
            </span>
          </div>
        </div>

        {/* All-disabled warning — only renders when count of enabled === 0.
            Amber/critical tone so admin notices the "future searches will
            return nothing" implication before it bites. */}
        {showAllDisabledWarning && (
          <div
            className="flex items-start gap-2.5 p-4 mb-6 animate-sidebar-fade-up"
            style={{ borderRadius: 14, border: '1px solid #F5C77B', background: '#FEF4E6' }}
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 text-[#B45309] shrink-0" aria-hidden />
            <span className="font-montserrat font-medium text-[14px] leading-snug text-[#92400E]">
              {t.supplierLimits.allDisabledWarning}
            </span>
          </div>
        )}

        {/* All-AVOID warning — every supplier is set to the last-resort
            tier. Not blocking (per doc §6), just informational: allocator
            still runs and picks from AVOID, but admin should know. */}
        {showAllAvoidWarning && !showAllDisabledWarning && (
          <div
            className="flex items-start gap-2.5 p-4 mb-6 animate-sidebar-fade-up"
            style={{ borderRadius: 14, border: '1px solid #F5C77B', background: '#FEF4E6' }}
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 text-[#B45309] shrink-0" aria-hidden />
            <span className="font-montserrat font-medium text-[14px] leading-snug text-[#92400E]">
              {t.supplierLimits.allAvoidWarning}
            </span>
          </div>
        )}

        <div className="rounded-[14px] bg-white" style={{ border: '1px solid #E6EAF0' }}>
          {/* Header + Search + Add */}
          <div className="p-5">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div className="flex items-start" style={{ gap: 12 }}>
                <div className="shrink-0" style={{ width: 4, height: 43, borderRadius: 9999, background: '#AAC737' }} />
                <div className="flex flex-col" style={{ gap: 4 }}>
                  <h3 className="font-montserrat font-semibold text-[18px] leading-none text-[#1D1D1D]">
                    {t.supplierLimits.title}
                  </h3>
                  <p className="font-montserrat font-normal text-[14px] leading-none" style={{ color: '#4A4A4A' }}>
                    {t.supplierLimits.description}
                  </p>
                </div>
              </div>
              <Button variant="primary" size="sm" onClick={openAdd} className="shrink-0 gap-1.5">
                <Plus className="w-4 h-4" />
                {t.supplierLimits.addSupplier}
              </Button>
            </div>
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-[14px] h-[14px] text-sett-text-secondary pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  placeholder={t.supplierLimits.searchPlaceholder}
                  className="w-full h-[41px] pl-10 pr-3 rounded-[14px] border border-sett-border bg-white font-montserrat text-[14px] font-normal text-sett-text-primary placeholder:text-sett-text-accent focus:outline-none focus:border-sett-primary focus:shadow-input-focus transition-[border-color,box-shadow] duration-150"
                />
              </div>
              {/* Summary block — enabled/disabled + priority distribution.
                  Two lines stacked so the widths don't have to compete
                  for the same header row on narrow viewports. Both are
                  aria-live so screen readers announce updates after
                  toggle / priority PATCHes. Priority breakdown per
                  Neha's 2026-07-17 handover §3.4. */}
              {countsAll && (
                <div className="flex flex-col items-end gap-0.5 shrink-0">
                  <span
                    className="font-montserrat text-[13px] text-sett-text-secondary whitespace-nowrap"
                    aria-live="polite"
                  >
                    {t.supplierLimits.summary
                      .replace('{total}', String(countsAll.total))
                      .replace('{enabled}', String(countsAll.enabled))
                      .replace('{disabled}', String(countsAll.disabled))}
                  </span>
                  <span
                    className="font-montserrat text-[12px] text-sett-text-accent whitespace-nowrap tabular-nums"
                    aria-live="polite"
                  >
                    {t.supplierLimits.priorityBreakdown
                      .replace('{high}', String(countsAll.priorityCounts.HIGH))
                      .replace('{medium}', String(countsAll.priorityCounts.MEDIUM))
                      .replace('{low}', String(countsAll.priorityCounts.LOW))
                      .replace('{avoid}', String(countsAll.priorityCounts.AVOID))}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ borderTop: '1px solid #E6EAF0', borderBottom: '1px solid #E6EAF0' }}>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>Number</th>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.status}</th>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.supplierCode}</th>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.providerName}</th>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.accCode}</th>
                  {/* Renamed from "No of Rooms" and merged with the old
                      MAX PER BOOKING column — both were reading from the
                      same `maxRooms` field, so one was pure duplicate.
                      Now a single "Max Rooms" column that matches the
                      backend's field name. */}
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.maxRooms}</th>
                  {/* Priority column — hover-tip explains the allocator rule
                      so admins understand why the field matters. */}
                  <th
                    className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3] cursor-help"
                    style={{ height: 57 }}
                    title={t.supplierLimits.priorityHeaderTooltip}
                  >
                    {t.supplierLimits.priority}
                  </th>
                  <th className="text-right px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.actions}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12">
                      <span className="inline-block w-5 h-5 border-2 border-sett-primary border-t-transparent rounded-full animate-spin" />
                    </td>
                  </tr>
                ) : suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 font-montserrat text-[14px] text-sett-text-secondary">
                      {t.supplierLimits.noSuppliers}
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s, idx) => {
                    const isEditing = editingId === s.id;
                    const isDisabled = !s.groupsAllowed;
                    const isToggling = togglingIds.has(s.id);
                    // Disabled-row visual: muted background AND muted text
                    // per handover §"Row visual state when disabled". Keep
                    // edit/delete + toggle interactive; only the room-count
                    // inputs get disabled since they're irrelevant when the
                    // supplier isn't in play. Row-level opacity intentionally
                    // avoided — that would fade the toggle too and hide the
                    // one control that lets admin re-enable.
                    const rowMutedBg = isDisabled && !isEditing;
                    const rowMutedText = isDisabled && !isEditing;
                    return (
                      <tr
                        key={s.id}
                        className={cn(
                          'transition-colors align-top',
                          rowMutedBg ? 'bg-[#F5F5F5] hover:bg-[#EFEFEF]' : 'bg-white hover:bg-[#F7F7F7]',
                        )}
                        style={{ borderBottom: '1px solid #E6EAF0' }}
                      >
                        <td className={cn(
                          'px-5 py-5 font-montserrat text-[14px] font-normal leading-none uppercase',
                          rowMutedText ? 'text-[#8A8A8A]' : 'text-[#1D1D1D]',
                        )}>
                          {(page - 1) * PAGE_LIMIT + idx + 1}
                        </td>

                        {/* Status toggle — primary action for enable/disable.
                            Aria label describes the CLICK action, not the
                            current state (screen-reader convention). */}
                        <td className="px-5 py-4">
                          <Switch
                            checked={s.groupsAllowed}
                            onChange={(next) => toggleSupplier(s, next)}
                            loading={isToggling}
                            disabled={isEditing}
                            ariaLabel={(s.groupsAllowed
                              ? t.supplierLimits.ariaDisable
                              : t.supplierLimits.ariaEnable
                            ).replace('{name}', s.providerName)}
                          />
                        </td>

                        {/* Supplier Code */}
                        <td className={cn(
                          'px-5 py-4 font-montserrat text-[14px] font-normal',
                          rowMutedText ? 'text-[#8A8A8A]' : 'text-[#1D1D1D]',
                        )}>
                          {isEditing ? (
                            <input
                              value={editForm.supplierCode}
                              onChange={(e) => setEditForm((f) => ({ ...f, supplierCode: e.target.value }))}
                              className={cellInputCls}
                              style={{ ...cellInputStyle, width: 120 }}
                            />
                          ) : s.supplierCode}
                        </td>

                        {/* Provider Name */}
                        <td className={cn(
                          'px-5 py-4 font-montserrat text-[14px] font-medium',
                          rowMutedText ? 'text-[#8A8A8A]' : 'text-[#1D1D1D]',
                        )}>
                          {isEditing ? (
                            <input
                              value={editForm.providerName}
                              onChange={(e) => setEditForm((f) => ({ ...f, providerName: e.target.value }))}
                              className={cellInputCls}
                              style={{ ...cellInputStyle, width: 180 }}
                            />
                          ) : s.providerName}
                        </td>

                        {/* ACC Code */}
                        <td className={cn(
                          'px-5 py-4 font-montserrat text-[14px] font-normal',
                          rowMutedText ? 'text-[#8A8A8A]' : 'text-[#1D1D1D]',
                        )}>
                          {isEditing ? (
                            <input
                              value={editForm.accCode}
                              onChange={(e) => setEditForm((f) => ({ ...f, accCode: e.target.value }))}
                              className={cellInputCls}
                              style={{ ...cellInputStyle, width: 130 }}
                            />
                          ) : (s.accCode || '—')}
                        </td>

                        {/* Max Rooms — the supplier's per-booking cap. Input
                            enabled during Edit even for disabled rows so
                            admin can prep a new limit before re-enabling
                            (per handover). Value of 0 is a BE sentinel
                            meaning "unlimited" (see Neha's handover
                            note on HPG) — displayed as ∞ in read-mode
                            with a tooltip so admins don't misread it as
                            "zero rooms allowed". */}
                        <td className="px-5 py-4">
                          {isEditing ? (
                            <input
                              type="number"
                              min={0}
                              value={editForm.maxRooms}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                setEditForm((f) => ({ ...f, maxRooms: isNaN(val) || val < 0 ? 0 : val }));
                              }}
                              className={cn(cellInputCls, 'text-center')}
                              style={{ ...cellInputStyle, width: 80 }}
                            />
                          ) : (
                            <div
                              className={cn(
                                'flex items-center justify-center font-montserrat text-[14px] tabular-nums',
                                rowMutedText ? 'text-[#8A8A8A] bg-[#EFEFEF]' : 'text-[#1D1D1D] bg-[#F7F7F7]',
                                s.maxRooms === 0 && 'cursor-help',
                              )}
                              style={{ width: 80, height: 33, borderRadius: 6, padding: '8px 10px' }}
                              aria-disabled={isDisabled}
                              title={s.maxRooms === 0 ? t.supplierLimits.maxRoomsUnlimitedTooltip : undefined}
                              aria-label={s.maxRooms === 0 ? t.supplierLimits.maxRoomsUnlimitedTooltip : undefined}
                            >
                              {s.maxRooms === 0 ? (
                                <span className="text-[18px] leading-none">∞</span>
                              ) : (
                                s.maxRooms
                              )}
                            </div>
                          )}
                        </td>

                        {/* Priority dropdown — colour-coded chip that IS
                            the trigger. Immediate PATCH on change,
                            optimistic + rollback per updatePriority.
                            Disabled while inline-editing so admin
                            focuses on one form of change at a time. */}
                        <td className="px-5 py-4">
                          <PrioritySelect
                            value={s.priority}
                            options={priorityOptions}
                            onChange={(next) => updatePriority(s, next)}
                            ariaLabel={t.supplierLimits.priorityAriaLabel.replace('{name}', s.providerName)}
                            loading={priorityUpdatingIds.has(s.id)}
                            disabled={isEditing}
                          />
                        </td>

                        {/* Actions — edit + delete. Both stay enabled
                            when the row is disabled so admin can update
                            settings or permanently remove without a
                            re-enable dance. */}
                        <td className="px-5 py-4">
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center justify-end gap-2">
                              {isEditing ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => saveEdit(s)}
                                    disabled={savingEdit}
                                    title={t.supplierLimits.save}
                                    className="text-sett-primary hover:text-sett-green-dark transition-colors disabled:opacity-50"
                                  >
                                    <Check className="w-[18px] h-[18px]" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={cancelEdit}
                                    disabled={savingEdit}
                                    title={t.supplierLimits.cancel}
                                    className="text-sett-text-secondary hover:text-sett-destructive transition-colors disabled:opacity-50"
                                  >
                                    <X className="w-[18px] h-[18px]" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEdit(s)}
                                    title={t.supplierLimits.editSupplier}
                                    className="text-sett-primary hover:text-sett-primary/70 transition-colors"
                                  >
                                    <SquarePen className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(s)}
                                    title={t.supplierLimits.delete}
                                    className="text-sett-text-secondary hover:text-sett-destructive transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                            {isEditing && editError && (
                              <span className="font-montserrat text-[11px] text-sett-destructive text-right max-w-[160px]">
                                {editError}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-5 py-4" style={{ borderTop: '1px solid #E6EAF0' }}>
              <span className="font-montserrat text-[13px] text-[#A3A3A3]">
                Showing {(page - 1) * PAGE_LIMIT + 1}-{Math.min(page * PAGE_LIMIT, total)} of {total} requests
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-2.5 h-8 rounded-lg font-montserrat text-[14px] font-medium text-[#A3A3A3] disabled:opacity-40"
                >
                  Prev
                </button>
                {(() => {
                  const pages: (number | string)[] = [];
                  for (let i = 1; i <= totalPages; i++) {
                    if (i <= 3 || i === totalPages || Math.abs(i - page) <= 1) {
                      pages.push(i);
                    } else if (pages[pages.length - 1] !== '...') {
                      pages.push('...');
                    }
                  }
                  return pages.map((p, idx) =>
                    p === '...' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-[#E6EAF0] bg-white font-montserrat text-[14px] font-medium text-[#A3A3A3]"
                      >
                        ...
                      </span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPage(p as number)}
                        className={`w-8 h-8 rounded-lg font-montserrat text-[14px] ${
                          p === page
                            ? 'bg-sett-primary text-white font-bold'
                            : 'bg-white border border-[#E6EAF0] text-[#A3A3A3] font-medium hover:bg-[#F7F7F7]'
                        }`}
                      >
                        {p}
                      </button>
                    )
                  );
                })()}
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="px-2.5 h-8 rounded-lg border border-[#E6EAF0] bg-white font-montserrat text-[14px] font-medium text-[#A3A3A3] disabled:opacity-40 hover:bg-[#F7F7F7]"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Add Supplier modal ── */}
      <ModalOverlay open={addOpen} onClose={() => !savingAdd && setAddOpen(false)}>
        <div
          className="bg-white w-[440px] max-w-[92vw] rounded-[14px] overflow-hidden"
          style={{ border: '1px solid #E6EAF0', boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid #E6EAF0' }}>
            <h3 className="font-montserrat font-bold text-[16px] text-sett-navy">{t.supplierLimits.newSupplier}</h3>
            <button type="button" onClick={() => !savingAdd && setAddOpen(false)} className="p-1 text-sett-grey hover:text-sett-navy transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-5 flex flex-col gap-3">
            <Input
              label={`${t.supplierLimits.supplierCode} *`}
              value={addForm.supplierCode}
              onChange={(e) => setAddForm((f) => ({ ...f, supplierCode: e.target.value }))}
              placeholder={t.supplierLimits.supplierCodePlaceholder}
              error={addErrors.code}
            />
            <Input
              label={`${t.supplierLimits.providerName} *`}
              value={addForm.providerName}
              onChange={(e) => setAddForm((f) => ({ ...f, providerName: e.target.value }))}
              placeholder={t.supplierLimits.providerNamePlaceholder}
              error={addErrors.name}
            />
            <Input
              label={t.supplierLimits.accCode}
              value={addForm.accCode}
              onChange={(e) => setAddForm((f) => ({ ...f, accCode: e.target.value }))}
              placeholder={t.supplierLimits.accCodePlaceholder}
            />
            <Input
              label="No of Rooms"
              type="number"
              min={0}
              value={String(addForm.maxRooms)}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                setAddForm((f) => ({ ...f, maxRooms: isNaN(val) || val < 0 ? 0 : val }));
              }}
            />
          </div>
          <div className="flex items-center justify-end gap-3 px-5 py-4" style={{ borderTop: '1px solid #E6EAF0' }}>
            <Button variant="secondary" size="sm" onClick={() => setAddOpen(false)} disabled={savingAdd}>
              {t.supplierLimits.cancel}
            </Button>
            <Button variant="primary" size="sm" onClick={submitAdd} disabled={savingAdd}>
              {savingAdd ? t.supplierLimits.saving : t.supplierLimits.create}
            </Button>
          </div>
        </div>
      </ModalOverlay>

      {/* ── Delete confirm — reframed per handover §"Delete stays — but
          reframe it in the confirmation dialog". Emphasises that this
          is permanent + points admin to the toggle for temporary hides. */}
      <ModalOverlay open={!!deleteTarget} onClose={() => !deleting && setDeleteTarget(null)}>
        <div
          className="bg-white w-[460px] max-w-[92vw] rounded-[14px] overflow-hidden"
          style={{ border: '1px solid #E6EAF0', boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4" style={{ borderBottom: '1px solid #E6EAF0' }}>
            <h3 className="font-montserrat font-bold text-[16px] text-sett-navy">
              {t.supplierLimits.deleteTitle.replace('{name}', deleteTarget?.providerName ?? '')}
            </h3>
          </div>
          <div className="p-5 space-y-3">
            {/* Primary consequence — what "permanent" means in concrete terms. */}
            <p className="font-montserrat text-[14px] text-sett-text-secondary leading-relaxed">
              {t.supplierLimits.deleteMessage}
            </p>
            {/* Alternative-path callout — muted background so it reads as
                a helpful nudge, not another warning. Points admin to the
                toggle for the "temporary hide" case. */}
            <div
              className="p-3 rounded-[10px]"
              style={{ background: '#F7F7F7', border: '1px solid #E6EAF0' }}
            >
              <p className="font-montserrat text-[13px] leading-snug text-sett-text-secondary">
                {t.supplierLimits.deleteTemporaryHint}
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 px-5 py-4" style={{ borderTop: '1px solid #E6EAF0' }}>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              {t.supplierLimits.cancel}
            </Button>
            <Button variant="destructive" size="sm" onClick={confirmDelete} disabled={deleting}>
              {deleting ? t.supplierLimits.saving : t.supplierLimits.deletePermanent}
            </Button>
          </div>
        </div>
      </ModalOverlay>
    </>
  );
}
