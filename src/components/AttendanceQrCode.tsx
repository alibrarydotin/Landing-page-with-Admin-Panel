import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface AttendanceQrCodeProps {
  value: string;
  size?: number;
  className?: string;
}

export function AttendanceQrCode({ value, size = 240, className = '' }: AttendanceQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#2B1408',
        light: '#FFFDF9',
      },
    })
      .then((url) => {
        if (active) {
          setDataUrl(url);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('Unable to render QR code.');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (error) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-light-error/30 bg-light-error-container/40 text-light-on-error-container text-xs p-4 text-center ${className}`}
        style={{ width: size, height: size }}
      >
        {error}
      </div>
    );
  }

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-light-outline-variant/60 bg-white text-light-on-surface-variant text-xs ${className}`}
        style={{ width: size, height: size }}
      >
        Generating QR…
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt="Dynamic single-use attendance QR code"
      width={size}
      height={size}
      className={`rounded-xl border border-light-outline-variant/60 bg-[#FFFDF9] p-2 shadow-sm ${className}`}
    />
  );
}
