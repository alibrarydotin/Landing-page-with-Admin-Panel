import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AttendanceRecord, PerformancePayrollReport } from '../types/attendance';

function formatInr(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString('en-IN')}`;
}

export function downloadAttendanceCompletePdf(params: {
  report: PerformancePayrollReport;
  records: AttendanceRecord[];
  businessName?: string;
  outletName?: string;
  fromDate?: string;
  toDate?: string;
}): void {
  const {
    report,
    records,
    businessName = 'One More Scoop',
    outletName = 'All Outlets',
    fromDate,
    toDate,
  } = params;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Branded Espresso Header Banner
  doc.setFillColor(44, 22, 12);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setFillColor(212, 163, 89);
  doc.rect(0, 81, pageWidth, 3, 'F');

  doc.setTextColor(212, 163, 89);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(`${businessName.toUpperCase()}  •  AUTOMATED ATTENDANCE & PAYROLL REPORT`, 32, 28);

  doc.setTextColor(251, 246, 238);
  doc.setFontSize(20);
  doc.text(`Staff Performance, Auto-Leave & Salary Report (${report.monthKey})`, 32, 54);

  doc.setTextColor(220, 205, 188);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const rangeText =
    fromDate || toDate ? `Log Filter: ${fromDate || 'Start'} to ${toDate || 'Latest'}` : 'Log Filter: Complete Period';
  doc.text(
    `Outlet: ${outletName}   |   Working Days: ${report.elapsedWorkingDays}/${report.workingDaysInMonth}   |   ${rangeText}   |   Generated: ${report.generatedAtIst}`,
    32,
    72
  );

  // Executive Summary KPI Cards
  const kpis = [
    { label: 'Active Staff', value: String(report.summary.totalStaff) },
    { label: 'Avg Performance', value: `${report.summary.avgScore}%` },
    { label: 'Auto Leave Days', value: String(report.summary.totalAutoLeaveDays) },
    { label: 'Bonus + OT Pay', value: formatInr(report.summary.totalBonusAndOt) },
    { label: 'Leave/Late Deductions', value: formatInr(report.summary.totalDeductions) },
    { label: 'Net Payable Payroll', value: formatInr(report.summary.totalNetPay) },
  ];
  const cardGap = 10;
  const usableW = pageWidth - 64;
  const cardW = (usableW - cardGap * (kpis.length - 1)) / kpis.length;
  const cardY = 100;
  kpis.forEach((k, idx) => {
    const x = 32 + idx * (cardW + cardGap);
    doc.setFillColor(251, 246, 238);
    doc.setDrawColor(212, 163, 89);
    doc.setLineWidth(0.6);
    doc.roundedRect(x, cardY, cardW, 46, 6, 6, 'FD');

    doc.setTextColor(109, 76, 65);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(k.label.toUpperCase(), x + 10, cardY + 17);

    doc.setTextColor(44, 22, 12);
    doc.setFontSize(12);
    doc.text(k.value, x + 10, cardY + 35);
  });

  // Table 1: Staff Performance, Grade, Auto-Leave & Payroll
  doc.setTextColor(44, 22, 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Staff Performance Grading, Auto-Leave & Salary Summary', 32, 168);

  autoTable(doc, {
    startY: 176,
    margin: { left: 32, right: 32 },
    theme: 'grid',
    headStyles: {
      fillColor: [44, 22, 12],
      textColor: [251, 246, 238],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [45, 30, 22],
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [252, 248, 242],
    },
    head: [
      [
        'Staff ID',
        'Name',
        'Role / Dept',
        'Present / Done',
        'Auto Leave',
        'Late (Min)',
        'OT (Min)',
        'Score / Grade',
        'Base Salary',
        'Bonus + OT',
        'Deductions',
        'Net Pay',
      ],
    ],
    body: report.rows.map((r) => [
      r.employeeCode,
      r.name,
      `${r.designation}\n(${r.department})`,
      `${r.presentDays} / ${r.completedBothDays}`,
      String(r.autoAbsentLeaveDays),
      `${r.lateDays}d (${r.totalLateMinutes}m)`,
      `${r.overtimeMinutes}m`,
      `${r.performanceScore}%  [${r.grade}]`,
      formatInr(r.baseMonthlySalary),
      formatInr(r.attendanceBonus + r.overtimePay + r.extraIncentives),
      formatInr(r.totalDeductions),
      formatInr(r.netPay),
    ]),
    columnStyles: {
      3: { halign: 'center' },
      4: { halign: 'center' },
      5: { halign: 'center' },
      6: { halign: 'center' },
      7: { halign: 'center', fontStyle: 'bold' },
      8: { halign: 'right' },
      9: { halign: 'right' },
      10: { halign: 'right' },
      11: { halign: 'right', fontStyle: 'bold' },
    },
  });

  // Policy Footnote
  const afterTable1Y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 280;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(109, 76, 65);
  doc.text(
    `Policy Applied: Perfect Attendance Bonus ${formatInr(report.bonusPolicy.perfectAttendanceBonus)} (max ${report.bonusPolicy.maxLateDaysForBonus} late days, 0 absent)  |  Late Penalty: ${formatInr(report.bonusPolicy.latePenaltyPerIncident)}/late  |  Absent Factor: ${report.bonusPolicy.absentDeductionPerDayFactor}x/day  |  OT Multiplier: ${report.bonusPolicy.overtimeHourlyRateMultiplier}x/hr`,
    32,
    afterTable1Y + 14
  );

  // Page 2: Detailed Attendance Punch Log
  doc.addPage('a4', 'landscape');
  doc.setFillColor(44, 22, 12);
  doc.rect(0, 0, pageWidth, 42, 'F');
  doc.setTextColor(251, 246, 238);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`2. Detailed Attendance Verification Log (${records.length} Entries)`, 32, 26);

  autoTable(doc, {
    startY: 56,
    margin: { left: 32, right: 32 },
    theme: 'striped',
    headStyles: {
      fillColor: [62, 39, 35],
      textColor: [251, 246, 238],
      fontSize: 7.5,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 7,
      textColor: [45, 30, 22],
    },
    head: [
      ['Date (IST)', 'Server Time (IST)', 'Staff ID', 'Name', 'Type', 'Method / Status', 'Conf.', 'Late / Early / OT', 'Notes'],
    ],
    body: records.slice(0, 300).map((r) => [
      r.dateKeyIst,
      r.serverTimestampIst,
      r.employeeCode,
      r.employeeName,
      (r.attendanceType || 'CHECK_IN').replace('_', '-'),
      r.isLegacyRecord ? 'LEGACY WHATSAPP' : `${r.verificationMethod} / ${r.status}`,
      r.confidencePct !== null ? `${r.confidencePct}%` : '—',
      `L:${r.lateMinutes}m E:${r.earlyDepartureMinutes}m OT:${r.overtimeMinutes}m`,
      r.reason || '—',
    ]),
  });

  // Page Numbers Footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(130, 110, 95);
    doc.text(
      `${businessName} • Confidential Attendance & Payroll Report • Page ${i} of ${totalPages}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 14,
      { align: 'center' }
    );
  }

  doc.save(`one-more-scoop-attendance-report-${report.monthKey}.pdf`);
}
