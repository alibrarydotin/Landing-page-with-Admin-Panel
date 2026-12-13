import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Outlet, StoreSettings, TrustCredential } from '../types/oms';
import { pdfjsLib } from '../utils/pdfCanvasRenderer';
import { buildCredentialPdfBytes, downloadCredentialPdf } from '../utils/pdfReportEngine';

interface PdfCredentialViewerModalProps {
  credential: TrustCredential | null;
  settings: StoreSettings;
  outlet?: Outlet;
  onClose: () => void;
  accentColor?: string;
  secondaryColor?: string;
}

function PdfCanvasPage({
  pdfDoc,
  pageNumber,
  zoom,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    setRendering(true);

    pdfDoc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Base width ~760px at 100% zoom, scaled by user zoom and HiDPI pixel ratio
        const baseViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.min(820, window.innerWidth - 56) * zoom;
        const cssScale = targetCssWidth / Math.max(1, baseViewport.width);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));
        canvas.style.width = `${Math.floor(renderViewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(renderViewport.height / dpr)}px`;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({
          canvasContext: ctx,
          canvas,
          viewport: renderViewport,
        });
        renderTask = task;

        return task.promise.then(() => {
          if (!cancelled) setRendering(false);
        });
      })
      .catch((err) => {
        if (!cancelled && err?.name !== 'RenderingCancelledException') {
          setRendering(false);
        }
      });

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore cancel error
        }
      }
    };
  }, [pdfDoc, pageNumber, zoom]);

  return (
    <div className="relative bg-white rounded-md shadow-xl border border-black/15 overflow-hidden shrink-0">
      <canvas ref={canvasRef} className="block bg-white" />
      {rendering && (
        <div className="absolute inset-0 bg-white/75 flex items-center justify-center">
          <span className="material-symbols-outlined text-2xl animate-spin text-[#411902]">
            progress_activity
          </span>
        </div>
      )}
      <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white font-mono text-[10px]">
        Page {pageNumber}
      </div>
    </div>
  );
}

export function PdfCredentialViewerModal({
  credential,
  settings,
  outlet,
  onClose,
  accentColor = '#411902',
  secondaryColor = '#A5374F',
}: PdfCredentialViewerModalProps) {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [filename, setFilename] = useState('');
  const [isOriginalPdf, setIsOriginalPdf] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!credential) {
      setPdfDoc(null);
      setNumPages(0);
      return;
    }

    let cancelled = false;
    let activeLoadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;
    setLoading(true);
    setErrorMsg(null);
    setZoom(1);

    buildCredentialPdfBytes({ credential, settings, outlet })
      .then(async (res) => {
        if (cancelled) return;
        setFilename(res.filename);
        setIsOriginalPdf(res.isUploadedOriginal);

        const loadingTask = pdfjsLib.getDocument({
          data: res.bytes.slice(),
          useSystemFonts: true,
        });
        activeLoadingTask = loadingTask;
        const loaded = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        setPdfDoc(loaded);
        setNumPages(loaded.numPages);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg('Unable to render PDF preview. Please use the Download PDF button above.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeLoadingTask) {
        void activeLoadingTask.destroy();
      }
    };
  }, [credential, settings, outlet]);

  if (!credential) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadCredentialPdf({ credential, settings, outlet });
    } finally {
      setDownloading(false);
    }
  };

  const pageNumbers = Array.from({ length: numPages }, (_, i) => i + 1);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Viewer: ${credential.title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[92vh] rounded-xl bg-white shadow-2xl border border-black/15 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Branded Document Header */}
        <div
          className="px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{ backgroundColor: accentColor }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                picture_as_pdf
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-title text-base sm:text-lg font-bold truncate">
                  {credential.title}
                </h3>
                {credential.verified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/25 text-emerald-100 border border-emerald-300/40 shrink-0">
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      verified
                    </span>
                    Verified PDF
                  </span>
                )}
              </div>
              <p className="text-xs text-white/80 truncate">
                {credential.issuingAuthority} · Reg No:{' '}
                <span className="font-mono font-semibold text-white">
                  {credential.registrationNo}
                </span>{' '}
                · Valid Until: {credential.validUntil}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: secondaryColor }}
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                download
              </span>
              <span>{downloading ? 'Saving...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close PDF viewer"
            >
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        {/* Interactive Zoom & Document Info Toolbar */}
        <div className="px-4 sm:px-5 py-2 bg-[#FAF3EA] border-b border-[#E5D6C5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A4436] shrink-0">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1 font-semibold text-[#411902]">
              <span className="material-symbols-outlined text-sm text-emerald-700" aria-hidden="true">
                description
              </span>
              {isOriginalPdf
                ? `Uploaded Official PDF (${credential.pdfSizeKb ?? '?'} KB)`
                : 'Official High-Resolution Verification PDF'}
            </span>
            <span className="opacity-75 truncate max-w-[260px] font-mono text-[11px]">
              {filename}
            </span>
            {numPages > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white border border-[#DECEBD] font-mono text-[11px] font-semibold text-[#411902]">
                {numPages} {numPages === 1 ? 'Page' : 'Pages'}
              </span>
            )}
          </div>

          {/* Native Zoom Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
              disabled={zoom <= 0.6}
              className="w-7 h-7 rounded-md bg-white border border-[#DECEBD] hover:bg-[#F3E7D9] disabled:opacity-40 flex items-center justify-center cursor-pointer text-[#411902]"
              title="Zoom Out"
              aria-label="Zoom out"
            >
              <span className="material-symbols-outlined text-base">remove</span>
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-2.5 h-7 rounded-md bg-white border border-[#DECEBD] hover:bg-[#F3E7D9] font-mono text-[11px] font-bold text-[#411902] cursor-pointer"
              title="Reset zoom to 100%"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
              disabled={zoom >= 2.2}
              className="w-7 h-7 rounded-md bg-white border border-[#DECEBD] hover:bg-[#F3E7D9] disabled:opacity-40 flex items-center justify-center cursor-pointer text-[#411902]"
              title="Zoom In"
              aria-label="Zoom in"
            >
              <span className="material-symbols-outlined text-base">add</span>
            </button>
          </div>
        </div>

        {/* Crystal-Clear Multi-Page Canvas Stage (Works in all browsers & iframes) */}
        <div className="flex-1 bg-[#3A3532] overflow-auto p-4 sm:p-6">
          {loading ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white/90">
              <span className="material-symbols-outlined text-4xl animate-spin" aria-hidden="true">
                progress_activity
              </span>
              <p className="text-sm font-medium">Rendering crystal-clear PDF pages...</p>
            </div>
          ) : errorMsg ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-4 p-6 text-center text-white">
              <span className="material-symbols-outlined text-5xl text-amber-300" aria-hidden="true">
                description
              </span>
              <p className="text-sm max-w-md">{errorMsg}</p>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: secondaryColor }}
              >
                <span className="material-symbols-outlined text-base">download</span>
                <span>Download Official PDF</span>
              </button>
            </div>
          ) : pdfDoc ? (
            <div className="min-w-fit mx-auto flex flex-col items-center gap-5 pb-4">
              {pageNumbers.map((pageNum) => (
                <PdfCanvasPage
                  key={`${credential.id}-p${pageNum}`}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  zoom={zoom}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
