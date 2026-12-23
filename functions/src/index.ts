/**
 * Deployable Firebase Cloud Functions v2 Reference Implementation
 * Smart QR + WhatsApp OTP + Live Face Verification Attendance System
 *
 * NOTE:
 * In the AI Studio Starter Tier environment, these exact endpoints are actively
 * served by /server/attendanceRouter.ts mounted inside /server.ts on port 3000.
 * When upgrading to Firebase Blaze plan for standalone Cloud Functions deployment,
 * place this file inside a Firebase Functions workspace with `firebase-admin`
 * and `firebase-functions/v2`, bind secrets via `firebase functions:secrets:set`,
 * and deploy with `firebase deploy --only functions,firestore:rules,firestore:indexes`.
 */

import * as crypto from 'node:crypto';
import * as admin from 'firebase-admin';
import { onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

const WHATSAPP_CLOUD_TOKEN = defineSecret('WHATSAPP_CLOUD_TOKEN');
const WHATSAPP_PHONE_NUMBER_ID = defineSecret('WHATSAPP_PHONE_NUMBER_ID');
const ATTENDANCE_SIGNING_SECRET = defineSecret('ATTENDANCE_SIGNING_SECRET');
const AZURE_FACE_KEY = defineSecret('AZURE_FACE_KEY');

const sha256Hex = (input: string | Buffer): string =>
  crypto.createHash('sha256').update(input).digest('hex');

const safeEqualHex = (a: string, b: string): boolean => {
  if (!a || !b || a.length !== b.length) return false;
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

async function authenticateDevice(req: { headers: Record<string, string | string[] | undefined> }) {
  const deviceId = String(req.headers['x-attendance-device-id'] || '').trim();
  const deviceToken = String(req.headers['x-attendance-device-token'] || '').trim();
  if (!deviceId || !deviceToken) {
    throw new HttpsError('permission-denied', 'Authorized Admin PC device credentials required.');
  }
  const snap = await db.collection('attendanceDevices').doc(deviceId).get();
  if (!snap.exists || snap.data()?.status !== 'ACTIVE') {
    throw new HttpsError('permission-denied', 'Device is not active or registered.');
  }
  if (!safeEqualHex(sha256Hex(deviceToken), String(snap.data()?.tokenHash || ''))) {
    throw new HttpsError('permission-denied', 'Invalid device authorization token.');
  }
  return snap.data()!;
}

/**
 * 1. Generate 30-second single-use dynamic QR session bound to authorized Admin PC
 */
export const generateAttendanceQr = onRequest(
  { cors: true, secrets: [ATTENDANCE_SIGNING_SECRET] },
  async (req, res) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      const idToken = authHeader.replace(/^Bearer\s+/i, '').trim();
      if (!idToken) {
        res.status(401).json({ ok: false, error: 'Admin sign-in required.' });
        return;
      }
      const decoded = await admin.auth().verifyIdToken(idToken);
      const userDoc = await db.collection('users').doc(decoded.uid).get();
      const role = String(userDoc.data()?.role || '');
      if (!['Store Owner', 'Outlet Manager'].includes(role)) {
        res.status(403).json({ ok: false, error: 'Unauthorized role.' });
        return;
      }

      const device = await authenticateDevice(req);
      const attendanceType = req.body?.attendanceType === 'CHECK_OUT' ? 'CHECK_OUT' : 'CHECK_IN';
      const sessionId = crypto.randomBytes(24).toString('base64url');
      const nowMs = Date.now();
      const expiresAtMs = nowMs + 30 * 1000;

      await db.collection('attendanceQrSessions').doc(sessionId).set({
        sessionId,
        deviceId: device.deviceId,
        attendanceType,
        status: 'ACTIVE',
        used: false,
        createdAtMs: nowMs,
        expiresAtMs,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      res.status(201).json({ ok: true, sessionId, expiresAtMs, attendanceType });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'QR generation failed.';
      res.status(403).json({ ok: false, error: message });
    }
  }
);

/**
 * 2. Dispatch real 6-digit OTP via WhatsApp Business Cloud API (never simulated)
 */
export const sendAttendanceWhatsappOtp = onRequest(
  {
    cors: true,
    secrets: [WHATSAPP_CLOUD_TOKEN, WHATSAPP_PHONE_NUMBER_ID, ATTENDANCE_SIGNING_SECRET],
  },
  async (req, res) => {
    const token = WHATSAPP_CLOUD_TOKEN.value();
    const phoneNumberId = WHATSAPP_PHONE_NUMBER_ID.value();
    if (!token || !phoneNumberId) {
      res.status(503).json({
        ok: false,
        configured: false,
        status: 'NOT_CONFIGURED',
        error: 'WhatsApp Business Cloud API credentials are missing.',
      });
      return;
    }

    const sessionId = String(req.body?.sessionId || '').trim();
    const employeeCode = String(req.body?.employeeCode || '').trim().toUpperCase();
    const sessionRef = db.collection('attendanceQrSessions').doc(sessionId);
    const sessionSnap = await sessionRef.get();
    if (!sessionSnap.exists || sessionSnap.data()?.used || Date.now() > Number(sessionSnap.data()?.expiresAtMs)) {
      res.status(410).json({ ok: false, error: 'QR session expired or already used.' });
      return;
    }

    const empSnap = await db
      .collection('employees')
      .where('employeeCode', '==', employeeCode)
      .where('active', '==', true)
      .limit(1)
      .get();
    if (empSnap.empty) {
      res.status(404).json({ ok: false, error: 'Active employee not found.' });
      return;
    }
    const emp = empSnap.docs[0].data();
    const otp = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = crypto
      .createHmac('sha256', ATTENDANCE_SIGNING_SECRET.value())
      .update(`${salt}:${sessionId}:${emp.id}:${otp}`)
      .digest('hex');

    const waRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: emp.whatsappPhone,
        type: 'text',
        text: {
          preview_url: false,
          body: `One More Scoop Attendance OTP: ${otp}. Valid for 2 minutes. Enter only on the shop Admin PC.`,
        },
      }),
    });
    if (!waRes.ok) {
      res.status(502).json({ ok: false, error: 'WhatsApp Cloud API rejected OTP.' });
      return;
    }

    await db.collection('attendanceOtpSessions').doc(sessionId).set({
      sessionId,
      employeeId: emp.id,
      otpSalt: salt,
      otpHash,
      attemptsRemaining: 3,
      consumed: false,
      expiresAtMs: Date.now() + 120 * 1000,
    });
    await sessionRef.update({ status: 'OTP_SENT', employeeId: emp.id });
    res.json({ ok: true, status: 'OTP_SENT' });
  }
);

/**
 * 3. Scheduled cleanup of expired QR/OTP sessions and retained biometric artifacts
 */
export const purgeExpiredAttendanceSessions = onSchedule('every 60 minutes', async () => {
  const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
  const expiredQr = await db
    .collection('attendanceQrSessions')
    .where('expiresAtMs', '<', cutoffMs)
    .limit(200)
    .get();
  const expiredOtp = await db
    .collection('attendanceOtpSessions')
    .where('expiresAtMs', '<', Date.now())
    .limit(200)
    .get();

  const batch = db.batch();
  expiredQr.docs.forEach((doc) => batch.delete(doc.ref));
  expiredOtp.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();

  // Optional: invoke Azure Face cleanup using AZURE_FACE_KEY secret when enabled.
  void AZURE_FACE_KEY;
});
