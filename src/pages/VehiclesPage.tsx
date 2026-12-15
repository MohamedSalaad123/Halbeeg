import { Edit3, Eye, Plus, Printer, Search, Trash2, Truck, User, X } from 'lucide-react';
import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PhotoUploadField } from '../components/PhotoUploadField';
import type { FeedbackMessage } from '../components/ToastBanner';
import { ToastBanner } from '../components/ToastBanner';
import { useLanguage } from '../i18n';
import { apiFetch, formatUSD, getTodayDate } from '../lib/api';
import { isSafePhotoSrc } from '../lib/imageUpload';
import type { Vehicle, VehicleOwnership, VehicleStatus } from '../types';

const VEHICLE_TYPE_OPTIONS = [
  { value: 'Dump Truck', key: 'vt_dump' as const },
  { value: 'Flatbed Truck', key: 'vt_flatbed' as const },
  { value: 'Box Truck', key: 'vt_box' as const },
  { value: 'Semi-Trailer', key: 'vt_semi' as const },
  { value: 'Cargo Van', key: 'vt_van' as const },
  { value: 'Tanker Truck', key: 'vt_tanker' as const },
  { value: 'Pickup Cargo', key: 'vt_pickup' as const },
  { value: 'Other', key: 'vt_other' as const },
];

interface VehicleFormState {
  name: string;
  plate_number: string;
  vehicle_type: string;
  driver_name: string;
  driver_phone: string;
  driver_id_number: string;
  ownership: VehicleOwnership;
  daily_rental_amount: string;
  status: VehicleStatus;
  vehicle_photo: string;
  driver_photo: string;
  driver_id_photo: string;
}

const EMPTY_FORM: VehicleFormState = {
  name: '',
  plate_number: '',
  vehicle_type: 'Dump Truck',
  driver_name: '',
  driver_phone: '',
  driver_id_number: '',
  ownership: 'company',
  daily_rental_amount: '',
  status: 'Active',
  vehicle_photo: '',
  driver_photo: '',
  driver_id_photo: '',
};

export function VehiclesPage() {
  const { t, statusLabel, ownershipLabel } = useLanguage();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const [search, setSearch] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState<'all' | VehicleOwnership>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | VehicleStatus>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [viewingVehicle, setViewingVehicle] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<VehicleFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [deleting, setDeleting] = useState(false);

  const translateVehicleType = (vt: string) => {
    const found = VEHICLE_TYPE_OPTIONS.find((o) => o.value === vt);
    return found ? t(found.key) : vt;
  };

  const loadVehicles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ vehicles: Vehicle[] }>('/api/vehicles');
      setVehicles(res.vehicles);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : t('loading'),
      });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadVehicles();
  }, [loadVehicles]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (ownershipFilter !== 'all' && v.ownership !== ownershipFilter) return false;
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.plate_number.toLowerCase().includes(q) ||
        v.driver_name.toLowerCase().includes(q) ||
        (v.driver_id_number?.toLowerCase().includes(q) ?? false) ||
        v.vehicle_type.toLowerCase().includes(q)
      );
    });
  }, [vehicles, search, ownershipFilter, statusFilter]);

  const openAddModal = () => {
    setEditingVehicle(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (v: Vehicle) => {
    setEditingVehicle(v);
    setForm({
      name: v.name,
      plate_number: v.plate_number,
      vehicle_type: v.vehicle_type,
      driver_name: v.driver_name,
      driver_phone: v.driver_phone,
      driver_id_number: v.driver_id_number || '',
      ownership: v.ownership,
      daily_rental_amount: v.ownership === 'rented' ? String(v.daily_rental_amount) : '',
      status: v.status,
      vehicle_photo: v.vehicle_photo || '',
      driver_photo: v.driver_photo || '',
      driver_id_photo: v.driver_id_photo || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (
      !form.name.trim() ||
      !form.plate_number.trim() ||
      !form.driver_name.trim() ||
      !form.driver_phone.trim()
    ) {
      setFormError(t('errFillVehicleFields'));
      return;
    }

    const rentalAmount = form.ownership === 'rented' ? Number(form.daily_rental_amount) : 0;
    if (form.ownership === 'rented' && (!Number.isFinite(rentalAmount) || rentalAmount <= 0)) {
      setFormError(t('errRentalPositive'));
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        plate_number: form.plate_number.trim().toUpperCase(),
        vehicle_type: form.vehicle_type.trim(),
        driver_name: form.driver_name.trim(),
        driver_phone: form.driver_phone.trim(),
        driver_id_number: form.driver_id_number.trim(),
        ownership: form.ownership,
        daily_rental_amount: rentalAmount,
        status: form.status,
        vehicle_photo: form.vehicle_photo,
        driver_photo: form.driver_photo,
        driver_id_photo: form.driver_id_photo,
      };

      if (editingVehicle) {
        await apiFetch(`/api/vehicles/${editingVehicle.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', text: t('vehicleUpdatedMsg') });
      } else {
        await apiFetch('/api/vehicles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', text: t('vehicleAddedMsg') });
      }

      setModalOpen(false);
      await loadVehicles();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('errFillVehicleFields'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/vehicles/${deleteTarget.id}`, { method: 'DELETE' });
      setFeedback({ type: 'success', text: t('vehicleDeletedMsg') });
      setDeleteTarget(null);
      await loadVehicles();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : t('deleteVehicleTitle'),
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const statusColor = (status: VehicleStatus) =>
    status === 'Active'
      ? 'text-[#16A34A]'
      : status === 'Maintenance'
      ? 'text-amber-700'
      : 'text-slate-500';

  return (
    <>
      <div className={`space-y-5 ${viewingVehicle ? 'no-print' : ''}`}>
        <ToastBanner message={feedback} onDismiss={() => setFeedback(null)} />

        {/* Header & Controls */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t('registeredFleet')}</h2>
            <p className="text-sm text-slate-500">{t('registeredFleetSub')}</p>
          </div>
        <button
          type="button"
          onClick={openAddModal}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#059669] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#047857] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{t('registerVehicle')}</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 md:flex-row md:flex-wrap md:items-center">
        <div className="relative flex-1 md:min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchVehiclesPlaceholder')}
            className="min-h-[44px] w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-[#059669] focus:outline-none sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 sm:inline-flex sm:items-center">
          {(['all', 'company', 'rented'] as const).map((own) => (
            <button
              key={own}
              type="button"
              onClick={() => setOwnershipFilter(own)}
              className={`min-h-[38px] rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                ownershipFilter === own
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {own === 'all'
                ? t('allOwnership')
                : own === 'company'
                ? t('companyOwned')
                : t('rented')}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | VehicleStatus)}
          aria-label={t('vehicleStatusLabel')}
          className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-slate-700 focus:border-[#059669] focus:outline-none sm:text-sm"
        >
          <option value="all">{t('allStatuses')}</option>
          <option value="Active">{t('statusActive')}</option>
          <option value="Inactive">{t('statusInactive')}</option>
          <option value="Maintenance">{t('statusMaintenance')}</option>
        </select>
      </div>

      {/* Content */}
      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">{t('loading')}</div>
        ) : filteredVehicles.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Truck className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              {vehicles.length === 0 ? t('noVehiclesYet') : t('noMatchingVehicles')}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {vehicles.length === 0 ? t('noVehiclesSub') : t('adjustFiltersSub')}
            </p>
            {vehicles.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 min-h-[44px] rounded-lg bg-[#059669] px-4 py-2 text-xs font-medium text-white hover:bg-[#047857]"
              >
                {t('registerFirstVehicle')}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 sm:px-5">
              {t('tapVehicleHint')}
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredVehicles.map((v) => (
                <div
                  key={v.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setViewingVehicle(v)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setViewingVehicle(v);
                    }
                  }}
                  className="cursor-pointer space-y-3 p-4 transition-colors hover:bg-slate-50/80 active:bg-slate-100/70"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                        {isSafePhotoSrc(v.vehicle_photo) ? (
                          <img
                            src={v.vehicle_photo}
                            alt={v.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Truck className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-900">{v.name}</div>
                        <div className="mt-0.5 truncate font-mono text-xs text-slate-500">
                          {v.plate_number} · {translateVehicleType(v.vehicle_type)}
                        </div>
                      </div>
                    </div>
                    <span className={`shrink-0 text-xs font-semibold ${statusColor(v.status)}`}>
                      {statusLabel(v.status)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div>
                      <div className="text-slate-400">{t('driverCol')}</div>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-slate-400">
                          {isSafePhotoSrc(v.driver_photo) ? (
                            <img
                              src={v.driver_photo}
                              alt={v.driver_name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <User className="h-3.5 w-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-800">{v.driver_name}</div>
                          <div className="truncate font-mono text-slate-500">{v.driver_phone}</div>
                          {v.driver_id_number && (
                            <div className="truncate font-mono text-[11px] text-slate-500">
                              ID: {v.driver_id_number}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">{t('ownershipCol')}</div>
                      <div className="font-medium text-slate-800">
                        {ownershipLabel(v.ownership)}
                      </div>
                      {v.ownership === 'rented' && (
                        <div className="font-mono text-[#047857] tabular-nums">
                          {formatUSD(v.daily_rental_amount)}/d
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <div className="text-xs text-slate-500">
                      {t('totalIncomeCol')}:{' '}
                      <span className="font-mono font-semibold text-[#16A34A] tabular-nums">
                        {formatUSD(v.total_income ?? 0)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setViewingVehicle(v);
                        }}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        aria-label={`${t('view')} ${v.name}`}
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(v);
                        }}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-[#047857] hover:bg-slate-50"
                        aria-label={`${t('edit')} ${v.name}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(v);
                        }}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                        aria-label={`${t('delete')} ${v.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">{t('vehicleCol')}</th>
                    <th className="px-4 py-3">{t('plateCol')}</th>
                    <th className="px-4 py-3">{t('driverCol')}</th>
                    <th className="px-4 py-3">{t('ownershipCol')}</th>
                    <th className="px-4 py-3 text-right">{t('dailyRentalCol')}</th>
                    <th className="px-4 py-3">{t('statusCol')}</th>
                    <th className="px-4 py-3 text-right">{t('totalIncomeCol')}</th>
                    <th className="px-5 py-3 text-right">{t('actionsCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVehicles.map((v) => (
                    <tr
                      key={v.id}
                      tabIndex={0}
                      onClick={() => setViewingVehicle(v)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setViewingVehicle(v);
                        }
                      }}
                      className="cursor-pointer transition-colors hover:bg-emerald-50/40 focus-visible:bg-emerald-50/40 focus-visible:outline-none"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                            {isSafePhotoSrc(v.vehicle_photo) ? (
                              <img
                                src={v.vehicle_photo}
                                alt={v.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Truck className="h-4 w-4" />
                            )}
                          </div>
                          <div>
                            <div className="font-medium text-slate-900">{v.name}</div>
                            <div className="text-xs text-slate-500">
                              {translateVehicleType(v.vehicle_type)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-800">
                        {v.plate_number}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-slate-400">
                            {isSafePhotoSrc(v.driver_photo) ? (
                              <img
                                src={v.driver_photo}
                                alt={v.driver_name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <User className="h-4 w-4" />
                            )}
                          </div>
                          <div>
                            <div className="text-slate-800">{v.driver_name}</div>
                            <div className="font-mono text-xs text-slate-500">{v.driver_phone}</div>
                            {v.driver_id_number && (
                              <div className="font-mono text-[11px] text-slate-500">
                                ID: {v.driver_id_number}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{ownershipLabel(v.ownership)}</td>
                      <td className="px-4 py-3.5 text-right font-mono text-slate-800 tabular-nums">
                        {v.ownership === 'rented' ? formatUSD(v.daily_rental_amount) : '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`text-xs font-semibold ${statusColor(v.status)}`}>
                          {statusLabel(v.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-medium text-[#16A34A] tabular-nums">
                        {formatUSD(v.total_income ?? 0)}
                      </td>
                      <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingVehicle(v);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                            title={t('view')}
                            aria-label={`${t('view')} ${v.name}`}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(v);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#047857]"
                            title={t('edit')}
                            aria-label={`${t('edit')} ${v.name}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(v);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                            title={t('delete')}
                            aria-label={`${t('delete')} ${v.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:max-w-2xl sm:rounded-xl sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingVehicle ? t('editVehicle') : t('registerNewVehicle')}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label={t('close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PhotoUploadField
                  label={t('vehiclePhotoLabel')}
                  value={form.vehicle_photo}
                  onChange={(next) => setForm((f) => ({ ...f, vehicle_photo: next }))}
                  variant="vehicle"
                />
                <PhotoUploadField
                  label={t('driverPhotoLabel')}
                  value={form.driver_photo}
                  onChange={(next) => setForm((f) => ({ ...f, driver_photo: next }))}
                  variant="driver"
                />
                <div className="sm:col-span-2">
                  <PhotoUploadField
                    label={t('driverIdPhotoLabel')}
                    value={form.driver_id_photo}
                    onChange={(next) => setForm((f) => ({ ...f, driver_id_photo: next }))}
                    variant="id"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('vehicleNameLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Volvo FH16 #01"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('plateNumberLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.plate_number}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, plate_number: e.target.value.toUpperCase() }))
                    }
                    placeholder="TRK-4082"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base uppercase focus:border-[#059669] focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('vehicleTypeLabel')}
                  </label>
                  <select
                    value={form.vehicle_type}
                    onChange={(e) => setForm((f) => ({ ...f, vehicle_type: e.target.value }))}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                  >
                    {VEHICLE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {t(opt.key)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('vehicleStatusLabel')}
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value as VehicleStatus }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                  >
                    <option value="Active">{t('statusActive')}</option>
                    <option value="Inactive">{t('statusInactive')}</option>
                    <option value="Maintenance">{t('statusMaintenance')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('driverNameLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.driver_name}
                    onChange={(e) => setForm((f) => ({ ...f, driver_name: e.target.value }))}
                    placeholder="Axmed Maxamed"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('driverPhoneLabel')}
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.driver_phone}
                    onChange={(e) => setForm((f) => ({ ...f, driver_phone: e.target.value }))}
                    placeholder="+252 61 5000000"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t('driverIdNumberLabel')}
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={form.driver_id_number}
                  onChange={(e) => setForm((f) => ({ ...f, driver_id_number: e.target.value }))}
                  placeholder={t('driverIdNumberPlaceholder')}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('ownershipLabel')}
                  </label>
                  <select
                    value={form.ownership}
                    onChange={(e) => {
                      const own = e.target.value as VehicleOwnership;
                      setForm((f) => ({
                        ...f,
                        ownership: own,
                        daily_rental_amount: own === 'company' ? '' : f.daily_rental_amount,
                      }));
                    }}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                  >
                    <option value="company">{t('companyOwned')}</option>
                    <option value="rented">{t('rented')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('dailyRentalAmountLabel')} {form.ownership === 'rented' ? '*' : ''}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={form.ownership === 'company'}
                    required={form.ownership === 'rented'}
                    value={form.ownership === 'company' ? '0.00' : form.daily_rental_amount}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, daily_rental_amount: e.target.value }))
                    }
                    placeholder="0.00"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base focus:border-[#059669] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 sm:text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] rounded-lg bg-[#059669] px-5 py-2 text-sm font-medium text-white hover:bg-[#047857] disabled:opacity-60"
                >
                  {submitting
                    ? t('saving')
                    : editingVehicle
                    ? t('saveChanges')
                    : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('deleteVehicleTitle')}
        description={`${deleteTarget?.name ?? ''} (${deleteTarget?.plate_number ?? ''}) — ${t('deleteVehicleDesc')}`}
        confirmLabel={t('delete')}
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
      </div>

      {/* View & Print Vehicle Information Table Modal */}
      {viewingVehicle && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4 print:static print:block print:bg-white print:p-0"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewingVehicle(null)}
        >
          <div
            className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:max-w-2xl sm:rounded-xl sm:p-6 print:max-h-none print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Screen Header */}
            <div className="no-print flex items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#059669]">{t('vehicleSheetTitle')}</div>
                <h3 className="truncate text-lg font-semibold text-slate-900">
                  {viewingVehicle.name}
                </h3>
                <p className="font-mono text-xs text-slate-500">{viewingVehicle.plate_number}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#059669] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#047857] whitespace-nowrap"
                >
                  <Printer className="h-4 w-4" />
                  <span>{t('printVehicleInfoBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingVehicle(null)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                  aria-label={t('close')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Print Header */}
            <div className="hidden print-only mb-5 border-b-2 border-[#064E3B] pb-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <BrandLogo size={40} variant="dark" />
                  <div>
                    <div className="text-base font-bold text-[#064E3B]">{t('brandName')}</div>
                    <h1 className="text-xl font-bold text-slate-900">{t('vehicleSheetTitle')}</h1>
                  </div>
                </div>
                <div className="text-right text-xs text-slate-600">
                  <div className="font-mono font-semibold text-slate-900">
                    {viewingVehicle.plate_number}
                  </div>
                  <div>
                    {t('printedOnLabel')}: <span className="font-mono">{getTodayDate()}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-5 print:mt-0">
              {/* 1. Vehicle & Driver Information Table */}
              <div className="print-avoid-break">
                <h4 className="mb-2 text-xs font-semibold text-slate-700">
                  {t('vehicleSpecSection')}
                </h4>
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="w-2/5 border-r border-slate-200 px-3.5 py-2.5">
                          {t('fieldCol')}
                        </th>
                        <th className="px-3.5 py-2.5">{t('valueCol')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('vehicleNameLabel').replace(' *', '')}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                          {viewingVehicle.name}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('plateCol')}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900">
                          {viewingVehicle.plate_number}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('vehicleTypeLabel').replace(' *', '')}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-800">
                          {translateVehicleType(viewingVehicle.vehicle_type)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('statusCol')}
                        </td>
                        <td className={`px-3.5 py-2.5 font-semibold ${statusColor(viewingVehicle.status)}`}>
                          {statusLabel(viewingVehicle.status)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('ownershipCol')}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-800">
                          {ownershipLabel(viewingVehicle.ownership)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('dailyRentalCol')}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-slate-800 tabular-nums">
                          {viewingVehicle.ownership === 'rented'
                            ? formatUSD(viewingVehicle.daily_rental_amount)
                            : '— ($0.00)'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('driverCol')}
                        </td>
                        <td className="px-3.5 py-2.5 font-medium text-slate-900">
                          {viewingVehicle.driver_name}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('driverPhoneLabel').replace(' *', '')}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-slate-800">
                          {viewingVehicle.driver_phone}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('driverIdCol')}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-slate-800">
                          {viewingVehicle.driver_id_number || '—'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 2. Operational & Financial Summary Table */}
              <div className="print-avoid-break">
                <h4 className="mb-2 text-xs font-semibold text-slate-700">
                  {t('vehicleSummarySection')}
                </h4>
                <div className="overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="w-2/5 border-r border-slate-200 px-3.5 py-2.5">
                          {t('fieldCol')}
                        </th>
                        <th className="px-3.5 py-2.5 text-right">{t('valueCol')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('workingDaysLogged')}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                          {viewingVehicle.working_days ?? 0}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('totalTripsLogged')}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                          {viewingVehicle.total_trips ?? 0}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('totalIncomeGenerated')}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[#16A34A] tabular-nums">
                          {formatUSD(viewingVehicle.total_income ?? 0)}
                        </td>
                      </tr>
                      <tr>
                        <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                          {t('totalExpensesGenerated')}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[#DC2626] tabular-nums">
                          {formatUSD(viewingVehicle.total_expenses ?? 0)}
                        </td>
                      </tr>
                      {(viewingVehicle.ownership === 'rented' ||
                        (viewingVehicle.total_rental ?? 0) > 0) && (
                        <tr>
                          <td className="border-r border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-medium text-slate-600">
                            {t('totalRentalGenerated')}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[#B45309] tabular-nums">
                            {formatUSD(viewingVehicle.total_rental ?? 0)}
                          </td>
                        </tr>
                      )}
                      {(() => {
                        const netVal =
                          viewingVehicle.net_balance ??
                          (viewingVehicle.total_income ?? 0) -
                            (viewingVehicle.total_expenses ?? 0) -
                            (viewingVehicle.total_rental ?? 0);
                        return (
                          <tr className="bg-slate-50/80">
                            <td className="border-r border-slate-200 px-3.5 py-2.5 font-semibold text-slate-900">
                              {t('netBalanceGenerated')}
                            </td>
                            <td
                              className={`px-3.5 py-2.5 text-right font-mono font-bold tabular-nums ${
                                netVal >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                              }`}
                            >
                              {formatUSD(netVal)}
                            </td>
                          </tr>
                        );
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. Photos (if uploaded) */}
              {(isSafePhotoSrc(viewingVehicle.vehicle_photo) ||
                isSafePhotoSrc(viewingVehicle.driver_photo) ||
                isSafePhotoSrc(viewingVehicle.driver_id_photo)) && (
                <div className="print-avoid-break">
                  <h4 className="mb-2 text-xs font-semibold text-slate-700">
                    {t('vehiclePhotosSection')}
                  </h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {isSafePhotoSrc(viewingVehicle.vehicle_photo) && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <div className="mb-1.5 text-[11px] font-medium text-slate-600">
                          {t('vehiclePhotoLabel')}
                        </div>
                        <img
                          src={viewingVehicle.vehicle_photo}
                          alt={viewingVehicle.name}
                          referrerPolicy="no-referrer"
                          className="h-28 w-full rounded border border-slate-200 bg-white object-cover"
                        />
                      </div>
                    )}
                    {isSafePhotoSrc(viewingVehicle.driver_photo) && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <div className="mb-1.5 text-[11px] font-medium text-slate-600">
                          {t('driverPhotoLabel')}
                        </div>
                        <img
                          src={viewingVehicle.driver_photo}
                          alt={viewingVehicle.driver_name}
                          referrerPolicy="no-referrer"
                          className="h-28 w-full rounded border border-slate-200 bg-white object-cover"
                        />
                      </div>
                    )}
                    {isSafePhotoSrc(viewingVehicle.driver_id_photo) && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <div className="mb-1.5 text-[11px] font-medium text-slate-600">
                          {t('driverIdPhotoLabel')}
                        </div>
                        <img
                          src={viewingVehicle.driver_id_photo}
                          alt={t('driverIdPhotoLabel')}
                          referrerPolicy="no-referrer"
                          className="h-28 w-full rounded border border-slate-200 bg-white object-contain"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="no-print mt-5 flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setViewingVehicle(null)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:w-auto"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#059669] px-5 py-2 text-sm font-semibold text-white hover:bg-[#047857] sm:w-auto"
              >
                <Printer className="h-4 w-4" />
                <span>{t('printVehicleInfoBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
