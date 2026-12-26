import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  IndianRupee,
  Plus,
  Receipt,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOms } from '../context/OmsContext';
import {
  getProjectSubcollectionsSnapshot,
  refreshEventProjects,
  subscribeEventProjects,
} from '../services/eventManagementService';
import {
  computeProjectFinancialSummary,
  recalculateQuotationTotals,
  refreshPaymentLedger,
  refreshQuotations,
  savePaymentLedgerEntry,
  saveQuotation,
  subscribePaymentLedger,
  subscribeQuotations,
} from '../services/quotationPaymentService';
import { refreshVendors, subscribeVendors } from '../services/vendorVenueService';
import {
  EventProjectDoc,
  PaymentLedgerEntryDoc,
  QuotationDoc,
  QuotationLineItem,
  QuotationStatus,
  VendorProfileDoc,
} from '../types/oms';
import {
  downloadQuotationPdf,
  hostQuotationPdfAndBuildShareUrls,
} from '../utils/pdfQuotationEngine';

export const QuotationsPaymentsScreen: React.FC = () => {
  const { firebaseUser, userProfile } = useAuth();
  const { outlets, settings, showToast } = useOms();

  const [tab, setTab] = useState<'quotations' | 'ledger'>('quotations');
  const [projects, setProjects] = useState<EventProjectDoc[]>([]);
  const [quotes, setQuotes] = useState<QuotationDoc[]>([]);
  const [ledger, setLedger] = useState<PaymentLedgerEntryDoc[]>([]);
  const [vendors, setVendors] = useState<VendorProfileDoc[]>([]);

  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [draftQuote, setDraftQuote] = useState<QuotationDoc | null>(null);
  const [shareLinks, setShareLinks] = useState<{ pdfUrl: string; whatsappUrl: string } | null>(
    null
  );
  const [sharingPdf, setSharingPdf] = useState(false);

  // Payment Form
  const [payForm, setPayForm] = useState({
    direction: 'client_receipt' as 'client_receipt' | 'vendor_payout',
    projectId: '',
    quoteId: '',
    vendorId: '',
    partyName: '',
    amountInr: 25000,
    paymentMode: 'UPI' as PaymentLedgerEntryDoc['paymentMode'],
    referenceNo: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    milestoneLabel: 'Booking Advance (Block Dates & Venue)',
    notes: '',
  });
  const [refreshingCloud, setRefreshingCloud] = useState(false);

  useEffect(() => {
    const u1 = subscribeEventProjects({}, (rows) => {
      setProjects(rows);
      setSelectedProjectId((prev) => prev || rows[0]?.id || '');
      setPayForm((p) => ({ ...p, projectId: p.projectId || rows[0]?.id || '' }));
    });
    const u2 = subscribeQuotations({}, setQuotes);
    const u3 = subscribePaymentLedger({}, setLedger);
    const u4 = subscribeVendors(setVendors);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

  const uid = firebaseUser?.uid || 'local_admin';
  const activeProject = projects.find((p) => p.id === selectedProjectId) || null;
  const projectQuotes = useMemo(
    () => quotes.filter((q) => q.projectId === selectedProjectId),
    [quotes, selectedProjectId]
  );

  const buildFreshQuoteFromProject = (proj: EventProjectDoc, nextVersion = 1): QuotationDoc => {
    const sub = getProjectSubcollectionsSnapshot(proj.id);
    const fnMap = new Map(sub.functions.map((f) => [f.id, f.functionName]));
    const nowIso = new Date().toISOString();

    const rawItems: QuotationLineItem[] = sub.serviceSelections.map((s) => ({
      id: `ql_${s.id}`,
      functionId: s.functionId,
      functionName: fnMap.get(s.functionId) || 'Main Function',
      catalogueItemId: s.catalogueItemId,
      title: s.titleSnapshot,
      description: [s.variantLabel, s.addonsSummary].filter(Boolean).join(' • ') || undefined,
      pricingType: s.pricingTypeSnapshot,
      unitLabel: s.unitLabelSnapshot,
      qty: s.qty,
      unitRateInr: s.unitRateInr,
      gstRatePercent: s.gstRatePercent,
      taxMode: 'exclusive',
      isOptional: false,
      lineSubtotalInr: 0,
      lineTaxInr: 0,
      lineTotalInr: 0,
    }));

    const calc = recalculateQuotationTotals({
      items: rawItems,
      additionalCharges: [],
      discountType: 'flat',
      discountValue: 0,
      gstSupplyType: 'intra_state',
    });

    return {
      id: `qt_${Date.now().toString(36)}`,
      quoteNumber: `QT-${(proj.projectCode || proj.id || 'EVENT').replace(/^EVT-/, '')}`,
      version: nextVersion,
      projectId: proj.id,
      ...(proj.linkedEnquiryId ? { enquiryId: proj.linkedEnquiryId } : {}),
      clientUid: proj.clientUid,
      clientName: proj.clientName,
      clientPhone: proj.clientPhone,
      ...(proj.clientEmail ? { clientEmail: proj.clientEmail } : {}),
      eventTitle: proj.title,
      eventDateRange:
        proj.endDate && proj.endDate !== proj.startDate
          ? `${proj.startDate} to ${proj.endDate}`
          : proj.startDate,
      venueName: proj.primaryVenueName,
      gstSupplyType: 'intra_state',
      items: calc.items,
      additionalCharges: [],
      discountType: 'flat',
      discountValue: 0,
      discountReason: '',
      subtotalInr: calc.subtotalInr,
      discountAmountInr: calc.discountAmountInr,
      additionalChargesTotalInr: calc.additionalChargesTotalInr,
      taxableValueInr: calc.taxableValueInr,
      cgstInr: calc.cgstInr,
      sgstInr: calc.sgstInr,
      igstInr: calc.igstInr,
      grandTotalInr: calc.grandTotalInr,
      optionalItemsTotalInr: calc.optionalItemsTotalInr,
      milestones: calc.milestones,
      termsAndConditions:
        '1. Dates and live counters are locked strictly upon receipt of 30% booking advance. 2. Final guest count must be confirmed 72 hours prior to each function. 3. Venue power, water access, and kitchen prep zone to be provided by venue/host unless separately billed. 4. Any last-minute on-site additions are billed separately in final settlement.',
      validUntilDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      status: 'Draft',
      clientApprovalStatus: 'Pending',
      createdByUid: uid,
      updatedByUid: uid,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  };

  const applyRecalculation = (next: QuotationDoc): QuotationDoc => {
    const calc = recalculateQuotationTotals({
      items: next.items,
      additionalCharges: next.additionalCharges,
      discountType: next.discountType,
      discountValue: next.discountValue,
      gstSupplyType: next.gstSupplyType,
      milestones: next.milestones,
    });
    return {
      ...next,
      ...calc,
    };
  };

  const projectSummary = useMemo(
    () => computeProjectFinancialSummary(selectedProjectId, quotes, ledger),
    [selectedProjectId, quotes, ledger]
  );

  const handleSaveDraftQuote = async (statusOverride?: QuotationStatus) => {
    if (!draftQuote) return;
    const finalized = applyRecalculation({
      ...draftQuote,
      status: statusOverride || draftQuote.status,
    });
    setDraftQuote(finalized);
    await saveQuotation(finalized);
    showToast(`Saved ${finalized.quoteNumber} v${finalized.version} (${finalized.status})`);
  };

  const handleShareWhatsApp = async () => {
    if (!draftQuote) return;
    setSharingPdf(true);
    try {
      const links = await hostQuotationPdfAndBuildShareUrls(draftQuote, outlets[0], settings);
      setShareLinks(links);
      showToast('Hosted A4 Quotation PDF & generated WhatsApp link!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF hosting failed');
    } finally {
      setSharingPdf(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProj = projects.find((p) => p.id === payForm.projectId);
    if (!targetProj) {
      showToast('Select an Event Project first.');
      return;
    }
    const vendor = vendors.find((v) => v.id === payForm.vendorId);
    const nowIso = new Date().toISOString();
    const entry: PaymentLedgerEntryDoc = {
      id: `pay_${Date.now().toString(36)}`,
      receiptCode: `RCP-${Math.floor(10000 + Math.random() * 90000)}`,
      direction: payForm.direction,
      projectId: targetProj.id,
      projectTitle: targetProj.title,
      ...(payForm.quoteId ? { quoteId: payForm.quoteId } : {}),
      ...(payForm.direction === 'vendor_payout' && vendor
        ? { vendorId: vendor.id, vendorName: vendor.businessName }
        : {}),
      clientUid: targetProj.clientUid,
      partyName:
        payForm.partyName.trim() ||
        (payForm.direction === 'vendor_payout' && vendor
          ? vendor.businessName
          : targetProj.clientName),
      amountInr: Math.max(1, Number(payForm.amountInr) || 0),
      paymentMode: payForm.paymentMode,
      ...(payForm.referenceNo.trim() ? { referenceNo: payForm.referenceNo.trim() } : {}),
      paymentDate: payForm.paymentDate,
      ...(payForm.milestoneLabel.trim() ? { milestoneLabel: payForm.milestoneLabel.trim() } : {}),
      status: 'Verified',
      ...(payForm.notes.trim() ? { notes: payForm.notes.trim() } : {}),
      recordedByUid: uid,
      recordedByName: userProfile?.displayName || 'Accounts Desk',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    await savePaymentLedgerEntry(entry);
    setPayForm((prev) => ({ ...prev, referenceNo: '', notes: '' }));
    showToast(`Recorded ${entry.receiptCode} (₹${entry.amountInr.toLocaleString('en-IN')})`);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-stone-100">
          <button
            type="button"
            onClick={() => setTab('quotations')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'quotations' ? 'bg-[#411902] text-white shadow-xs' : 'text-stone-600'
            }`}
          >
            <FileText className="w-3.5 h-3.5" /> Quotations &amp; A4 Proposals ({quotes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'ledger' ? 'bg-[#411902] text-white shadow-xs' : 'text-stone-600'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" /> Client Receipts &amp; Vendor Payouts ({ledger.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              setDraftQuote(null);
              setShareLinks(null);
            }}
            className="px-3 py-2 rounded-lg border border-stone-300 text-xs font-semibold bg-white min-w-[240px]"
          >
            <option value="">-- Select Event Project --</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectCode} — {p.title} ({p.clientName})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={refreshingCloud}
            onClick={async () => {
              setRefreshingCloud(true);
              try {
                await Promise.all([
                  refreshEventProjects(true),
                  refreshQuotations(true),
                  refreshPaymentLedger(true),
                  refreshVendors(true),
                ]);
                showToast('Quotations, payments, projects & vendors refreshed.');
              } finally {
                setRefreshingCloud(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-[#411902] cursor-pointer disabled:opacity-50"
            title="Refresh from Firestore"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingCloud ? 'animate-spin' : ''}`} />
            {refreshingCloud ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Financial Snapshot Strip for Active Project */}
      {selectedProjectId && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            { label: 'Active Quote Value', value: projectSummary.activeQuoteTotalInr, tone: 'text-[#411902]' },
            { label: 'Client Received', value: projectSummary.clientReceivedInr, tone: 'text-emerald-700' },
            { label: 'Pending Client Balance', value: projectSummary.clientBalanceInr, tone: 'text-amber-700' },
            { label: 'Vendor Payouts', value: projectSummary.vendorPaidInr, tone: 'text-[#A5374F]' },
            { label: 'Net Cash Margin', value: projectSummary.netCashPositionInr, tone: 'text-stone-800' },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-white rounded-xl border border-stone-200 p-3.5">
              <span className="text-[10px] font-bold uppercase text-stone-500 block">
                {kpi.label}
              </span>
              <span className={`font-mono text-lg font-bold tabular-nums ${kpi.tone}`}>
                ₹{kpi.value.toLocaleString('en-IN')}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* TAB 1: QUOTATIONS BUILDER */}
      {tab === 'quotations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Existing Quotes List for Selected Project */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#411902]">Proposal Versions</h3>
              {activeProject && (
                <button
                  type="button"
                  onClick={() => {
                    const nextV =
                      projectQuotes.reduce((max, q) => Math.max(max, q.version), 0) + 1;
                    setDraftQuote(buildFreshQuoteFromProject(activeProject, nextV));
                    setShareLinks(null);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" /> Import From Event
                </button>
              )}
            </div>

            {projectQuotes.length === 0 ? (
              <p className="text-xs text-stone-500 py-6 text-center">
                {activeProject
                  ? 'No proposals yet. Click "Import From Event" to generate an itemized quotation from your event functions.'
                  : 'Select an Event Project from the top bar first.'}
              </p>
            ) : (
              <div className="space-y-2">
                {projectQuotes.map((q) => (
                  <div
                    key={q.id}
                    onClick={() => {
                      setDraftQuote(q);
                      setShareLinks(null);
                    }}
                    className={`p-3 rounded-xl border cursor-pointer transition ${
                      draftQuote?.id === q.id
                        ? 'border-[#411902] bg-[#FFF8F0]'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-mono text-xs font-bold text-[#A5374F]">
                        {q.quoteNumber} • v{q.version}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border text-[10px] font-bold">
                        {q.status}
                      </span>
                    </div>
                    <p className="font-mono text-sm font-bold text-[#411902] mt-1">
                      ₹{q.grandTotalInr.toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {q.items.length} services • Valid {q.validUntilDate}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Active Quotation Editor + A4 PDF */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            {!draftQuote ? (
              <div className="py-16 text-center space-y-2 text-stone-500 text-xs">
                <FileText className="w-8 h-8 mx-auto text-stone-300" />
                <p>Select a quotation on the left or click "Import From Event" to draft a new version.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#A5374F]">
                      {draftQuote.quoteNumber} • Version {draftQuote.version}
                    </span>
                    <h3 className="font-bold text-lg text-[#411902]">{draftQuote.eventTitle}</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadQuotationPdf(draftQuote, outlets[0], settings)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-bold text-[#411902] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> A4 PDF
                    </button>
                    <button
                      type="button"
                      disabled={sharingPdf}
                      onClick={handleShareWhatsApp}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> {sharingPdf ? 'Hosting...' : 'WhatsApp PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveDraftQuote()}
                      className="px-4 py-2 rounded-lg bg-[#411902] text-white text-xs font-bold cursor-pointer"
                    >
                      Save Version
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveDraftQuote('Sent to Client')}
                      className="px-4 py-2 rounded-lg bg-[#A5374F] text-white text-xs font-bold cursor-pointer"
                    >
                      Mark Sent to Client
                    </button>
                  </div>
                </div>

                {shareLinks && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-900">
                      A4 PDF Link Ready! Open WhatsApp or copy link for {draftQuote.clientName}:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={shareLinks.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-700 text-white font-bold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Open WhatsApp Share
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(shareLinks.pdfUrl);
                          showToast('PDF URL copied!');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-emerald-300 font-semibold text-emerald-900 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy PDF Link
                      </button>
                    </div>
                  </div>
                )}

                {/* Tax / Discount / Status Settings */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                      GST Supply Type
                    </label>
                    <select
                      value={draftQuote.gstSupplyType}
                      onChange={(e) =>
                        setDraftQuote(
                          applyRecalculation({
                            ...draftQuote,
                            gstSupplyType: e.target.value as 'intra_state' | 'inter_state',
                          })
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white"
                    >
                      <option value="intra_state">Intra-State (CGST + SGST)</option>
                      <option value="inter_state">Inter-State (IGST)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                      Discount
                    </label>
                    <div className="flex gap-1">
                      <select
                        value={draftQuote.discountType}
                        onChange={(e) =>
                          setDraftQuote(
                            applyRecalculation({
                              ...draftQuote,
                              discountType: e.target.value as 'flat' | 'percent',
                            })
                          )
                        }
                        className="w-20 px-1.5 py-1.5 rounded-lg border bg-white"
                      >
                        <option value="flat">₹</option>
                        <option value="percent">%</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={draftQuote.discountValue}
                        onChange={(e) =>
                          setDraftQuote(
                            applyRecalculation({
                              ...draftQuote,
                              discountValue: Math.max(0, Number(e.target.value) || 0),
                            })
                          )
                        }
                        className="flex-1 px-2 py-1.5 rounded-lg border font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                      Valid Until
                    </label>
                    <input
                      type="date"
                      value={draftQuote.validUntilDate}
                      onChange={(e) =>
                        setDraftQuote({ ...draftQuote, validUntilDate: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-stone-500 mb-1">
                      Quote Status
                    </label>
                    <select
                      value={draftQuote.status}
                      onChange={(e) =>
                        setDraftQuote({
                          ...draftQuote,
                          status: e.target.value as QuotationStatus,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-white font-semibold"
                    >
                      <option value="Draft">Draft</option>
                      <option value="Sent to Client">Sent to Client</option>
                      <option value="Revision Requested">Revision Requested</option>
                      <option value="Approved by Client">Approved by Client</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>

                {/* Line Items Table */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-stone-500">
                      Itemized Proposal Lines ({draftQuote.items.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const extra: QuotationLineItem = {
                          id: `ql_${Date.now().toString(36)}`,
                          functionId: 'custom',
                          functionName: 'General Production',
                          title: 'Custom Production / Add-On Service',
                          pricingType: 'fixed_price',
                          unitLabel: 'fixed',
                          qty: 1,
                          unitRateInr: 5000,
                          gstRatePercent: 18,
                          taxMode: 'exclusive',
                          isOptional: false,
                          lineSubtotalInr: 5000,
                          lineTaxInr: 900,
                          lineTotalInr: 5900,
                        };
                        setDraftQuote(
                          applyRecalculation({
                            ...draftQuote,
                            items: [...draftQuote.items, extra],
                          })
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-stone-100 hover:bg-stone-200 text-xs font-bold text-[#411902] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Manual Line
                    </button>
                  </div>

                  {draftQuote.items.map((line, idx) => (
                    <div
                      key={line.id}
                      className="p-2.5 rounded-xl border border-stone-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
                    >
                      <div className="sm:col-span-4 space-y-1">
                        <input
                          type="text"
                          value={line.title}
                          onChange={(e) => {
                            const copy = [...draftQuote.items];
                            copy[idx] = { ...line, title: e.target.value };
                            setDraftQuote(applyRecalculation({ ...draftQuote, items: copy }));
                          }}
                          className="w-full px-2 py-1 rounded border font-semibold"
                        />
                        <input
                          type="text"
                          value={line.functionName}
                          onChange={(e) => {
                            const copy = [...draftQuote.items];
                            copy[idx] = { ...line, functionName: e.target.value };
                            setDraftQuote(applyRecalculation({ ...draftQuote, items: copy }));
                          }}
                          placeholder="Function"
                          className="w-full px-2 py-0.5 rounded border text-[11px] text-stone-500"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          min={1}
                          value={line.qty}
                          onChange={(e) => {
                            const copy = [...draftQuote.items];
                            copy[idx] = { ...line, qty: Math.max(1, Number(e.target.value) || 1) };
                            setDraftQuote(applyRecalculation({ ...draftQuote, items: copy }));
                          }}
                          className="w-full px-2 py-1 rounded border font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          min={0}
                          value={line.unitRateInr}
                          onChange={(e) => {
                            const copy = [...draftQuote.items];
                            copy[idx] = {
                              ...line,
                              unitRateInr: Math.max(0, Number(e.target.value) || 0),
                            };
                            setDraftQuote(applyRecalculation({ ...draftQuote, items: copy }));
                          }}
                          className="w-full px-2 py-1 rounded border font-mono"
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <input
                          type="number"
                          min={0}
                          max={28}
                          value={line.gstRatePercent}
                          onChange={(e) => {
                            const copy = [...draftQuote.items];
                            copy[idx] = {
                              ...line,
                              gstRatePercent: Math.max(0, Number(e.target.value) || 0),
                            };
                            setDraftQuote(applyRecalculation({ ...draftQuote, items: copy }));
                          }}
                          className="w-full px-1.5 py-1 rounded border font-mono"
                          title="GST %"
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-center justify-between">
                        <label className="inline-flex items-center gap-1 text-[10px]">
                          <input
                            type="checkbox"
                            checked={line.isOptional}
                            onChange={(e) => {
                              const copy = [...draftQuote.items];
                              copy[idx] = { ...line, isOptional: e.target.checked };
                              setDraftQuote(applyRecalculation({ ...draftQuote, items: copy }));
                            }}
                          />
                          Opt
                        </label>
                        <span className="font-mono font-bold text-[#411902]">
                          ₹{Math.round(line.lineTotalInr).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftQuote(
                              applyRecalculation({
                                ...draftQuote,
                                items: draftQuote.items.filter((x) => x.id !== line.id),
                              })
                            )
                          }
                          className="text-rose-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Totals Bar */}
                <div className="rounded-xl bg-[#FFF8F0] border border-[#D7A16B]/50 p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="space-y-0.5 text-stone-600">
                    <div>Taxable Base: ₹{draftQuote.taxableValueInr.toLocaleString('en-IN')}</div>
                    <div>
                      {draftQuote.gstSupplyType === 'inter_state'
                        ? `IGST: ₹${draftQuote.igstInr.toLocaleString('en-IN')}`
                        : `CGST ₹${draftQuote.cgstInr.toLocaleString('en-IN')} + SGST ₹${draftQuote.sgstInr.toLocaleString('en-IN')}`}
                    </div>
                    {draftQuote.optionalItemsTotalInr > 0 && (
                      <div>
                        Optional Extras: ₹{draftQuote.optionalItemsTotalInr.toLocaleString('en-IN')}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase text-stone-500 block">
                      Grand Proposal Total
                    </span>
                    <span className="font-mono text-2xl font-bold text-[#411902] tabular-nums">
                      ₹{draftQuote.grandTotalInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CLIENT RECEIPTS & VENDOR PAYOUT LEDGER */}
      {tab === 'ledger' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Entry Form */}
          <form
            onSubmit={handleRecordPayment}
            className="lg:col-span-4 bg-white rounded-2xl border border-stone-200 p-4 space-y-3 text-xs"
          >
            <h3 className="font-bold text-sm text-[#411902] flex items-center gap-1.5">
              <IndianRupee className="w-4 h-4 text-[#A5374F]" /> Record Verified Cash / UPI / Bank Entry
            </h3>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100">
              <button
                type="button"
                onClick={() => setPayForm({ ...payForm, direction: 'client_receipt' })}
                className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                  payForm.direction === 'client_receipt' ? 'bg-emerald-700 text-white' : 'text-stone-600'
                }`}
              >
                Client Receipt
              </button>
              <button
                type="button"
                onClick={() => setPayForm({ ...payForm, direction: 'vendor_payout' })}
                className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                  payForm.direction === 'vendor_payout' ? 'bg-[#A5374F] text-white' : 'text-stone-600'
                }`}
              >
                Vendor Payout
              </button>
            </div>

            <select
              required
              value={payForm.projectId}
              onChange={(e) => setPayForm({ ...payForm, projectId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border bg-white"
            >
              <option value="">-- Select Event Project --</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectCode} — {p.title}
                </option>
              ))}
            </select>

            {payForm.direction === 'vendor_payout' && (
              <select
                value={payForm.vendorId}
                onChange={(e) => {
                  const v = vendors.find((x) => x.id === e.target.value);
                  setPayForm({
                    ...payForm,
                    vendorId: e.target.value,
                    partyName: v?.businessName || payForm.partyName,
                  });
                }}
                className="w-full px-3 py-2 rounded-lg border bg-white"
              >
                <option value="">-- Select Partner Vendor --</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.businessName} ({v.vendorCategory})
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              value={payForm.partyName}
              onChange={(e) => setPayForm({ ...payForm, partyName: e.target.value })}
              placeholder={
                payForm.direction === 'client_receipt'
                  ? 'Payer Name (defaults to Project Client)'
                  : 'Vendor Payee Name'
              }
              className="w-full px-3 py-2 rounded-lg border"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                min={1}
                value={payForm.amountInr}
                onChange={(e) => setPayForm({ ...payForm, amountInr: Number(e.target.value) || 0 })}
                placeholder="Amount ₹"
                className="px-3 py-2 rounded-lg border font-mono font-bold"
              />
              <select
                value={payForm.paymentMode}
                onChange={(e) =>
                  setPayForm({
                    ...payForm,
                    paymentMode: e.target.value as PaymentLedgerEntryDoc['paymentMode'],
                  })
                }
                className="px-3 py-2 rounded-lg border bg-white"
              >
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer / NEFT</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={payForm.referenceNo}
                onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })}
                placeholder="UTR / Cheque / Receipt Ref"
                className="px-3 py-2 rounded-lg border font-mono"
              />
              <input
                type="date"
                value={payForm.paymentDate}
                onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                className="px-3 py-2 rounded-lg border font-mono"
              />
            </div>

            <input
              type="text"
              value={payForm.milestoneLabel}
              onChange={(e) => setPayForm({ ...payForm, milestoneLabel: e.target.value })}
              placeholder="Milestone / Purpose Note"
              className="w-full px-3 py-2 rounded-lg border"
            />

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#411902] text-white font-bold cursor-pointer"
            >
              Record Verified Ledger Entry
            </button>
          </form>

          {/* Ledger Table */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
            <h3 className="font-bold text-sm text-[#411902]">
              Recent Verified Transactions ({ledger.length})
            </h3>
            {ledger.length === 0 ? (
              <p className="text-xs text-stone-500 py-10 text-center">
                No payment receipts or vendor payouts recorded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {ledger.map((row) => (
                  <div
                    key={row.id}
                    className="p-3 rounded-xl border border-stone-200 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#411902]">
                          {row.receiptCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            row.direction === 'client_receipt'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {row.direction === 'client_receipt' ? 'Client Receipt' : 'Vendor Payout'}
                        </span>
                        <span className="text-[11px] text-stone-500">{row.paymentDate}</span>
                      </div>
                      <p className="text-xs font-semibold text-stone-800 mt-0.5">
                        {row.partyName} — {row.projectTitle}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {row.paymentMode} {row.referenceNo ? `• Ref: ${row.referenceNo}` : ''}{' '}
                        {row.milestoneLabel ? `• ${row.milestoneLabel}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`font-mono text-base font-bold tabular-nums ${
                          row.direction === 'client_receipt' ? 'text-emerald-700' : 'text-[#A5374F]'
                        }`}
                      >
                        {row.direction === 'client_receipt' ? '+' : '-'}₹
                        {row.amountInr.toLocaleString('en-IN')}
                      </span>
                      <div className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-semibold block">
                        <CheckCircle2 className="w-3 h-3" /> Verified by {row.recordedByName}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
