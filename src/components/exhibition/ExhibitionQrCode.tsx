import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface ExhibitionQrCodeProps {
  value: string;
  size?: number;
  className?: string;
  alt?: string;
}

export function ExhibitionQrCode({
  value,
  size = 200,
  className = '',
  alt = 'Exhibition Entry QR Code',
}: ExhibitionQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#261105',
        light: '#FFFDF9',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-[#FAF3E8] border border-[#D7C2B9] text-xs text-[#6E5C53] ${className}`}
        style={{ width: size, height: size }}
      >
        Generating QR...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      className={`rounded-xl border border-[#D7C2B9] bg-[#FFFDF9] p-1.5 shadow-xs ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
