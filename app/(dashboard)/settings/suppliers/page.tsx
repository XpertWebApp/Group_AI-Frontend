'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, SquarePen, Trash2, Check, X, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { Header } from '@/components/layout/Header';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ModalOverlay } from '@/components/ui/ModalOverlay';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { settingsApi, type SupplierLimit } from '@/lib/api/settings';
import { cn } from '@/lib/utils/cn';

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

  useEffect(() => {
    fetchData(page, search);
  }, [page, search, fetchData]);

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
    } catch {
      toast.error(t.supplierLimits.saveFailed);
    } finally {
      setDeleting(false);
    }
  };

  // Compact cell input used during inline edit.
  const cellInputCls =
    'font-montserrat text-[14px] text-[#1D1D1D] focus:outline-none focus:border-sett-primary';
  const cellInputStyle: React.CSSProperties = {
    height: 33, borderRadius: 6, border: '1px solid #E6EAF0', padding: '8px 10px',
  };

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
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-[14px] h-[14px] text-sett-text-secondary pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder={t.supplierLimits.searchPlaceholder}
                className="w-full h-[41px] pl-10 pr-3 rounded-[14px] border border-sett-border bg-white font-montserrat text-[14px] font-normal text-sett-text-primary placeholder:text-sett-text-accent focus:outline-none focus:border-sett-primary focus:shadow-input-focus transition-[border-color,box-shadow] duration-150"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ borderTop: '1px solid #E6EAF0', borderBottom: '1px solid #E6EAF0' }}>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>Number</th>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.supplierCode}</th>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.providerName}</th>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.accCode}</th>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>No of Rooms</th>
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.maxPerBooking}</th>
                  <th className="text-right px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>{t.supplierLimits.actions}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12">
                      <span className="inline-block w-5 h-5 border-2 border-sett-primary border-t-transparent rounded-full animate-spin" />
                    </td>
                  </tr>
                ) : suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 font-montserrat text-[14px] text-sett-text-secondary">
                      {t.supplierLimits.noSuppliers}
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s, idx) => {
                    const isEditing = editingId === s.id;
                    return (
                      <tr
                        key={s.id}
                        className={cn(
                          'bg-white hover:bg-[#F7F7F7] transition-colors align-top',
                          !s.groupsAllowed && !isEditing && 'opacity-60'
                        )}
                        style={{ borderBottom: '1px solid #E6EAF0' }}
                      >
                        <td className="px-5 py-5 font-montserrat text-[14px] font-normal leading-none uppercase text-[#1D1D1D]">
                          {(page - 1) * PAGE_LIMIT + idx + 1}
                        </td>

                        {/* Supplier Code */}
                        <td className="px-5 py-4 font-montserrat text-[14px] font-normal text-[#1D1D1D]">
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
                        <td className="px-5 py-4 font-montserrat text-[14px] font-medium text-[#1D1D1D]">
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
                        <td className="px-5 py-4 font-montserrat text-[14px] font-normal text-[#1D1D1D]">
                          {isEditing ? (
                            <input
                              value={editForm.accCode}
                              onChange={(e) => setEditForm((f) => ({ ...f, accCode: e.target.value }))}
                              className={cellInputCls}
                              style={{ ...cellInputStyle, width: 130 }}
                            />
                          ) : (s.accCode || '—')}
                        </td>

                        {/* No of Rooms */}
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
                              className="flex items-center justify-center font-montserrat text-[14px] text-[#1D1D1D]"
                              style={{ width: 80, height: 33, borderRadius: 6, background: '#F7F7F7', padding: '8px 10px' }}
                            >
                              {s.maxRooms}
                            </div>
                          )}
                        </td>

                        {/* Max Per Booking (mirrors room cap) */}
                        <td className="px-5 py-4">
                          <div
                            className="flex items-center justify-center font-montserrat text-[14px] text-[#1D1D1D]"
                            style={{ width: 80, height: 33, borderRadius: 6, background: '#F7F7F7', padding: '8px 10px' }}
                          >
                            {isEditing ? editForm.maxRooms : s.maxRooms}
                          </div>
                        </td>

                        {/* Actions */}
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

      {/* ── Delete confirm ── */}
      <ModalOverlay open={!!deleteTarget} onClose={() => !deleting && setDeleteTarget(null)}>
        <div
          className="bg-white w-[420px] max-w-[92vw] rounded-[14px] overflow-hidden"
          style={{ border: '1px solid #E6EAF0', boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4" style={{ borderBottom: '1px solid #E6EAF0' }}>
            <h3 className="font-montserrat font-bold text-[16px] text-sett-navy">{t.supplierLimits.deleteTitle}</h3>
          </div>
          <div className="p-5">
            <p className="font-montserrat text-[14px] text-sett-text-secondary leading-relaxed">
              {t.supplierLimits.deleteMessage
                .replace('{name}', deleteTarget?.providerName ?? '')
                .replace('{code}', deleteTarget?.supplierCode ?? '')}
            </p>
          </div>
          <div className="flex items-center justify-end gap-3 px-5 py-4" style={{ borderTop: '1px solid #E6EAF0' }}>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              {t.supplierLimits.cancel}
            </Button>
            <Button variant="destructive" size="sm" onClick={confirmDelete} disabled={deleting}>
              {deleting ? t.supplierLimits.saving : t.supplierLimits.delete}
            </Button>
          </div>
        </div>
      </ModalOverlay>
    </>
  );
}
