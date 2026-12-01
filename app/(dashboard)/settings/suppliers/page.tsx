'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, SquarePen, Check, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Header } from '@/components/layout/Header';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { settingsApi, type SupplierLimit } from '@/lib/api/settings';
import { cn } from '@/lib/utils/cn';

const PAGE_LIMIT = 6;

export default function SupplierLimitsPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<SupplierLimit[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Draft values while a row is in edit mode (Supplier Code, Provider Name, ACC Code, No of Rooms).
  const [editDraft, setEditDraft] = useState<{
    supplierCode: string;
    providerName: string;
    accCode: string;
    maxRooms: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);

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

  const startEdit = (supplier: SupplierLimit) => {
    setEditingId(supplier.id);
    setEditDraft({
      supplierCode: supplier.supplierCode,
      providerName: supplier.providerName,
      accCode: supplier.accCode ?? '',
      maxRooms: supplier.maxRooms,
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
  };

  const saveEdit = async (supplier: SupplierLimit) => {
    if (!editDraft || saving) return;

    // Build a payload of only the fields that actually changed.
    const payload: {
      supplierCode?: string;
      providerName?: string;
      accCode?: string | null;
      maxRooms?: number;
    } = {};
    const newCode = editDraft.supplierCode.trim();
    const newName = editDraft.providerName.trim();
    const newAcc = editDraft.accCode.trim();

    if (!newCode) { toast.error(t.supplierLimits.supplierCode + ' *'); return; }
    if (!newName) { toast.error(t.supplierLimits.providerName + ' *'); return; }

    if (newCode !== supplier.supplierCode) payload.supplierCode = newCode;
    if (newName !== supplier.providerName) payload.providerName = newName;
    if (newAcc !== (supplier.accCode ?? '')) payload.accCode = newAcc || null;
    if (editDraft.maxRooms !== supplier.maxRooms) payload.maxRooms = editDraft.maxRooms;

    if (Object.keys(payload).length === 0) { cancelEdit(); return; }

    setSaving(true);
    try {
      await settingsApi.updateSupplierLimit(supplier.supplierCode, payload);
      toast.success(t.toasts.settingsSaved);
      cancelEdit();
      // Refetch so a renamed supplier_code (the row key) is reflected correctly.
      fetchData(page, search);
    } catch {
      // handled by api client
    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.ceil(total / PAGE_LIMIT);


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
          {/* Header + Search */}
          <div className="p-5">
            <div className="flex items-start mb-5" style={{ gap: 12 }}>
              {/* Green accent line */}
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
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-[14px] h-[14px] text-sett-text-secondary pointer-events-none" />
              {/* Brand-spec §5.5 styling — matches the shared Input but
                  with a left-padding bump to clear the search icon. */}
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search by supplier code, provider name, or ACC code..."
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
                  <th className="text-left px-5 font-montserrat text-[14px] font-semibold leading-none uppercase text-[#A3A3A3]" style={{ height: 57 }}>Max Per Booking</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-12">
                      <span className="inline-block w-5 h-5 border-2 border-sett-primary border-t-transparent rounded-full animate-spin" />
                    </td>
                  </tr>
                ) : suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-12 font-montserrat text-[14px] text-sett-text-secondary">
                      {t.supplierLimits.noSuppliers}
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s, idx) => (
                    <tr
                      key={s.id}
                      className={cn(
                        'bg-white hover:bg-[#F7F7F7] transition-colors',
                        !s.groupsAllowed && 'opacity-60'
                      )}
                      style={{ height: 80, borderBottom: '1px solid #E6EAF0' }}
                    >
                      <td className="px-5 font-montserrat text-[14px] font-normal leading-none uppercase text-[#1D1D1D]">
                        {(page - 1) * PAGE_LIMIT + idx + 1}
                      </td>
                      {/* Supplier Code — editable in edit mode */}
                      <td className="px-5 font-montserrat text-[14px] font-normal leading-none text-[#1D1D1D]">
                        {editingId === s.id && editDraft ? (
                          <input
                            type="text"
                            value={editDraft.supplierCode}
                            onChange={(e) => setEditDraft((d) => (d ? { ...d, supplierCode: e.target.value } : d))}
                            className="font-montserrat text-[14px] text-[#1D1D1D] focus:outline-none focus:border-sett-primary"
                            style={{ width: 120, height: 33, borderRadius: 6, border: '1px solid #E6EAF0', padding: '8px 10px' }}
                          />
                        ) : (
                          s.supplierCode
                        )}
                      </td>
                      {/* Provider Name — editable in edit mode */}
                      <td className="px-5 font-montserrat text-[14px] font-medium leading-none text-[#1D1D1D]">
                        {editingId === s.id && editDraft ? (
                          <input
                            type="text"
                            value={editDraft.providerName}
                            onChange={(e) => setEditDraft((d) => (d ? { ...d, providerName: e.target.value } : d))}
                            className="font-montserrat text-[14px] text-[#1D1D1D] focus:outline-none focus:border-sett-primary"
                            style={{ width: 180, height: 33, borderRadius: 6, border: '1px solid #E6EAF0', padding: '8px 10px' }}
                          />
                        ) : (
                          s.providerName
                        )}
                      </td>
                      {/* ACC Code — editable in edit mode */}
                      <td className="px-5 font-montserrat text-[14px] font-normal leading-none text-[#1D1D1D]">
                        {editingId === s.id && editDraft ? (
                          <input
                            type="text"
                            value={editDraft.accCode}
                            onChange={(e) => setEditDraft((d) => (d ? { ...d, accCode: e.target.value } : d))}
                            className="font-montserrat text-[14px] text-[#1D1D1D] focus:outline-none focus:border-sett-primary"
                            style={{ width: 120, height: 33, borderRadius: 6, border: '1px solid #E6EAF0', padding: '8px 10px' }}
                          />
                        ) : (
                          s.accCode || '—'
                        )}
                      </td>
                      {/* No of Rooms — editable + Save/Cancel */}
                      <td className="px-5">
                        <div className="flex items-center gap-2">
                          {editingId === s.id && editDraft ? (
                            <>
                              <input
                                type="number"
                                min={0}
                                value={editDraft.maxRooms}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  setEditDraft((d) => (d ? { ...d, maxRooms: isNaN(val) ? 0 : Math.max(0, val) } : d));
                                }}
                                autoFocus
                                className="font-montserrat text-[14px] text-[#1D1D1D] text-center focus:outline-none focus:border-sett-primary"
                                style={{ width: 80, height: 33, borderRadius: 6, border: '1px solid #E6EAF0', padding: '8px 10px' }}
                              />
                              <button
                                type="button"
                                onClick={() => saveEdit(s)}
                                disabled={saving}
                                title="Save"
                                className="text-sett-primary hover:text-sett-primary/70 transition-colors disabled:opacity-40"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                disabled={saving}
                                title="Cancel"
                                className="text-sett-text-accent hover:text-sett-text-primary transition-colors disabled:opacity-40"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <div
                                className="flex items-center justify-center font-montserrat text-[14px] text-[#1D1D1D]"
                                style={{ width: 80, height: 33, borderRadius: 6, background: '#F7F7F7', paddingTop: 8, paddingBottom: 8, paddingLeft: 10, paddingRight: 10 }}
                              >
                                {s.maxRooms}
                              </div>
                              <button
                                type="button"
                                onClick={() => startEdit(s)}
                                className="text-sett-primary hover:text-sett-primary/70 transition-colors"
                              >
                                <SquarePen className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-5">
                        <div
                          className="flex items-center justify-center font-montserrat text-[14px] text-[#1D1D1D]"
                          style={{ width: 80, height: 33, borderRadius: 6, background: '#F7F7F7', paddingTop: 8, paddingBottom: 8, paddingLeft: 10, paddingRight: 10 }}
                        >
                          {s.maxRooms}
                        </div>
                      </td>
                    </tr>
                  ))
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
    </>
  );
}
