import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  FileUp,
  MapPin,
  MessageCircle,
  Paperclip,
  Quote,
  Send,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  getInitialCompanyProfile,
  submitJobApplication,
  subscribeCompanyProfile,
  uploadCandidateResumeFile,
} from '../../services/companyProfileService';
import {
  CompanyLeaderCard,
  CompanyProfileDoc,
  JobOpeningDoc,
} from '../../types/companyProfile';
import { StorefrontRoute } from '../../types/storefront';
import { resolveFacilityIcon } from '../../utils/facilityIcons';
import { normalizeIndianPhoneForWhatsapp } from '../../utils/occasionCalendar';

interface CompanyProfileViewProps {
  onNavigate: (route: StorefrontRoute) => void;
  onOpenBrochures?: () => void;
  whatsappOverride?: string;
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'OM'
  );
}

export function CompanyProfileView({
  onNavigate,
  onOpenBrochures,
  whatsappOverride,
}: CompanyProfileViewProps) {
  const [profile, setProfile] = useState<CompanyProfileDoc>(() => getInitialCompanyProfile());
  const [heroError, setHeroError] = useState(false);
  const [failedLeaderImages, setFailedLeaderImages] = useState<Record<string, boolean>>({});
  const [failedFacilityImages, setFailedFacilityImages] = useState<Record<string, boolean>>({});
  const [leaderFilter, setLeaderFilter] = useState<'all' | 'director' | 'vip'>('all');

  // Application form state
  const applySectionRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [experience, setExperience] = useState('1–3 Years');
  const [city, setCity] = useState('Renukoot');
  const [coverNote, setCoverNote] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState<number>(0);
  const [uploadStage, setUploadStage] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedInfo, setSubmittedInfo] = useState<{
    id: string;
    fullName: string;
    roleTitle: string;
    phone: string;
    city: string;
    experience: string;
    resumeUrl?: string;
  } | null>(null);

  useEffect(() => {
    const unsub = subscribeCompanyProfile((next) => {
      setProfile(next);
      setHeroError(false);
    });
    return unsub;
  }, []);

  const visibleFacilities = useMemo(
    () =>
      profile.facilities
        .filter((f) => f.visible !== false)
        .slice()
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [profile.facilities]
  );

  const visibleLeaders = useMemo(() => {
    const active = profile.leaders
      .filter((l) => l.visible !== false)
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    if (leaderFilter === 'all') return active;
    if (leaderFilter === 'director') return active.filter((l) => l.category === 'director');
    return active.filter((l) => l.category === 'vip' || l.category === 'patron');
  }, [profile.leaders, leaderFilter]);

  const activeJobs = useMemo(
    () =>
      profile.jobs
        .filter((j) => j.active !== false)
        .slice()
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [profile.jobs]
  );

  useEffect(() => {
    if (!roleTitle && activeJobs.length > 0) {
      setSelectedRoleId(activeJobs[0].id);
      setRoleTitle(activeJobs[0].title);
    }
  }, [activeJobs, roleTitle]);

  const waDigits = useMemo(() => {
    const raw = whatsappOverride || profile.whatsappNumber || '919451121696';
    return normalizeIndianPhoneForWhatsapp(raw);
  }, [whatsappOverride, profile.whatsappNumber]);

  const handleExploreTarget = (target: StorefrontRoute | 'brochures') => {
    if (target === 'brochures') {
      if (onOpenBrochures) {
        onOpenBrochures();
      } else {
        onNavigate('about');
      }
      return;
    }
    onNavigate(target);
  };

  const handlePickJobToApply = (job: JobOpeningDoc) => {
    setSelectedRoleId(job.id);
    setRoleTitle(job.title);
    setSubmittedInfo(null);
    setFormError(null);
    window.setTimeout(() => {
      applySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleJump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleApplicationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = fullName.trim();
    const digits = phone.replace(/\D/g, '');
    const cleanRole = roleTitle.trim() || 'General Hospitality Role';
    const cleanCity = city.trim() || 'Renukoot';

    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (digits.length < 10) {
      setFormError('Please enter a valid 10-digit mobile or WhatsApp number.');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please enter a valid email address or leave it blank.');
      return;
    }

    setSubmitting(true);
    try {
      let resumeUrl: string | undefined;
      let resumeFileName: string | undefined;
      let resumeMimeType: string | undefined;

      if (resumeFile) {
        const uploaded = await uploadCandidateResumeFile({
          file: resumeFile,
          candidateName: cleanName,
          roleTitle: cleanRole,
          onProgress: (pct, label) => {
            setUploadPct(pct);
            setUploadStage(label);
          },
        });
        resumeUrl = uploaded.publicUrl;
        resumeFileName = uploaded.fileName;
        resumeMimeType = uploaded.mimeType;
      }

      const saved = await submitJobApplication({
        fullName: cleanName,
        phone: phone.trim(),
        email: email.trim() || undefined,
        roleId: selectedRoleId || undefined,
        roleTitle: cleanRole,
        experience,
        city: cleanCity,
        coverNote: coverNote.trim() || undefined,
        resumeUrl,
        resumeFileName,
        resumeMimeType,
      });

      setSubmittedInfo({
        id: saved.id,
        fullName: saved.fullName,
        roleTitle: saved.roleTitle,
        phone: saved.phone,
        city: saved.city,
        experience: saved.experience,
        resumeUrl: saved.resumeUrl,
      });
      setFullName('');
      setPhone('');
      setEmail('');
      setCoverNote('');
      setResumeFile(null);
      setUploadPct(0);
      setUploadStage('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not submit your application right now. Please try again.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappApplyUrl = submittedInfo
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        `Hello One More Scoop Hiring Team!\nI just submitted my application (#${submittedInfo.id}).\nName: ${submittedInfo.fullName}\nRole: ${submittedInfo.roleTitle}\nExperience: ${submittedInfo.experience}\nCity: ${submittedInfo.city}\nPhone: ${submittedInfo.phone}${
          submittedInfo.resumeUrl ? `\nResume: ${submittedInfo.resumeUrl}` : ''
        }`
      )}`
    : '';

  return (
    <div className="w-full overflow-x-clip bg-[#FFF8F0] text-[#2C150D]">
      {/* ============================================================
          1. ROYAL FULL-WIDTH HERO BANNER (SHARP SQUARE rounded-none)
          ============================================================ */}
      <section className="relative w-full rounded-none bg-[#2C150D] text-[#FFF8F0] overflow-hidden min-h-[420px] sm:min-h-[500px] lg:min-h-[560px] flex items-end">
        {!heroError && profile.heroBannerUrl ? (
          <img
            src={profile.heroBannerUrl}
            alt="One More Scoop flagship lounge and grand hospitality house"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#2C150D] via-[#411902] to-[#1A0B06]" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#1A0A05]/95 via-[#2C150D]/65 to-[#2C150D]/30"
        />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-16 lg:py-20">
          <div className="max-w-3xl space-y-5">
            <div className="flex items-center gap-2 text-xs sm:text-[13px] font-medium tracking-wide text-[#F3D79B]">
              <ShieldCheck className="w-4 h-4 shrink-0 oms-micro-tilt text-[#D8B26E]" />
              <span>{profile.heroEyebrow}</span>
            </div>

            <h1
              className="font-serif font-bold text-[#FFF8F0] leading-[1.08] tracking-tight"
              style={{
                fontSize: 'clamp(2.1rem, 4.4vw, 3.75rem)',
                textWrap: 'balance',
              }}
            >
              {profile.heroHeadline}
            </h1>

            <p className="text-sm sm:text-base text-[#F5E8D8]/90 leading-relaxed max-w-2xl">
              {profile.heroTagline}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleJump('company-services')}
                className="px-6 py-3 rounded-none bg-[#D8B26E] hover:bg-[#E5C484] text-[#2C150D] text-xs sm:text-sm font-bold tracking-wide inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Explore Facilities</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              {profile.careersEnabled && (
                <button
                  type="button"
                  onClick={() => handleJump('company-careers')}
                  className="px-6 py-3 rounded-none border border-[#D8B26E]/70 bg-[#2C150D]/55 hover:bg-[#2C150D]/85 text-[#FFF8F0] text-xs sm:text-sm font-semibold tracking-wide inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Briefcase className="w-4 h-4 shrink-0 text-[#D8B26E]" />
                  <span>View Open Roles ({activeJobs.length})</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* TRUST STATS BAR (full-width band directly adjacent to hero) */}
      <section className="w-full bg-[#241009] text-[#FFF8F0] border-t border-[#D8B26E]/25">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-7 sm:py-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            {profile.trustStats.map((stat) => (
              <div
                key={stat.id}
                className="min-w-0 border-r border-[#D8B26E]/15 last:border-r-0 pr-3 sm:pr-4"
              >
                <p className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-[#E5C484] tabular-nums leading-none">
                  {stat.value}
                </p>
                <p className="mt-2 text-xs sm:text-sm font-semibold text-[#FFF8F0]">
                  {stat.label}
                </p>
                {stat.sublabel && (
                  <p className="mt-0.5 text-[11px] sm:text-xs text-[#DFCBB5]/75">
                    {stat.sublabel}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet In-Page Chapter Anchor Nav */}
      <nav
        aria-label="Company profile sections"
        className="w-full border-b border-[#E5D5C3] bg-[#FFFDF9]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 flex items-center gap-6 overflow-x-auto no-scrollbar">
          {[
            { id: 'company-story', label: 'Our Story' },
            { id: 'company-services', label: 'Services & Facilities' },
            { id: 'company-leaders', label: 'Directors & VIPs' },
            ...(profile.careersEnabled ? [{ id: 'company-careers', label: 'Careers' }] : []),
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleJump(item.id)}
              className="py-3.5 text-xs sm:text-sm font-semibold text-[#5C3A2E] hover:text-[#2C150D] border-b-2 border-transparent hover:border-[#C9A24B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </nav>

      {/* ============================================================
          BRAND STORY SECTION
          ============================================================ */}
      <section
        id="company-story"
        className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-14 sm:py-20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-semibold tracking-wide text-[#8C6423]">
              Our Heritage &amp; Philosophy
            </p>
            <h2
              className="font-serif text-3xl sm:text-4xl font-bold text-[#2C150D] leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {profile.storyTitle}
            </h2>
            <p className="text-xs text-[#7A6153] pt-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#8C6423] shrink-0" />
              <span>{profile.flagshipAddress}</span>
            </p>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <p className="text-sm sm:text-base text-[#4B362C] leading-[1.78] max-w-[68ch]">
              {profile.storyBody}
            </p>

            {profile.storyHighlightQuote && (
              <div className="pt-5 border-t border-[#DFCBB5] flex items-start gap-3">
                <Quote className="w-5 h-5 text-[#B48A37] shrink-0 mt-0.5 oms-micro-float" />
                <p className="font-serif italic text-lg sm:text-xl text-[#2C150D] leading-snug">
                  “{profile.storyHighlightQuote}”
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ============================================================
          2. WHAT WE DO & CUSTOMER FACILITIES (Asymmetric Grid)
          ============================================================ */}
      <section
        id="company-services"
        className="w-full bg-[#F7EFE4]/75 border-y border-[#E6D5C3]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-14 sm:py-20 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#8C6423]">
                Complete Hospitality Ecosystem
              </p>
              <h2
                className="font-serif text-3xl sm:text-4xl font-bold text-[#2C150D]"
                style={{ textWrap: 'balance' }}
              >
                What We Do &amp; Customer Facilities
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#6B5043] max-w-sm">
              Tap any facility below to jump straight to its live menu, studio, or booking desk.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-7">
            {visibleFacilities.map((fac, idx) => {
              const Icon = resolveFacilityIcon(fac.icon);
              const showPhoto = Boolean(fac.imageUrl && !failedFacilityImages[fac.id]);
              return (
                <article
                  key={fac.id}
                  className={`group bg-[#FFFDF9] border border-[#E2D1BE] overflow-hidden flex flex-col justify-between transition-all duration-200 hover:border-[#B48A37] hover:shadow-md ${
                    idx === 1 && showPhoto ? 'md:row-span-1' : ''
                  }`}
                >
                  {showPhoto && (
                    <div className="aspect-[16/9] w-full overflow-hidden bg-[#2C150D]">
                      <img
                        src={fac.imageUrl}
                        alt={fac.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedFacilityImages((prev) => ({ ...prev, [fac.id]: true }))
                        }
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                  )}

                  <div className="p-6 sm:p-7 flex flex-col flex-1 justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-[#8C6423]">
                          {fac.kicker}
                        </span>
                        <span className="w-10 h-10 bg-[#2C150D] text-[#E5C484] flex items-center justify-center shrink-0">
                          <Icon
                            className={`w-5 h-5 ${
                              idx % 2 === 0 ? 'oms-micro-float' : 'oms-micro-tilt'
                            }`}
                          />
                        </span>
                      </div>

                      <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#2C150D] leading-snug">
                        {fac.title}
                      </h3>

                      <p className="text-sm text-[#5C463A] leading-relaxed">
                        {fac.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#EEE2D4]">
                      <button
                        type="button"
                        onClick={() => handleExploreTarget(fac.targetRoute)}
                        className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#2C150D] hover:text-[#8C6423] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>{fac.ctaLabel || 'Explore'}</span>
                        <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ============================================================
          3. DIRECTORS & VIP LEADERSHIP SHOWCASE
          ============================================================ */}
      {profile.leaders.some((l) => l.visible !== false) && (
        <section
          id="company-leaders"
          className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-14 sm:py-20 space-y-10"
        >
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-[#8C6423]">
                Leadership &amp; Dignitaries
              </p>
              <h2
                className="font-serif text-3xl sm:text-4xl font-bold text-[#2C150D]"
                style={{ textWrap: 'balance' }}
              >
                Directors &amp; VIP Leadership
              </h2>
            </div>

            <div className="inline-flex items-center p-1 bg-[#F2E7D8] border border-[#E2D1BE] self-start">
              {[
                { key: 'all', label: 'All' },
                { key: 'director', label: 'Directors' },
                { key: 'vip', label: 'VIP & Patrons' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setLeaderFilter(tab.key as 'all' | 'director' | 'vip')}
                  className={`px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    leaderFilter === tab.key
                      ? 'bg-[#2C150D] text-[#F5D8A8]'
                      : 'text-[#5C3A2E] hover:text-[#2C150D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleLeaders.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#7A6153] border border-dashed border-[#D7C2B9]">
              No leadership profiles in this category yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
              {visibleLeaders.map((leader: CompanyLeaderCard) => {
                const showPhoto = Boolean(leader.photoUrl && !failedLeaderImages[leader.id]);
                return (
                  <article
                    key={leader.id}
                    className="bg-[#FFFDF9] border border-[#E2D1BE] p-6 sm:p-7 flex flex-col items-center text-center transition-all duration-200 hover:border-[#B48A37]"
                  >
                    <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-full p-1 border border-[#C9A24B] bg-[#2C150D] shrink-0 overflow-hidden">
                      {showPhoto ? (
                        <img
                          src={leader.photoUrl}
                          alt={leader.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedLeaderImages((prev) => ({
                              ...prev,
                              [leader.id]: true,
                            }))
                          }
                          className="w-full h-full rounded-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full rounded-full bg-gradient-to-br from-[#3C1E12] to-[#1F0D07] text-[#F3D79B] font-serif text-3xl font-bold flex items-center justify-center">
                          {getInitials(leader.name)}
                        </div>
                      )}
                    </div>

                    <p className="mt-5 text-[11px] font-semibold tracking-wide text-[#8C6423]">
                      {leader.badgeTag}
                      <span aria-hidden="true" className="mx-1.5 text-[#C9B3A8]">
                        ·
                      </span>
                      <span className="text-[#6B5043]">{leader.roleTitle}</span>
                    </p>

                    <h3 className="mt-1.5 font-serif text-xl sm:text-2xl font-bold text-[#2C150D]">
                      {leader.name}
                    </h3>

                    <p className="mt-3 text-sm text-[#5C463A] leading-relaxed">
                      {leader.bio}
                    </p>

                    {leader.quote && (
                      <p className="mt-4 pt-4 border-t border-[#EEE2D4] font-serif italic text-xs sm:text-sm text-[#411902]/90">
                        “{leader.quote}”
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ============================================================
          4. CAREERS & BUILT-IN RECRUITMENT PORTAL
          ============================================================ */}
      {profile.careersEnabled && (
        <section
          id="company-careers"
          className="w-full bg-[#2C150D] text-[#FFF8F0]"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-14 sm:py-20 space-y-12">
            <div className="max-w-3xl space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-[#E5C484]">
                <UserCheck className="w-4 h-4 shrink-0 oms-micro-float" />
                <span>Careers at One More Scoop</span>
              </div>
              <h2
                className="font-serif text-3xl sm:text-4xl font-bold text-[#FFF8F0] leading-tight"
                style={{ textWrap: 'balance' }}
              >
                {profile.careersHeadline}
              </h2>
              <p className="text-sm sm:text-base text-[#E6D6C5]/85 leading-relaxed">
                {profile.careersSubheadline}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              {/* Open Roles List */}
              <div className="lg:col-span-7 space-y-4">
                <p className="text-xs font-semibold tracking-wide text-[#E5C484]/90">
                  Live Openings ({activeJobs.length})
                </p>

                {activeJobs.length === 0 ? (
                  <div className="p-6 border border-[#D8B26E]/25 bg-[#381B11] text-sm text-[#E6D6C5]">
                    All positions are currently filled — you may still send your profile using the form for upcoming openings.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activeJobs.map((job) => {
                      const isSelected = selectedRoleId === job.id || roleTitle === job.title;
                      return (
                        <article
                          key={job.id}
                          className={`p-5 sm:p-6 border transition-colors ${
                            isSelected
                              ? 'bg-[#3C1E13] border-[#D8B26E]'
                              : 'bg-[#351A10] border-[#D8B26E]/25 hover:border-[#D8B26E]/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <p className="text-[11px] font-medium text-[#E5C484]">
                                {job.department}
                                <span aria-hidden="true" className="mx-1.5 text-[#D8B26E]/40">
                                  ·
                                </span>
                                {job.employmentType}
                              </p>
                              <h3 className="font-serif text-xl font-bold text-[#FFF8F0]">
                                {job.title}
                              </h3>
                            </div>
                            <span className="font-mono text-xs font-bold text-[#F3D79B] tabular-nums whitespace-nowrap">
                              {job.salaryRange}
                            </span>
                          </div>

                          <p className="mt-2.5 text-sm text-[#E6D6C5]/85 leading-relaxed">
                            {job.summary}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#DFCBB5]/85">
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#D8B26E] shrink-0" />
                              {job.location}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#D8B26E] shrink-0" />
                              {job.shiftTiming}
                            </span>
                          </div>

                          {job.skills.length > 0 && (
                            <p className="mt-3 text-xs text-[#DFCBB5]/70">
                              Skills: {job.skills.join(' · ')}
                            </p>
                          )}

                          <div className="mt-4 pt-4 border-t border-[#D8B26E]/15 flex items-center justify-end">
                            <button
                              type="button"
                              onClick={() => handlePickJobToApply(job)}
                              className={`px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'bg-[#D8B26E] text-[#2C150D]'
                                  : 'bg-[#FFF8F0] text-[#2C150D] hover:bg-[#D8B26E]'
                              }`}
                            >
                              <span>{isSelected ? 'Selected — Apply' : 'Apply for Role'}</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* One-Tap Candidate Application Form */}
              <div
                ref={applySectionRef}
                className="lg:col-span-5 bg-[#FFFDF9] text-[#2C150D] p-6 sm:p-7 border border-[#D8B26E]/60 scroll-mt-24"
              >
                {submittedInfo ? (
                  <div className="py-4 space-y-4">
                    <div className="w-12 h-12 bg-emerald-100 text-emerald-800 flex items-center justify-center">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="font-serif text-2xl font-bold text-[#2C150D]">
                        Application Received
                      </h3>
                      <p className="text-sm text-[#5C463A] leading-relaxed">
                        Thank you, <span className="font-semibold text-[#2C150D]">{submittedInfo.fullName}</span>! Your application for{' '}
                        <span className="font-semibold text-[#2C150D]">{submittedInfo.roleTitle}</span> is saved (Ref:{' '}
                        <span className="font-mono text-xs">{submittedInfo.id}</span>). Our team will call you shortly.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                      <a
                        href={whatsappApplyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 px-4 py-3 bg-[#1E6B43] hover:bg-[#175736] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>Send via WhatsApp</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setSubmittedInfo(null)}
                        className="px-4 py-3 border border-[#D7C2B9] bg-white hover:bg-[#FAF3E8] text-xs font-semibold text-[#2C150D] cursor-pointer whitespace-nowrap"
                      >
                        Apply for Another Role
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleApplicationSubmit} className="space-y-4">
                    <div className="space-y-1">
                      <h3 className="font-serif text-2xl font-bold text-[#2C150D]">
                        Apply Now
                      </h3>
                      <p className="text-xs text-[#6B5043]">
                        Takes under 60 seconds on phone or desktop. No account required.
                      </p>
                    </div>

                    {formError && (
                      <div className="p-3 bg-red-50 border border-red-200 text-xs font-medium text-red-900">
                        {formError}
                      </div>
                    )}

                    <div className="space-y-1">
                      <label htmlFor="career-name" className="text-xs font-semibold text-[#411902]">
                        Full Name *
                      </label>
                      <input
                        id="career-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Rohit Kumar"
                        className="w-full h-11 px-3 border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#2C150D]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="career-phone" className="text-xs font-semibold text-[#411902]">
                          Phone / WhatsApp *
                        </label>
                        <input
                          id="career-phone"
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="10-digit number"
                          className="w-full h-11 px-3 border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#2C150D]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="career-city" className="text-xs font-semibold text-[#411902]">
                          City / Town *
                        </label>
                        <input
                          id="career-city"
                          type="text"
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Renukoot"
                          className="w-full h-11 px-3 border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#2C150D]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="career-role" className="text-xs font-semibold text-[#411902]">
                        Role Applying For *
                      </label>
                      {activeJobs.length > 0 ? (
                        <select
                          id="career-role"
                          value={selectedRoleId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSelectedRoleId(val);
                            const found = activeJobs.find((j) => j.id === val);
                            setRoleTitle(found ? found.title : 'General Hospitality Application');
                          }}
                          className="w-full h-11 px-3 border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#2C150D]"
                        >
                          {activeJobs.map((j) => (
                            <option key={j.id} value={j.id}>
                              {j.title} ({j.department})
                            </option>
                          ))}
                          <option value="general">Other / General Application</option>
                        </select>
                      ) : (
                        <input
                          id="career-role"
                          type="text"
                          required
                          value={roleTitle}
                          onChange={(e) => setRoleTitle(e.target.value)}
                          placeholder="e.g. Chef, Cashier, Event Staff"
                          className="w-full h-11 px-3 border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#2C150D]"
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="career-exp" className="text-xs font-semibold text-[#411902]">
                          Experience
                        </label>
                        <select
                          id="career-exp"
                          value={experience}
                          onChange={(e) => setExperience(e.target.value)}
                          className="w-full h-11 px-3 border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#2C150D]"
                        >
                          <option value="Fresher">Fresher (0–6 Months)</option>
                          <option value="1–3 Years">1–3 Years</option>
                          <option value="3–5 Years">3–5 Years</option>
                          <option value="5+ Years">5+ Years</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="career-email" className="text-xs font-semibold text-[#411902]">
                          Email (optional)
                        </label>
                        <input
                          id="career-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full h-11 px-3 border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#2C150D]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="career-note" className="text-xs font-semibold text-[#411902]">
                        Short Note (optional)
                      </label>
                      <textarea
                        id="career-note"
                        rows={2}
                        value={coverNote}
                        onChange={(e) => setCoverNote(e.target.value)}
                        placeholder="Tell us about your skills or availability..."
                        className="w-full p-3 border border-[#D7C2B9] bg-white text-sm text-[#1D1B17] focus:outline-none focus:border-[#2C150D] resize-none"
                      />
                    </div>

                    {/* Secure Cloud Resume / Photo Upload */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#411902] flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 text-[#8C6423]" />
                        <span>Resume / CV PDF or Photo (optional, max 5 MB)</span>
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          if (f && f.size > 5 * 1024 * 1024) {
                            setFormError('Resume file must be under 5 MB.');
                            e.target.value = '';
                            return;
                          }
                          setFormError(null);
                          setResumeFile(f);
                        }}
                        className="hidden"
                      />
                      {resumeFile ? (
                        <div className="flex items-center justify-between gap-2 px-3 py-2.5 border border-[#C9A24B] bg-[#FFF8EB] text-xs">
                          <span className="truncate font-medium text-[#2C150D]">
                            {resumeFile.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setResumeFile(null);
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            aria-label="Remove resume file"
                            className="p-1 text-[#7A6153] hover:text-[#2C150D] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full h-11 px-3 border border-dashed border-[#BFA799] bg-[#FAF4EC] hover:bg-[#F3E9DB] text-xs font-semibold text-[#411902] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <FileUp className="w-4 h-4 text-[#8C6423] shrink-0" />
                          <span>Upload PDF Resume or Photo</span>
                        </button>
                      )}
                      {submitting && uploadPct > 0 && (
                        <p className="text-[11px] font-medium text-[#8C6423]">
                          {uploadStage || 'Uploading...'} ({uploadPct}%)
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full h-12 bg-[#2C150D] hover:bg-[#411902] disabled:opacity-60 text-[#F5D8A8] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Send className="w-4 h-4 shrink-0" />
                      <span>{submitting ? 'Submitting Application...' : 'Submit Application'}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
