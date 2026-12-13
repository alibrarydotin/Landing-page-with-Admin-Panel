import { useEffect, useState } from 'react';
import { Outlet, StoreSettings, TrustCredential } from '../types/oms';
import { renderCredentialPdfThumbnail } from '../utils/pdfCanvasRenderer';

interface PdfThumbnailPreviewProps {
  credential: TrustCredential;
  settings: StoreSettings;
  outlet?: Outlet;
  onClick?: () => void;
  size?: 'sm' | 'md';
  accentColor?: string;
}

export function PdfThumbnailPreview({
  credential,
  settings,
  outlet,
  onClick,
  size = 'md',
  accentColor = '#411902',
}: PdfThumbnailPreviewProps) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);

    renderCredentialPdfThumbnail({ credential, settings, outlet })
      .then((res) => {
        if (cancelled) return;
        setThumbUrl(res.dataUrl);
        setPageCount(res.pageCount);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    credential.id,
    credential.title,
    credential.registrationNo,
    credential.issuingAuthority,
    credential.validUntil,
    credential.verified,
    credential.pdfDataUrl,
    credential.pdfFileName,
    settings,
    outlet,
  ]);

  const sizeClass =
    size === 'sm'
      ? 'w-[74px] h-[102px] rounded-md'
      : 'w-[96px] h-[134px] rounded-lg';

  return (
    <button
      type="button"
      onClick={onClick}
      title={`Click to view full PDF: ${credential.title}`}
      className={`group relative ${sizeClass} shrink-0 overflow-hidden bg-white border border-black/15 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-center text-left`}
    >
      {loading ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1 bg-[#FAF3EA] text-[#6F5A4B]">
          <span className="material-symbols-outlined text-lg animate-spin" aria-hidden="true">
            progress_activity
          </span>
          <span className="text-[9px] font-semibold uppercase tracking-wide">PDF</span>
        </div>
      ) : thumbUrl && !failed ? (
        <img
          src={thumbUrl}
          alt={`PDF thumbnail of ${credential.title}`}
          className="w-full h-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1 bg-[#FAF3EA] text-[#6F5A4B] p-1 text-center">
          <span className="material-symbols-outlined text-2xl text-red-700" aria-hidden="true">
            picture_as_pdf
          </span>
          <span className="text-[9px] font-bold uppercase">PDF</span>
        </div>
      )}

      {/* Compact Top-Left PDF Type Badge */}
      <span
        className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide text-white shadow-xs leading-none"
        style={{ backgroundColor: credential.pdfDataUrl ? '#B91C1C' : accentColor }}
      >
        PDF
      </span>

      {/* Page Count Pill (if > 1 page) */}
      {pageCount > 1 && !loading && (
        <span className="absolute top-1 right-1 px-1 py-0.5 rounded bg-black/70 text-white text-[9px] font-mono leading-none">
          {pageCount}p
        </span>
      )}

      {/* Hover Zoom Overlay */}
      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/45 transition-colors flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 text-white">
        <span className="material-symbols-outlined text-xl drop-shadow" aria-hidden="true">
          zoom_in
        </span>
        <span className="text-[9px] font-semibold tracking-wide drop-shadow">View</span>
      </div>
    </button>
  );
}
