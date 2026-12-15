import {
  ArrowLeft,
  BarChart3,
  Download,
  Edit3,
  FileSpreadsheet,
  Printer,
  Truck,
} from 'lucide-react';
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
import { isSafePhotoSrc } from '../lib/imageUpload';
import type { ReportData, ReportType, Vehicle, VehicleStatus } from '../types';

const VEHICLE_TYPE_KEY_MAP: Record<string, 'vt_dump' | 'vt_flatbed' | 'vt_box' | 'vt_semi' | 'vt_van' | 'vt_tanker' | 'vt_pickup' | 'vt_other'> = {
  'Dump Truck': 'vt_dump',
  'Flatbed Truck': 'vt_flatbed',
  'Box Truck': 'vt_box',
  'Semi-Trailer': 'vt_semi',
  'Cargo Van': 'vt_van',
  'Tanker Truck': 'vt_tanker',
  'Pickup Cargo': 'vt_pickup',
  Other: 'vt_other',
};

interface VehicleDetailPageProps {
  vehicle: Vehicle;
  onBack: () => void;
  onEdit: (vehicle: Vehicle) => void;
}

export function VehicleDetailPage({ vehicle, onBack, onEdit }: VehicleDetailPageProps) {
  const { t, lang, statusLabel, ownershipLabel, reportLabel } = useLanguage();

  const [reportType, setReportType] = useState<ReportType>('daily');
  const [startDate, setStartDate] = useState(getMonthStartDate());
  const [endDate, setEndDate] = useState(getTodayDate());
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const availableReportTypes = useMemo<ReportType[]>(() => {
    const base: ReportType[] = ['daily', 'weekly', 'monthly', 'daily_work', 'expense'];
    if (vehicle.ownership === 'rented') {
      base.push('rental_payment');
    }
    return base;
  }, [vehicle.ownership]);

  useEffect(() => {
    if (!availableReportTypes.includes(reportType)) {
      setReportType('daily');
    }
  }, [availableReportTypes, reportType]);

  const loadVehicleReport = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const params = new URLSearchParams({
        type: reportType,
        startDate,
        endDate,
        vehicleId: vehicle.id,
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
  }, [vehicle.id, reportType, startDate, endDate, t]);

  useEffect(() => {
    void loadVehicleReport();
  }, [loadVehicleReport]);

  const applyPreset = (preset: 'today' | 'week' | 'month' | 'year' | 'all') => {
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
    } else if (preset === 'year') {
      setStartDate(`${today.slice(0, 4)}-01-01`);
      setEndDate(today);
    } else {
      setStartDate('2020-01-01');
      setEndDate(today);
    }
  };

  const statusColor = (status: VehicleStatus) =>
    status === 'Active'
      ? 'text-[#16A34A]'
      : status === 'Maintenance'
      ? 'text-amber-700'
      : 'text-slate-500';

  const translateVehicleType = (vt: string) => {
    const key = VEHICLE_TYPE_KEY_MAP[vt];
    return key ? t(key) : vt;
  };

  const vehicleLabel = `${vehicle.name} (${vehicle.plate_number})`;
  const columns = useMemo(() => getColumnsForReport(reportType, lang), [reportType, lang]);
  const fullReportTitle = REPORT_LABELS_BY_LANG[lang][reportType];
  const exportDisabled = !report || loading;

  const hasPhotos =
    isSafePhotoSrc(vehicle.vehicle_photo) ||
    isSafePhotoSrc(vehicle.driver_photo) ||
    isSafePhotoSrc(vehicle.driver_id_photo);

  return (
    <div className="space-y-5">
      <div className="no-print">
        <ToastBanner message={feedback} onDismiss={() => setFeedback(null)} />
      </div>

      {/* Top Navigation & Action Bar */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('backToVehicles')}</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-slate-900">{vehicle.name}</h2>
              <span className={`shrink-0 text-xs font-semibold ${statusColor(vehicle.status)}`}>
                {statusLabel(vehicle.status)}
              </span>
            </div>
            <p className="truncate text-xs text-slate-500">
              <span className="font-mono font-medium text-slate-700">{vehicle.plate_number}</span>
              {' · '}
              {vehicle.driver_name}
              {vehicle.driver_id_number ? ` · ID: ${vehicle.driver_id_number}` : ''}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center shrink-0">
          <button
            type="button"
            onClick={() => onEdit(vehicle)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#047857] transition-all hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap"
          >
            <Edit3 className="h-4 w-4" />
            <span>{t('edit')}</span>
          </button>

          <button
            type="button"
            disabled={exportDisabled}
            onClick={() => report && exportReportToPDF(report, vehicleLabel, lang)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-red-600" />
            <span>{t('exportPdf')}</span>
          </button>

          <button
            type="button"
            disabled={exportDisabled}
            onClick={() => report && exportReportToExcel(report, vehicleLabel, lang)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#16A34A]" />
            <span>{t('exportExcel')}</span>
          </button>

          <button
            type="button"
            disabled={exportDisabled}
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-[#047857] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            <span>{t('printReport')}</span>
          </button>
        </div>
      </div>

      {/* Printable Document Header */}
      <div className="hidden print-only mb-4 border-b-2 border-[#064E3B] pb-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size={40} variant="dark" />
            <div>
              <div className="text-sm font-bold text-[#064E3B]">{t('brandName')}</div>
              <h1 className="text-xl font-bold text-slate-900">
                {vehicle.name} ({vehicle.plate_number}) — {fullReportTitle}
              </h1>
              <p className="mt-0.5 text-xs text-slate-600">
                {startDate} {t('dateTo')} {endDate} · {t('driverCol')}: {vehicle.driver_name}
                {vehicle.driver_id_number ? ` · ID: ${vehicle.driver_id_number}` : ''}
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div>
              {t('printedOnLabel')}: <span className="font-mono">{getTodayDate()}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Vehicle & Driver Information Table */}
      <section className="print-avoid-break rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-[#059669]" />
            <h3 className="text-sm font-semibold text-slate-900">{t('vehicleOverviewSection')}</h3>
          </div>
          <span className={`text-xs font-semibold ${statusColor(vehicle.status)}`}>
            {statusLabel(vehicle.status)}
          </span>
        </div>

        <div className="overflow-x-auto print-table">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="px-4 py-2.5 pl-5 whitespace-nowrap">{t('vehicleCol')}</th>
                <th className="px-4 py-2.5 whitespace-nowrap">{t('plateCol')}</th>
                <th className="px-4 py-2.5 whitespace-nowrap">
                  {t('vehicleTypeLabel').replace(' *', '')}
                </th>
                <th className="px-4 py-2.5 whitespace-nowrap">{t('ownershipCol')}</th>
                <th className="px-4 py-2.5 text-right whitespace-nowrap">{t('dailyRentalCol')}</th>
                <th className="px-4 py-2.5 whitespace-nowrap">{t('driverCol')}</th>
                <th className="px-4 py-2.5 whitespace-nowrap">
                  {t('driverPhoneLabel').replace(' *', '')}
                </th>
                <th className="px-4 py-2.5 pr-5 whitespace-nowrap">{t('driverIdCol')}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="text-slate-800">
                <td className="px-4 py-3 pl-5 font-semibold text-slate-900 whitespace-nowrap">
                  {vehicle.name}
                </td>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {vehicle.plate_number}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {translateVehicleType(vehicle.vehicle_type)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{ownershipLabel(vehicle.ownership)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {vehicle.ownership === 'rented'
                    ? formatUSD(vehicle.daily_rental_amount)
                    : '—'}
                </td>
                <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                  {vehicle.driver_name}
                </td>
                <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                  {vehicle.driver_phone}
                </td>
                <td className="px-4 py-3 pr-5 font-mono text-xs whitespace-nowrap">
                  {vehicle.driver_id_number || '—'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {hasPhotos && (
          <div className="grid grid-cols-1 gap-3 border-t border-slate-200 px-5 py-4 sm:grid-cols-3">
            {isSafePhotoSrc(vehicle.vehicle_photo) && (
              <div className="flex items-center gap-3">
                <img
                  src={vehicle.vehicle_photo}
                  alt={vehicle.name}
                  referrerPolicy="no-referrer"
                  className="h-16 w-24 shrink-0 rounded-lg border border-slate-200 object-cover"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-500">{t('vehiclePhotoLabel')}</div>
                  <div className="truncate text-xs font-semibold text-slate-800">{vehicle.name}</div>
                </div>
              </div>
            )}
            {isSafePhotoSrc(vehicle.driver_photo) && (
              <div className="flex items-center gap-3">
                <img
                  src={vehicle.driver_photo}
                  alt={vehicle.driver_name}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-500">{t('driverPhotoLabel')}</div>
                  <div className="truncate text-xs font-semibold text-slate-800">
                    {vehicle.driver_name}
                  </div>
                </div>
              </div>
            )}
            {isSafePhotoSrc(vehicle.driver_id_photo) && (
              <div className="flex items-center gap-3">
                <img
                  src={vehicle.driver_id_photo}
                  alt={t('driverIdPhotoLabel')}
                  referrerPolicy="no-referrer"
                  className="h-16 w-24 shrink-0 rounded-lg border border-slate-200 bg-slate-50 object-contain"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-500">
                    {t('driverIdPhotoLabel')}
                  </div>
                  <div className="truncate font-mono text-xs font-semibold text-slate-800">
                    {vehicle.driver_id_number || '—'}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Report Type Tabs & Date Range Controls */}
      <div className="no-print space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'today', label: t('presetToday') },
              { id: 'week', label: t('presetWeek') },
              { id: 'month', label: t('presetMonth') },
              { id: 'year', label: t('presetYear') },
              { id: 'all', label: t('presetAllTime') },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  applyPreset(p.id as 'today' | 'week' | 'month' | 'year' | 'all')
                }
                className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-transform hover:bg-slate-100 active:scale-[0.98] whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Period Financial Summary Strip */}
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

      {/* Main Clean Horizontal Data Table (Matches Report View Across All Screen Sizes & Print) */}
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
          <div className="p-10 text-center">
            <p className="text-sm text-slate-500">{t('noReportRows')}</p>
            {startDate !== '2020-01-01' && (
              <button
                type="button"
                onClick={() => applyPreset('all')}
                className="mt-3 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {t('presetAllTime')}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto print-table">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className={`px-4 py-3 first:pl-5 last:pr-5 whitespace-nowrap ${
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
                      const isPositiveIncome =
                        col.key === 'income' || col.key === 'income_received';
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
                          className={`px-4 py-3 first:pl-5 last:pr-5 whitespace-nowrap ${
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
              {(reportType === 'daily' || reportType === 'weekly' || reportType === 'monthly') && (
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/80 text-sm font-semibold">
                    <td colSpan={2} className="px-4 py-3 pl-5 text-slate-900">
                      {t('printFilingTotalRow')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 tabular-nums">
                      {report.rows.reduce((s, r) => s + Number(r.trips ?? 0), 0)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#16A34A] tabular-nums">
                      {formatUSD(report.summary.totalIncome)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[#DC2626] tabular-nums">
                      {formatUSD(report.summary.totalExpenses)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 tabular-nums">
                      {formatUSD(report.summary.totalRental)}
                    </td>
                    <td
                      className={`px-4 py-3 pr-5 text-right font-mono tabular-nums ${
                        report.summary.netBalance >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {formatUSD(report.summary.netBalance)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
