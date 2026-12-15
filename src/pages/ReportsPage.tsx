import { BarChart3, Download, FileSpreadsheet, Lock, Printer, Truck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrandLogo } from '../components/BrandLogo';
import type { FeedbackMessage } from '../components/ToastBanner';
import { ToastBanner } from '../components/ToastBanner';
import { useLanguage } from '../i18n';
import { apiFetch, formatUSD, getMonthStartDate, getTodayDate } from '../lib/api';
import {
  exportReportToExcel,
  exportReportToPDF,
  formatCellValue,
  getColumnsForReport,
  REPORT_LABELS_BY_LANG,
} from '../lib/exportUtils';
import type { AuthUser, ReportData, ReportType, Vehicle } from '../types';

const ALL_REPORT_TYPE_IDS: ReportType[] = [
  'daily',
  'weekly',
  'monthly',
  'daily_work',
  'vehicle_income',
  'expense',
  'rental_payment',
];

export function ReportsPage({ user }: { user: AuthUser }) {
  const { t, lang, reportLabel } = useLanguage();
  const isDriver = user.role === 'driver';
  const driverHasNoVehicle = isDriver && !user.assignedVehicleId;

  const [reportType, setReportType] = useState<ReportType>('daily');
  const [startDate, setStartDate] = useState(getMonthStartDate());
  const [endDate, setEndDate] = useState(getTodayDate());
  const [vehicleId, setVehicleId] = useState(() =>
    isDriver ? user.assignedVehicleId || '' : 'all'
  );

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(!driverHasNoVehicle);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  useEffect(() => {
    if (isDriver) {
      setVehicleId(user.assignedVehicleId || '');
    }
  }, [isDriver, user.assignedVehicleId]);

  const loadVehicles = useCallback(async () => {
    try {
      const res = await apiFetch<{ vehicles: Vehicle[] }>('/api/vehicles');
      setVehicles(res.vehicles);
    } catch {
      // Ignore vehicle dropdown error if main report catches it
    }
  }, []);

  const loadReport = useCallback(async () => {
    if (driverHasNoVehicle) {
      setReport(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setFeedback(null);
    try {
      const effectiveVehicleId = isDriver ? user.assignedVehicleId || '' : vehicleId;
      const params = new URLSearchParams({
        type: reportType,
        startDate,
        endDate,
        vehicleId: effectiveVehicleId || 'all',
      });
      const res = await apiFetch<ReportData>(`/api/reports?${params.toString()}`);
      setReport(res);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : t('errAuthFailed'),
      });
    } finally {
      setLoading(false);
    }
  }, [driverHasNoVehicle, isDriver, user.assignedVehicleId, reportType, startDate, endDate, vehicleId, t]);

  useEffect(() => {
    void loadVehicles();
  }, [loadVehicles]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const applyPreset = (preset: 'today' | 'week' | 'month' | 'year') => {
    const today = getTodayDate();
    if (preset === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === 'week') {
      const d = new Date(`${today}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - 6);
      setStartDate(d.toISOString().slice(0, 10));
      setEndDate(today);
    } else if (preset === 'month') {
      setStartDate(`${today.slice(0, 7)}-01`);
      setEndDate(today);
    } else {
      setStartDate(`${today.slice(0, 4)}-01-01`);
      setEndDate(today);
    }
  };

  const assignedVehicle = useMemo(
    () =>
      user.assignedVehicleId
        ? vehicles.find((v) => v.id === user.assignedVehicleId) ?? null
        : null,
    [vehicles, user.assignedVehicleId]
  );

  const availableReportTypes = useMemo(() => {
    if (isDriver && assignedVehicle && assignedVehicle.ownership === 'company') {
      return ALL_REPORT_TYPE_IDS.filter((id) => id !== 'rental_payment');
    }
    return ALL_REPORT_TYPE_IDS;
  }, [isDriver, assignedVehicle]);

  useEffect(() => {
    if (!availableReportTypes.includes(reportType)) {
      setReportType('daily');
    }
  }, [availableReportTypes, reportType]);

  const selectedVehicleLabel = useMemo(() => {
    if (isDriver) {
      if (assignedVehicle) {
        return `${assignedVehicle.name} (${assignedVehicle.plate_number})`;
      }
      if (user.assignedVehicleName && user.assignedVehiclePlate) {
        return `${user.assignedVehicleName} (${user.assignedVehiclePlate})`;
      }
      return user.assignedVehicleName || t('vehicleCol');
    }
    if (vehicleId === 'all') return t('allVehicles');
    const found = vehicles.find((v) => v.id === vehicleId);
    return found ? `${found.name} (${found.plate_number})` : t('vehicleCol');
  }, [
    isDriver,
    assignedVehicle,
    user.assignedVehicleName,
    user.assignedVehiclePlate,
    vehicleId,
    vehicles,
    t,
  ]);

  const columns = useMemo(() => getColumnsForReport(reportType, lang), [reportType, lang]);
  const fullReportTitle = REPORT_LABELS_BY_LANG[lang][reportType];
  const exportDisabled = driverHasNoVehicle || !report || loading;

  if (driverHasNoVehicle) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <Truck className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {t('driverReportNoVehicleTitle')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            {t('driverReportNoVehicleDesc')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print">
        <ToastBanner message={feedback} onDismiss={() => setFeedback(null)} />
      </div>

      {/* Header & Export Actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t('reportsTitle')}</h2>
          <p className="text-sm text-slate-500">
            {isDriver ? `${t('driverReportAssignedSub')} (${selectedVehicleLabel})` : t('reportsSub')}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
          <button
            type="button"
            disabled={exportDisabled}
            onClick={() => report && exportReportToPDF(report, selectedVehicleLabel, lang)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-red-600" />
            <span className="truncate">{t('exportPdf')}</span>
          </button>

          <button
            type="button"
            disabled={exportDisabled}
            onClick={() => report && exportReportToExcel(report, selectedVehicleLabel, lang)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#16A34A]" />
            <span className="truncate">{t('exportExcel')}</span>
          </button>

          <button
            type="button"
            disabled={exportDisabled}
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3.5 py-2 text-xs font-semibold text-white transition-all hover:bg-[#047857] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            <span className="truncate">{t('printReport')}</span>
          </button>
        </div>
      </div>

      {/* Report Type Selector & Filters */}
      <div className="no-print space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
          {availableReportTypes.map((rtId) => (
            <button
              key={rtId}
              type="button"
              onClick={() => setReportType(rtId)}
              className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                reportType === rtId
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {reportLabel(rtId)}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500">
                {t('startDateLabel')}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3 py-1.5 font-mono text-base text-slate-800 focus:border-[#059669] focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500">
                {t('endDateLabel')}
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3 py-1.5 font-mono text-base text-slate-800 focus:border-[#059669] focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500">
                {t('vehicleFilterLabel')}
              </label>
              {isDriver ? (
                <div
                  className="mt-1 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-base font-medium text-slate-700 sm:text-sm"
                  title={t('assignedVehicleLockedHint')}
                >
                  <span className="truncate">{selectedVehicleLabel}</span>
                  <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </div>
              ) : (
                <select
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-base text-slate-800 focus:border-[#059669] focus:outline-none sm:text-sm"
                >
                  <option value="all">{t('allVehicles')}</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.plate_number})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'today', label: t('presetToday') },
              { id: 'week', label: t('presetWeek') },
              { id: 'month', label: t('presetMonth') },
              { id: 'year', label: t('presetYear') },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id as 'today' | 'week' | 'month' | 'year')}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-transform hover:bg-slate-100 active:scale-[0.98] whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Printable Header (visible on print) */}
      <div className="hidden print-only mb-4 border-b border-slate-300 pb-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size={36} variant="dark" />
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {t('brandName')} — {fullReportTitle}
              </h1>
              <p className="mt-0.5 text-xs text-slate-600">
                {startDate} {t('dateTo')} {endDate} · {t('vehicleCol')}: {selectedVehicleLabel}
                {isDriver ? ` · ${t('driverCol')}: ${user.fullName}` : ''}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Report Summary Strip */}
      {report && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <div className="text-xs font-medium text-slate-500">{t('periodIncome')}</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#16A34A] tabular-nums sm:text-xl">
              {formatUSD(report.summary.totalIncome)}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <div className="text-xs font-medium text-slate-500">{t('periodExpenses')}</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#DC2626] tabular-nums sm:text-xl">
              {formatUSD(report.summary.totalExpenses)}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <div className="text-xs font-medium text-slate-500">{t('periodRental')}</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#B45309] tabular-nums sm:text-xl">
              {formatUSD(report.summary.totalRental)}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <div className="text-xs font-medium text-slate-500">{t('periodNet')}</div>
            <div
              className={`mt-1 font-mono text-lg font-bold tabular-nums sm:text-xl ${
                report.summary.netBalance >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
              }`}
            >
              {formatUSD(report.summary.netBalance)}
            </div>
          </div>
        </div>
      )}

      {/* Report Data Container */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#059669]" />
            <h3 className="text-base font-semibold text-slate-900">{fullReportTitle}</h3>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {report ? `${report.rows.length} ${t('rowsCountLabel')}` : ''}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">{t('generatingReport')}</div>
        ) : !report || report.rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">{t('noReportRows')}</div>
        ) : (
          <>
            {/* Mobile Cards (screen only; print uses clean table) */}
            <div className="no-print divide-y divide-slate-100 md:hidden">
              {report.rows.map((row, idx) => (
                <div key={idx} className="space-y-2 p-4">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                    {columns.map((col) => {
                      const raw = row[col.key];
                      const formatted = formatCellValue(raw, col, lang);
                      const isPositiveIncome = col.key === 'income' || col.key === 'income_received';
                      const isExpenseOrDue =
                        col.key === 'expenses' ||
                        col.key === 'amount' ||
                        (col.key === 'outstanding_balance' && Number(raw) > 0);
                      const isNet = col.key === 'net_balance';
                      const colorClass = isPositiveIncome
                        ? 'text-[#16A34A] font-semibold'
                        : isExpenseOrDue
                        ? 'text-[#DC2626] font-semibold'
                        : isNet
                        ? Number(raw) >= 0
                          ? 'text-[#16A34A] font-semibold'
                          : 'text-[#DC2626] font-semibold'
                        : 'text-slate-900 font-medium';

                      return (
                        <div key={col.key}>
                          <div className="text-[11px] text-slate-500">{col.label}</div>
                          <div
                            className={`mt-0.5 ${
                              col.align === 'right' ||
                              col.key === 'period' ||
                              col.key === 'plate_number' ||
                              col.key === 'expense_date' ||
                              col.key === 'work_date'
                                ? 'font-mono tabular-nums'
                                : ''
                            } ${colorClass}`}
                          >
                            {formatted || '—'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop & Print Table */}
            <div className="hidden overflow-x-auto md:block print-table">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        className={`px-4 py-3 first:pl-5 last:pr-5 ${
                          col.align === 'right' ? 'text-right' : 'text-left'
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      {columns.map((col) => {
                        const raw = row[col.key];
                        const formatted = formatCellValue(raw, col, lang);
                        const isPositiveIncome = col.key === 'income' || col.key === 'income_received';
                        const isExpenseOrDue =
                          col.key === 'expenses' ||
                          col.key === 'amount' ||
                          (col.key === 'outstanding_balance' && Number(raw) > 0);
                        const isNet = col.key === 'net_balance';
                        const netColor =
                          isNet && Number(raw) >= 0
                            ? 'text-[#16A34A] font-semibold'
                            : isNet
                            ? 'text-[#DC2626] font-semibold'
                            : '';

                        return (
                          <td
                            key={col.key}
                            className={`px-4 py-3 first:pl-5 last:pr-5 ${
                              col.align === 'right'
                                ? 'text-right font-mono tabular-nums'
                                : col.key === 'plate_number' ||
                                  col.key === 'period' ||
                                  col.key === 'expense_date' ||
                                  col.key === 'work_date'
                                ? 'font-mono text-xs text-slate-800'
                                : 'text-slate-800'
                            } ${isPositiveIncome ? 'font-medium text-[#16A34A]' : ''} ${
                              isExpenseOrDue ? 'font-medium text-[#DC2626]' : ''
                            } ${netColor}`}
                          >
                            {formatted}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
