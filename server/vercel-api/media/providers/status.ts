import {
  ensureMethod,
  getCloudinaryEnv,
  getImageKitEnv,
  getR2Env,
  MEDIA_UPLOADER_ROLES,
  sendJson,
  setNoStoreHeaders,
  verifyStaffRequest,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../../_lib/shared.js';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['GET'])) return;
  setNoStoreHeaders(res);

  try {
    const authCheck = await verifyStaffRequest(req);
    if (!authCheck.ok) {
      sendJson(res, authCheck.status, { ok: false, error: authCheck.error });
      return;
    }

    const cloud = getCloudinaryEnv();
    const r2 = getR2Env();
    const ik = getImageKitEnv();
    const gcsBucket = (
      process.env.VITE_FIREBASE_STORAGE_BUCKET ||
      process.env.FIREBASE_STORAGE_BUCKET ||
      ''
    ).trim();

    sendJson(res, 200, {
      ok: true,
      canUpload: authCheck.isOwner || MEDIA_UPLOADER_ROLES.has(authCheck.role),
      canDelete: authCheck.isOwner,
      providers: [
        {
          id: 'cloudinary',
          name: 'Cloudinary',
          configured: cloud.configured,
          verifiedMode: cloud.configured ? 'Signed direct upload (SHA-1)' : 'Missing server secrets',
          missingEnvVars: cloud.missing,
          storageHint: 'Free tier: 25 GB credits/mo · Fast auto-optimization CDN',
          maxFileSizeMb: { image: 15, video: 100, document: 25 },
          publicHostHint: cloud.configured ? `res.cloudinary.com/${cloud.cloudName}` : '',
          optional: false,
        },
        {
          id: 'cloudflare-r2',
          name: 'Cloudflare R2',
          configured: r2.configured,
          verifiedMode: r2.configured ? 'AWS SigV4 presigned PUT (5 min)' : 'Missing server secrets',
          missingEnvVars: r2.missing,
          storageHint: 'Free tier: 10 GB storage + zero egress bandwidth fees',
          maxFileSizeMb: { image: 15, video: 100, document: 25 },
          publicHostHint: r2.configured ? r2.publicBaseUrl : '',
          optional: false,
        },
        {
          id: 'imagekit',
          name: 'ImageKit',
          configured: ik.configured,
          verifiedMode: ik.configured ? 'HMAC-SHA1 signed direct upload' : 'Missing server secrets',
          missingEnvVars: ik.missing,
          storageHint: 'Free tier: 20 GB bandwidth/mo · Real-time resize & WebP CDN',
          maxFileSizeMb: { image: 15, video: 100, document: 25 },
          publicHostHint: ik.configured
            ? ik.urlEndpoint || 'ik.imagekit.io (auto from upload response)'
            : '',
          optional: false,
        },
        {
          id: 'google-bucket',
          name: 'Google Cloud Storage Bucket',
          configured: Boolean(gcsBucket),
          verifiedMode: gcsBucket
            ? 'Optional client SDK bucket (only when manually selected)'
            : 'Configured inside Admin Settings → Google Bucket card',
          missingEnvVars: gcsBucket ? [] : ['Google Bucket Settings (optional)'],
          storageHint: 'Optional Blaze Plan bucket — never auto-selected',
          maxFileSizeMb: { image: 15, video: 25, document: 25 },
          publicHostHint: gcsBucket,
          optional: true,
        },
      ],
    });
  } catch (err) {
    console.error('Cloud media providers status error:', err);
    sendJson(res, 500, { ok: false, error: 'Failed to check cloud storage providers.' });
  }
}
