import { Camera, IdCard, Trash2, Truck, User } from 'lucide-react';
import type { ChangeEvent } from 'react';
import { useId, useRef, useState } from 'react';
import { useLanguage } from '../i18n';
import { isSafePhotoSrc, readAndCompressPhoto } from '../lib/imageUpload';

interface PhotoUploadFieldProps {
  label: string;
  value: string;
  onChange: (nextDataUrl: string) => void;
  variant: 'vehicle' | 'driver' | 'id';
}

export function PhotoUploadField({ label, value, onChange, variant }: PhotoUploadFieldProps) {
  const { t } = useLanguage();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasPhoto = isSafePhotoSrc(value);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setProcessing(true);
    try {
      const compressed = await readAndCompressPhoto(file, {
        maxDimension: variant === 'id' ? 1000 : variant === 'vehicle' ? 900 : 512,
        quality: variant === 'id' ? 0.85 : 0.82,
      });
      onChange(compressed);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'UNSUPPORTED_IMAGE_FORMAT') {
        setError(t('errPhotoFormat'));
      } else if (code === 'IMAGE_RAW_TOO_LARGE' || code === 'IMAGE_ENCODED_TOO_LARGE') {
        setError(t('errPhotoSize'));
      } else {
        setError(t('errPhotoInvalid'));
      }
    } finally {
      setProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <div className="mb-2 text-xs font-medium text-slate-700">{label}</div>
      <div className="flex items-center gap-3">
        <div
          className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-white text-slate-400 ${
            variant === 'driver' ? 'h-16 w-16 rounded-full' : 'h-16 w-24 rounded-lg'
          }`}
        >
          {hasPhoto ? (
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : variant === 'driver' ? (
            <User className="h-7 w-7 text-slate-300" />
          ) : variant === 'id' ? (
            <IdCard className="h-7 w-7 text-slate-300" />
          ) : (
            <Truck className="h-7 w-7 text-slate-300" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              <Camera className="h-3.5 w-3.5 text-[#059669]" />
              <span>{hasPhoto ? t('changePhotoBtn') : t('uploadPhotoBtn')}</span>
            </button>
            {hasPhoto && (
              <button
                type="button"
                disabled={processing}
                onClick={() => {
                  setError(null);
                  onChange('');
                }}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap"
                aria-label={`${t('removePhotoBtn')} ${label}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t('removePhotoBtn')}</span>
              </button>
            )}
          </div>
          <p className="text-[11px] leading-tight text-slate-500">{t('photoHint')}</p>
        </div>
      </div>

      {error && (
        <p className="mt-2 text-xs font-medium text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
