import { useMemo, useState } from 'react';
import { Loader2, RefreshCw, Save, X } from 'lucide-react';
import { attendanceFetch } from '../utils/attendanceApi';
import { saveStaffToCloud } from '../utils/attendancePersistence';
import type { AttendanceEmployee, WorkSchedule } from '../types/attendance';

interface EditStaffModalProps {
  employee: AttendanceEmployee;
  allEmployees: AttendanceEmployee[];
  outletNames: string[];
  schedules: WorkSchedule[];
  departmentPresets: string[];
  designationPresets: string[];
  generateUniqueStaffId: (outletName?: string) => string;
  onClose: () => void;
  onSaved: (updated: AttendanceEmployee) => void;
  onRequireUnlock: () => void;
  onCloudWarning?: (message: string) => void;
}

export function EditStaffModal({
  employee,
  allEmployees,
  outletNames,
  schedules,
  departmentPresets,
  designationPresets,
  generateUniqueStaffId,
  onClose,
  onSaved,
  onRequireUnlock,
  onCloudWarning,
}: EditStaffModalProps) {
  const [form, setForm] = useState({
    name: employee.name,
    employeeCode: employee.employeeCode,
    outletName: employee.outletName,
    department: employee.department,
    designation: employee.designation,
    scheduleId: employee.scheduleId,
    whatsappPhone: employee.whatsappPhone || '',
    email: employee.email || '',
    baseMonthlySalary: String(employee.baseMonthlySalary || ''),
    active: employee.active,
    alternativeVerificationAllowed: employee.alternativeVerificationAllowed,
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const duplicateMatch = useMemo(() => {
    const code = form.employeeCode.trim().toUpperCase();
    if (!code) return null;
    return allEmployees.find(
      (e) => e.id !== employee.id && e.employeeCode.trim().toUpperCase() === code
    );
  }, [allEmployees, employee.id, form.employeeCode]);

  const handleSave = async () => {
    setErrorMsg('');
    if (form.name.trim().length < 2) {
      setErrorMsg('Full name must be at least 2 characters.');
      return;
    }
    if (form.employeeCode.trim().length < 2) {
      setErrorMsg('Unique Staff ID is required.');
      return;
    }
    if (duplicateMatch) {
      setErrorMsg(`Staff ID "${form.employeeCode}" is already used by ${duplicateMatch.name}.`);
      return;
    }

    setSaving(true);
    try {
      const nextPayload = {
        name: form.name.trim(),
        employeeCode: form.employeeCode.trim().toUpperCase(),
        outletName: form.outletName,
        department: form.department.trim(),
        designation: form.designation.trim(),
        role: form.designation.trim(),
        scheduleId: form.scheduleId,
        whatsappPhone: form.whatsappPhone.trim(),
        email: form.email.trim(),
        baseMonthlySalary: Number(form.baseMonthlySalary || 0),
        active: form.active,
        alternativeVerificationAllowed: form.alternativeVerificationAllowed,
      };
      const res = await attendanceFetch<{
        ok: boolean;
        locked?: boolean;
        employee?: AttendanceEmployee;
        error?: string;
      }>(`/staff/${encodeURIComponent(employee.id)}`, {
        method: 'PATCH',
        body: nextPayload,
      }).catch((err) => ({
        ok: false,
        status: 0,
        data: {
          ok: false,
          locked: false,
          employee: undefined as AttendanceEmployee | undefined,
          error: err instanceof Error ? err.message : 'Network error.',
        },
      }));
      if (res.status === 423 || res.data.locked) {
        onRequireUnlock();
        return;
      }
      if (!res.ok && (res.status === 400 || res.status === 409 || res.status === 403)) {
        setErrorMsg(res.data.error || 'Could not update staff details.');
        return;
      }
      const updatedEmp: AttendanceEmployee = {
        ...(res.ok && res.data.employee ? res.data.employee : employee),
        ...nextPayload,
        staffId: nextPayload.employeeCode,
        status: nextPayload.active ? 'ACTIVE' : 'INACTIVE',
        updatedAtIso: new Date().toISOString(),
      };
      const cloudSave = await saveStaffToCloud(updatedEmp);
      if (!cloudSave.ok) {
        onCloudWarning?.(
          `Firestore write failed at ${cloudSave.collectionPath} (${cloudSave.errorCode || 'error'}: ${cloudSave.errorMessage || 'rejected'}). Please retry while online.`
        );
      } else if (!res.ok) {
        onCloudWarning?.(
          `Server sync deferred (HTTP ${res.status || 'offline'}). Saved staff edits directly to Firestore ${cloudSave.collectionPath}.`
        );
      }
      onSaved(updatedEmp);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#FFFDF9] border border-[#3E2723]/15 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-[#2C160C] px-6 py-4 text-[#FBF6EE]">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D4A359]">
              Admin-Protected Staff Editor
            </p>
            <h3 className="text-lg font-bold">
              Edit Staff Details — {employee.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[#FBF6EE]/75 hover:bg-white/10 hover:text-white transition cursor-pointer"
            aria-label="Close edit staff modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-rose-900 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3.5 py-2.5 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                Unique Staff ID <span className="text-rose-600">*</span>
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={form.employeeCode}
                  onChange={(e) =>
                    setForm({ ...form, employeeCode: e.target.value.toUpperCase() })
                  }
                  className={`flex-1 min-w-0 rounded-xl border px-3 py-2.5 font-mono font-semibold text-[#2C160C] focus:outline-none focus:ring-2 ${
                    duplicateMatch
                      ? 'border-rose-400 bg-rose-50 focus:ring-rose-300'
                      : 'border-[#3E2723]/20 bg-[#FBF6EE] focus:ring-[#C98E40]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      employeeCode: generateUniqueStaffId(p.outletName),
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[#C98E40]/50 bg-[#FBF6EE] px-2.5 py-2 text-[11px] font-bold text-[#6B3E1E] hover:bg-[#F3E7D4] cursor-pointer shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Auto
                </button>
              </div>
              {duplicateMatch && (
                <p className="mt-1 text-[10px] font-semibold text-rose-700">
                  Already used by {duplicateMatch.name}.
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                Outlet / Branch
              </label>
              <select
                value={form.outletName}
                onChange={(e) => setForm({ ...form, outletName: e.target.value })}
                className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2.5 text-[#2C160C] focus:outline-none focus:ring-2 focus:ring-[#C98E40]"
              >
                {Array.from(new Set([...outletNames, form.outletName])).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                Department
              </label>
              <input
                type="text"
                list="oms-edit-dept-presets"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2.5 text-[#2C160C]"
              />
              <datalist id="oms-edit-dept-presets">
                {departmentPresets.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                Designation / Role
              </label>
              <input
                type="text"
                list="oms-edit-desig-presets"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2.5 text-[#2C160C]"
              />
              <datalist id="oms-edit-desig-presets">
                {designationPresets.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                Shift Schedule
              </label>
              <select
                value={form.scheduleId}
                onChange={(e) => setForm({ ...form, scheduleId: e.target.value })}
                className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2.5 text-[#2C160C]"
              >
                {schedules.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.shiftStartIst}–{s.shiftEndIst} IST · Grace {s.lateGraceMinutes}m)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                value={form.whatsappPhone}
                onChange={(e) => setForm({ ...form, whatsappPhone: e.target.value })}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 text-[#2C160C]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="staff@onemorescoop.in"
                className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 text-[#2C160C]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#2C160C] mb-1">
                Monthly Base Salary (₹)
              </label>
              <input
                type="number"
                min="0"
                value={form.baseMonthlySalary}
                onChange={(e) => setForm({ ...form, baseMonthlySalary: e.target.value })}
                className="w-full rounded-xl border border-[#3E2723]/20 bg-[#FBF6EE] px-3 py-2 text-[#2C160C]"
              />
            </div>

            <div className="flex flex-col justify-end gap-2">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#2C160C]">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                Staff Profile Active
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[#4E342E]">
                <input
                  type="checkbox"
                  checked={form.alternativeVerificationAllowed}
                  onChange={(e) =>
                    setForm({ ...form, alternativeVerificationAllowed: e.target.checked })
                  }
                />
                Allow non-biometric fallback
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#3E2723]/10">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#3E2723]/20 px-4 py-2.5 text-xs font-semibold text-[#3E2723] hover:bg-[#F5ECE0] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || Boolean(duplicateMatch)}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2C160C] px-5 py-2.5 text-xs font-bold text-[#FBF6EE] hover:bg-[#3E2723] disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D4A359]" /> : <Save className="h-3.5 w-3.5 text-[#D4A359]" />}
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
