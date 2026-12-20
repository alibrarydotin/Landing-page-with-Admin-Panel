import React, { useEffect, useState } from 'react';
import { ExternalLink, Eye, Film, ImageIcon, Layers, Play, X } from 'lucide-react';
import { subscribePublicEquipmentAssets } from '../../services/vendorVenueService';
import { EquipmentAssetDoc } from '../../types/oms';
import { parseYouTubeVideo } from '../../utils/youtube';

interface OwnedEquipmentShowcaseProps {
  compact?: boolean;
}

export const OwnedEquipmentShowcase: React.FC<OwnedEquipmentShowcaseProps> = ({
  compact = false,
}) => {
  const [assets, setAssets] = useState<EquipmentAssetDoc[]>([]);
  const [playingAssetId, setPlayingAssetId] = useState<string | null>(null);
  const [galleryAsset, setGalleryAsset] = useState<EquipmentAssetDoc | null>(null);
  const [galleryPhotoIdx, setGalleryPhotoIdx] = useState(0);

  useEffect(() => {
    const unsub = subscribePublicEquipmentAssets((rows) => {
      setAssets(rows.filter((a) => a.active && a.showOnStorefront !== false));
    });
    return unsub;
  }, []);

  if (assets.length === 0) return null;

  return (
    <div
      className={`rounded-2xl border border-[#D7C2B9]/80 bg-[#FFFDF9] ${
        compact ? 'p-4 sm:p-5' : 'p-6 sm:p-8'
      } flex flex-col gap-5 shadow-xs`}
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#D7C2B9]/60 pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9A6B2F]">
            Live Equipment &amp; Working Demos
          </p>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-[#1D1B17] mt-0.5">
            See Our Owned Equipment in Action
          </h3>
          <p className="text-xs text-[#6B574C] mt-1 max-w-2xl">
            Photos and direct video demos of our in-house carts, seating, coolers &amp; setup gear
            so you know exactly how each equipment works at your event.
          </p>
        </div>
        <span className="font-mono text-xs font-semibold text-[#411902] bg-[#FAF4EC] border border-[#D7C2B9] px-3 py-1 rounded-lg tabular-nums shrink-0">
          {assets.length} In-House {assets.length === 1 ? 'Unit' : 'Units'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {assets.map((asset) => {
          const yt = parseYouTubeVideo(asset.youtubeUrl);
          const photos = Array.isArray(asset.photos) ? asset.photos.filter(Boolean) : [];
          const coverImage = photos[0] || yt?.thumbnailUrl || '';
          const isPlaying = playingAssetId === asset.id && Boolean(yt);

          return (
            <article
              key={asset.id}
              className="rounded-xl border border-[#D7C2B9]/80 bg-white overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-md"
            >
              {/* Media Area: Inline YouTube Video OR Cover Photo with Play Trigger */}
              <div className="aspect-video w-full bg-[#1C120C] relative overflow-hidden">
                {isPlaying && yt ? (
                  <iframe
                    src={`${yt.embedUrl}&autoplay=1`}
                    title={`${asset.name} Demo Video`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                ) : coverImage ? (
                  <>
                    <img
                      src={coverImage}
                      alt={asset.name}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

                    {/* Top badges */}
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded bg-black/65 backdrop-blur-xs text-[#F5D8A8] text-[10px] font-bold uppercase tracking-wider truncate">
                        {asset.category}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {yt && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#991B1B]/90 text-white text-[10px] font-bold">
                            <Film className="w-3 h-3" />
                            Video Demo
                          </span>
                        )}
                        {photos.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setGalleryAsset(asset);
                              setGalleryPhotoIdx(0);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-mono font-semibold hover:bg-black/85 cursor-pointer tabular-nums"
                          >
                            <Layers className="w-3 h-3" />
                            {photos.length}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Center Play button when YouTube video exists */}
                    {yt && (
                      <button
                        type="button"
                        onClick={() => setPlayingAssetId(asset.id)}
                        aria-label={`Play demo video for ${asset.name}`}
                        className="absolute inset-0 flex items-center justify-center group cursor-pointer"
                      >
                        <span className="w-14 h-14 rounded-full bg-[#411902]/90 border-2 border-[#E6B980] text-[#F5D8A8] flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
                          <Play className="w-6 h-6 fill-[#F5D8A8] ml-0.5" />
                        </span>
                      </button>
                    )}

                    {/* Bottom rate bar */}
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2 text-white">
                      <span className="font-mono text-xs font-bold tabular-nums drop-shadow">
                        Fleet: {asset.totalUnitsOwned} units
                      </span>
                      <span className="font-mono text-xs font-bold text-[#F5D8A8] bg-black/65 px-2.5 py-0.5 rounded tabular-nums">
                        ₹{asset.dailyRentalRateInr.toLocaleString('en-IN')} / {asset.unitLabel}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#D7C2B9]/80 bg-[#2A1A10]">
                    <ImageIcon className="w-7 h-7" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider">
                      {asset.category}
                    </span>
                  </div>
                )}
              </div>

              {/* Content & Controls */}
              <div className="p-4 flex flex-col gap-2.5 flex-1">
                <h4 className="font-display text-base font-bold text-[#1D1B17] leading-snug">
                  {asset.name}
                </h4>

                {(asset.howItWorks || asset.notes) && (
                  <p className="text-xs text-[#52443D] leading-relaxed">
                    {asset.howItWorks || asset.notes}
                  </p>
                )}

                <div className="mt-auto pt-2.5 border-t border-[#D7C2B9]/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {yt && (
                      <button
                        type="button"
                        onClick={() => setPlayingAssetId(isPlaying ? null : asset.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          isPlaying
                            ? 'bg-[#F5ECE0] text-[#411902] border border-[#D7C2B9]'
                            : 'bg-[#411902] text-[#FFFDF9] hover:bg-[#5B270A]'
                        }`}
                      >
                        {isPlaying ? <X className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{isPlaying ? 'Stop Video' : 'Watch Working Demo'}</span>
                      </button>
                    )}
                    {photos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setGalleryAsset(asset);
                          setGalleryPhotoIdx(0);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D7C2B9] bg-[#FAF6F0] hover:border-[#411902] text-[11px] font-semibold text-[#411902] cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View Photos ({photos.length})</span>
                      </button>
                    )}
                  </div>

                  {yt && (
                    <a
                      href={yt.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#85746C] hover:text-[#411902] whitespace-nowrap"
                    >
                      <span>YouTube</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Equipment Photo Gallery Modal */}
      {galleryAsset && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setGalleryAsset(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-[#D7C2B9]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#FFF8F0] border-b border-[#D7C2B9]/60 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A6B2F]">
                  {galleryAsset.category}
                </p>
                <h4 className="font-bold text-sm text-[#411902] truncate">{galleryAsset.name}</h4>
              </div>
              <button
                type="button"
                onClick={() => setGalleryAsset(null)}
                aria-label="Close gallery"
                className="p-1.5 rounded-full bg-white border border-[#D7C2B9] text-[#411902] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-[16/10] bg-stone-900 relative overflow-hidden">
              {(galleryAsset.photos || [])[galleryPhotoIdx] && (
                <img
                  src={(galleryAsset.photos || [])[galleryPhotoIdx]}
                  alt={`${galleryAsset.name} ${galleryPhotoIdx + 1}`}
                  className="w-full h-full object-contain"
                />
              )}
            </div>
            {(galleryAsset.photos || []).length > 1 && (
              <div className="p-3 bg-[#FAF6F0] flex items-center gap-2 overflow-x-auto">
                {(galleryAsset.photos || []).map((url, idx) => (
                  <button
                    key={`${url.slice(0, 24)}-${idx}`}
                    type="button"
                    onClick={() => setGalleryPhotoIdx(idx)}
                    className={`w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      idx === galleryPhotoIdx ? 'border-[#411902]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
