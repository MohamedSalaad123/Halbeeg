import { Edit3, Eye, EyeOff, Plus, Search, Trash2, User, Users, X } from 'lucide-react';
import type { FormEvent } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PhotoUploadField } from '../components/PhotoUploadField';
import type { FeedbackMessage } from '../components/ToastBanner';
import { ToastBanner } from '../components/ToastBanner';
import { useLanguage } from '../i18n';
import { apiFetch, checkPasswordRules } from '../lib/api';
import { isSafePhotoSrc } from '../lib/imageUpload';
import type { DriverUser, Vehicle } from '../types';

interface DriverFormState {
  full_name: string;
  username: string;
  email: string;
  phone: string;
  driver_id_number: string;
  driver_id_photo: string;
  photo: string;
  assigned_vehicle_id: string;
  password: string;
  is_active: boolean;
}

const EMPTY_FORM: DriverFormState = {
  full_name: '',
  username: '',
  email: '',
  phone: '',
  driver_id_number: '',
  driver_id_photo: '',
  photo: '',
  assigned_vehicle_id: 'none',
  password: '',
  is_active: true,
};

export function DriverUsersPage() {
  const { t } = useLanguage();
  const [drivers, setDrivers] = useState<DriverUser[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<DriverUser | null>(null);
  const [viewingDriver, setViewingDriver] = useState<DriverUser | null>(null);
  const [form, setForm] = useState<DriverFormState>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DriverUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, vehiclesRes] = await Promise.all([
        apiFetch<{ drivers: DriverUser[] }>('/api/users'),
        apiFetch<{ vehicles: Vehicle[] }>('/api/vehicles'),
      ]);
      setDrivers(usersRes.drivers);
      setVehicles(vehiclesRes.vehicles);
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
    void loadData();
  }, [loadData]);

  const filteredDrivers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drivers.filter((d) => {
      if (statusFilter === 'active' && !d.is_active) return false;
      if (statusFilter === 'inactive' && d.is_active) return false;
      if (!q) return true;
      return (
        d.full_name.toLowerCase().includes(q) ||
        d.username.toLowerCase().includes(q) ||
        (d.email?.toLowerCase().includes(q) ?? false) ||
        d.phone.toLowerCase().includes(q) ||
        (d.driver_id_number?.toLowerCase().includes(q) ?? false) ||
        (d.assigned_vehicle_name?.toLowerCase().includes(q) ?? false) ||
        (d.assigned_vehicle_plate?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [drivers, search, statusFilter]);

  const openAddModal = () => {
    setEditingDriver(null);
    setForm(EMPTY_FORM);
    setShowPassword(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (driver: DriverUser) => {
    setEditingDriver(driver);
    setForm({
      full_name: driver.full_name,
      username: driver.username,
      email: driver.email || '',
      phone: driver.phone || '',
      driver_id_number: driver.driver_id_number || '',
      driver_id_photo: driver.driver_id_photo || '',
      photo: driver.photo || '',
      assigned_vehicle_id: driver.assigned_vehicle_id || 'none',
      password: '',
      is_active: driver.is_active,
    });
    setShowPassword(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.full_name.trim()) {
      setFormError(t('driverFullNameLabel'));
      return;
    }

    const trimmedEmail = form.email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!editingDriver) {
      if (form.username.trim().length < 3) {
        setFormError(t('errUsernameMin3'));
        return;
      }
      if (!emailRegex.test(trimmedEmail)) {
        setFormError(t('errInvalidGmail'));
        return;
      }
      const rules = checkPasswordRules(form.password);
      if (!rules.minLength || !rules.hasLettersOrNumbers) {
        setFormError(t('errPasswordMin8'));
        return;
      }
    } else {
      if (trimmedEmail && !emailRegex.test(trimmedEmail)) {
        setFormError(t('errInvalidGmail'));
        return;
      }
      if (form.password.length > 0) {
        const rules = checkPasswordRules(form.password);
        if (!rules.minLength || !rules.hasLettersOrNumbers) {
          setFormError(t('errPasswordMin8'));
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      if (editingDriver) {
        await apiFetch(`/api/users/${editingDriver.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            full_name: form.full_name.trim(),
            email: trimmedEmail,
            phone: form.phone.trim(),
            driver_id_number: form.driver_id_number.trim(),
            driver_id_photo: form.driver_id_photo,
            photo: form.photo,
            assigned_vehicle_id: form.assigned_vehicle_id === 'none' ? null : form.assigned_vehicle_id,
            is_active: form.is_active,
            ...(form.password ? { password: form.password } : {}),
          }),
        });
        setFeedback({ type: 'success', text: t('driverUpdatedMsg') });
      } else {
        await apiFetch('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            username: form.username.trim(),
            email: trimmedEmail,
            full_name: form.full_name.trim(),
            phone: form.phone.trim(),
            driver_id_number: form.driver_id_number.trim(),
            driver_id_photo: form.driver_id_photo,
            photo: form.photo,
            assigned_vehicle_id: form.assigned_vehicle_id === 'none' ? null : form.assigned_vehicle_id,
            password: form.password,
            is_active: form.is_active,
          }),
        });
        setFeedback({ type: 'success', text: t('driverCreatedMsg') });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('errAuthFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/users/${deleteTarget.id}`, { method: 'DELETE' });
      setFeedback({ type: 'success', text: t('driverDeletedMsg') });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : t('deleteDriverTitle'),
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <ToastBanner message={feedback} onDismiss={() => setFeedback(null)} />

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t('driverUsersTitle')}</h2>
          <p className="text-sm text-slate-500">{t('driverUsersSub')}</p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 py-2 text-sm font-medium text-white transition-all hover:bg-[#047857] active:scale-[0.98] sm:min-h-[44px] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{t('addDriverBtn')}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchDriversPlaceholder')}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          aria-label={t('accountStatusLabel')}
          className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-700 focus:border-[#059669] focus:outline-none sm:text-sm"
        >
          <option value="all">{t('allStatuses')}</option>
          <option value="active">{t('accountActive')}</option>
          <option value="inactive">{t('accountInactive')}</option>
        </select>
      </div>

      {/* Drivers List */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">{t('loading')}</div>
        ) : filteredDrivers.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Users className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              {drivers.length === 0 ? t('noDriversYet') : t('noMatchingDrivers')}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {drivers.length === 0 ? t('noDriversSub') : t('adjustFiltersSub')}
            </p>
            {drivers.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 min-h-[44px] rounded-lg bg-[#059669] px-4 py-2 text-xs font-medium text-white hover:bg-[#047857]"
              >
                {t('addDriverBtn')}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredDrivers.map((d) => (
                <div key={d.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-slate-400">
                        {isSafePhotoSrc(d.photo) ? (
                          <img
                            src={d.photo}
                            alt={d.full_name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-900">{d.full_name}</div>
                        <div className="mt-0.5 truncate font-mono text-xs text-slate-500">
                          @{d.username}
                          {d.phone ? ` · ${d.phone}` : ''}
                        </div>
                        {d.email && (
                          <div className="truncate text-[11px] text-slate-500">{d.email}</div>
                        )}
                        {d.driver_id_number && (
                          <div className="truncate font-mono text-[11px] text-slate-500">
                            ID: {d.driver_id_number}
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        d.is_active ? 'text-[#16A34A]' : 'text-slate-500'
                      }`}
                    >
                      {d.is_active ? t('statusActive') : t('statusInactive')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div>
                      <div className="text-slate-400">{t('assignedVehicleLabel')}</div>
                      <div className="font-medium text-slate-800">
                        {d.assigned_vehicle_name
                          ? `${d.assigned_vehicle_name} (${d.assigned_vehicle_plate})`
                          : t('allVehicles')}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">{t('submittedRecordsCol')}</div>
                      <div className="font-mono font-medium text-slate-800 tabular-nums">
                        {d.work_count} {t('driverWorkCountShort')} · {d.expense_count}{' '}
                        {t('driverExpenseCountShort')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => setViewingDriver(d)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-transform hover:bg-slate-50 active:scale-95"
                      aria-label={`${t('view')} ${d.full_name}`}
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(d)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-[#047857] transition-transform hover:bg-slate-50 active:scale-95"
                      aria-label={`${t('edit')} ${d.full_name}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(d)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-red-600 transition-transform hover:bg-red-50 active:scale-95"
                      aria-label={`${t('delete')} ${d.full_name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">{t('driverCol')}</th>
                    <th className="px-4 py-3">{t('usernameLabel')}</th>
                    <th className="px-4 py-3">{t('driverIdCol')}</th>
                    <th className="px-4 py-3">{t('driverPhoneInputLabel')}</th>
                    <th className="px-4 py-3">{t('assignedVehicleLabel')}</th>
                    <th className="px-4 py-3">{t('submittedRecordsCol')}</th>
                    <th className="px-4 py-3">{t('statusCol')}</th>
                    <th className="px-5 py-3 text-right">{t('actionsCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDrivers.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-slate-400">
                            {isSafePhotoSrc(d.photo) ? (
                              <img
                                src={d.photo}
                                alt={d.full_name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <User className="h-4 w-4" />
                            )}
                          </div>
                          <span className="font-medium text-slate-900">{d.full_name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        <div className="font-mono">@{d.username}</div>
                        {d.email && <div className="mt-0.5 text-[11px] text-slate-500">{d.email}</div>}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                        {d.driver_id_number || '—'}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                        {d.phone || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {d.assigned_vehicle_name ? (
                          <span>
                            {d.assigned_vehicle_name}{' '}
                            <span className="font-mono text-xs text-slate-500">
                              ({d.assigned_vehicle_plate})
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-500">{t('allVehicles')}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700 tabular-nums">
                        {d.work_count} {t('driverWorkCountShort')} · {d.expense_count}{' '}
                        {t('driverExpenseCountShort')}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`text-xs font-semibold ${
                            d.is_active ? 'text-[#16A34A]' : 'text-slate-500'
                          }`}
                        >
                          {d.is_active ? t('statusActive') : t('statusInactive')}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingDriver(d)}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                            title={t('view')}
                            aria-label={`${t('view')} ${d.full_name}`}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(d)}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#047857]"
                            title={t('edit')}
                            aria-label={`${t('edit')} ${d.full_name}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(d)}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                            title={t('delete')}
                            aria-label={`${t('delete')} ${d.full_name}`}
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
          <div className="pb-safe animate-sheet-up max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:max-w-xl sm:rounded-2xl sm:p-6">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden" />
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingDriver ? t('editDriverTitle') : t('addDriverTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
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
                  label={t('driverPhotoLabel')}
                  value={form.photo}
                  onChange={(next) => setForm((f) => ({ ...f, photo: next }))}
                  variant="driver"
                />
                <PhotoUploadField
                  label={t('driverIdPhotoLabel')}
                  value={form.driver_id_photo}
                  onChange={(next) => setForm((f) => ({ ...f, driver_id_photo: next }))}
                  variant="id"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('driverFullNameLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                    placeholder={t('driverFullNamePlaceholder')}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                  />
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
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('usernameLabel')} *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingDriver)}
                    value={form.username}
                    onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                    placeholder={t('usernamePlaceholder')}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base focus:border-[#059669] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    {t('driverPhoneInputLabel')}
                  </label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="+252 61 5000000"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {editingDriver ? t('emailLabel') : `${t('emailLabel')} *`}
                </label>
                <input
                  type="email"
                  required={!editingDriver}
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder={t('emailPlaceholder')}
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t('assignedVehicleLabel')}
                </label>
                <select
                  value={form.assigned_vehicle_id}
                  onChange={(e) => setForm((f) => ({ ...f, assigned_vehicle_id: e.target.value }))}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                >
                  <option value="none">{t('unassignedAllVehicles')}</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.plate_number})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {editingDriver ? t('optionalResetPasswordLabel') : `${t('passwordLabel')} *`}
                </label>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={!editingDriver}
                    minLength={editingDriver && !form.password ? undefined : 8}
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder={
                      editingDriver ? t('optionalResetPasswordPlaceholder') : '••••••••'
                    }
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3.5 py-2 pr-11 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{t('passwordReqMin8')}</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t('accountStatusLabel')}
                </label>
                <select
                  value={form.is_active ? 'active' : 'inactive'}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.value === 'active' }))}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-[#059669] focus:outline-none sm:text-sm"
                >
                  <option value="active">{t('accountActive')}</option>
                  <option value="inactive">{t('accountInactive')}</option>
                </select>
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] sm:min-h-[44px]"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[48px] rounded-xl bg-[#059669] px-5 py-2 text-sm font-medium text-white hover:bg-[#047857] active:scale-[0.98] disabled:opacity-60 sm:min-h-[44px]"
                >
                  {submitting
                    ? t('saving')
                    : editingDriver
                    ? t('saveChanges')
                    : t('addDriverBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Driver Details Modal */}
      {viewingDriver && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="pb-safe animate-sheet-up max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden" />
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h3 className="text-base font-semibold text-slate-900">{t('driverDetailsTitle')}</h3>
              <button
                type="button"
                onClick={() => setViewingDriver(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label={t('close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-white text-slate-300">
                {isSafePhotoSrc(viewingDriver.photo) ? (
                  <img
                    src={viewingDriver.photo}
                    alt={viewingDriver.full_name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-6 w-6" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-slate-900">
                  {viewingDriver.full_name}
                </div>
                <div className="truncate font-mono text-xs text-slate-500">
                  @{viewingDriver.username}
                </div>
                {viewingDriver.driver_id_number && (
                  <div className="truncate font-mono text-xs text-slate-600">
                    ID: {viewingDriver.driver_id_number}
                  </div>
                )}
              </div>
            </div>

            {isSafePhotoSrc(viewingDriver.driver_id_photo) && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700">
                  <span>{t('driverIdPhotoLabel')}</span>
                  {viewingDriver.driver_id_number && (
                    <span className="font-mono text-slate-500">
                      {viewingDriver.driver_id_number}
                    </span>
                  )}
                </div>
                <img
                  src={viewingDriver.driver_id_photo}
                  alt={t('driverIdPhotoLabel')}
                  referrerPolicy="no-referrer"
                  className="mt-2 max-h-56 w-full rounded-lg border border-slate-200 bg-white object-contain"
                />
              </div>
            )}

            <dl className="mt-4 divide-y divide-slate-100 text-sm">
              {[
                [t('emailLabel'), viewingDriver.email || '—'],
                [t('driverIdCol'), viewingDriver.driver_id_number || '—'],
                [t('driverPhoneInputLabel'), viewingDriver.phone || '—'],
                [
                  t('assignedVehicleLabel'),
                  viewingDriver.assigned_vehicle_name
                    ? `${viewingDriver.assigned_vehicle_name} (${viewingDriver.assigned_vehicle_plate})`
                    : t('allVehicles'),
                ],
                [
                  t('submittedRecordsCol'),
                  `${viewingDriver.work_count} ${t('driverWorkCountShort')} · ${viewingDriver.expense_count} ${t('driverExpenseCountShort')}`,
                ],
                [
                  t('statusCol'),
                  viewingDriver.is_active ? t('statusActive') : t('statusInactive'),
                ],
              ].map(([label, val]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="text-right font-medium text-slate-900 tabular-nums">{val}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingDriver(null)}
                className="min-h-[48px] w-full rounded-xl bg-[#064E3B] px-4 py-2 text-sm font-medium text-white hover:bg-[#047857] active:scale-[0.98] sm:min-h-[44px] sm:w-auto"
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('deleteDriverTitle')}
        description={`${deleteTarget?.full_name ?? ''} (@${deleteTarget?.username ?? ''}) — ${t('deleteDriverDesc')}`}
        confirmLabel={t('delete')}
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
