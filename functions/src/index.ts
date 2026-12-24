/**
 * One More Scoop — Firebase Cloud Functions Template (Blaze Plan Optional)
 * Automatic AI Face Recognition Attendance System (replaces legacy WhatsApp OTP/QR).
 *
 * Production Note:
 * On serverless hosts (Vercel / Cloud Functions), configure Firestore Admin SDK
 * storage for `staff`, `staffFaceProfiles` (AES-256-GCM encrypted), `attendance`,
 * `attendanceReviewQueue`, `faceVerificationLogs`, and `auditLogs`.
 * Never expose `staffFaceProfiles` directly to client browsers.
 */
import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

function assertAuthorizedAdmin(auth: { uid: string; token: Record<string, unknown> } | undefined) {
  if (!auth?.uid) {
    throw new HttpsError('unauthenticated', 'Sign in as an authorized Admin first.');
  }
  const role = String(auth.token.role || '');
  const email = String(auth.token.email || '').toLowerCase();
  const owners = ['alibrary.in@gmail.com', 'hashcracker444@gmail.com'];
  if (!owners.includes(email) && !['Store Owner', 'Outlet Manager'].includes(role)) {
    throw new HttpsError('permission-denied', 'Admin attendance privileges required.');
  }
}

export const deleteStaffBiometrics = onCall(async (request) => {
  assertAuthorizedAdmin(request.auth);
  const staffId = String(request.data?.staffId || '').trim();
  if (!staffId) {
    throw new HttpsError('invalid-argument', 'staffId is required.');
  }
  await db.collection('staffFaceProfiles').doc(staffId).delete();
  await db.collection('staff').doc(staffId).set(
    {
      faceEnrolled: false,
      enrolledSampleCount: 0,
      updatedAtIso: new Date().toISOString(),
    },
    { merge: true }
  );
  await db.collection('auditLogs').add({
    actorUid: request.auth!.uid,
    actorEmail: String(request.auth!.token.email || ''),
    action: 'BIOMETRICS_DELETED',
    entityType: 'staffFaceProfiles',
    entityId: staffId,
    summary: `Permanently deleted facial embeddings for ${staffId}.`,
    serverTimestampIso: new Date().toISOString(),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return { ok: true, staffId };
});
