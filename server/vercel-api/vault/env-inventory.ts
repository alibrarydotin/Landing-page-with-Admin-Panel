import {
  BOOTSTRAPPED_OWNER_EMAILS,
  ensureMethod,
  loadFirebaseAppletConfig,
  sendJson,
  setNoStoreHeaders,
  verifyStaffRequest,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib/shared.js';

function maskEnvVal(raw: string | undefined, isPublic: boolean): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (isPublic && val.length <= 28) return val;
  if (val.length <= 8) return '••••••••';
  return `••••••••${val.slice(-4)}`;
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['GET'])) return;
  setNoStoreHeaders(res);

  try {
    const authCheck = await verifyStaffRequest(req);
    if (!authCheck.ok) {
      sendJson(res, authCheck.status, { ok: false, error: authCheck.error });
      return;
    }
    if (!authCheck.isOwner) {
      sendJson(res, 403, { ok: false, error: 'Store Owner access required.' });
      return;
    }

    const firebaseConfig = loadFirebaseAppletConfig();

    const catalog: Array<{
      envVar: string;
      label: string;
      category: string;
      scope: 'Server Env' | 'Public Web Config';
      isPublic?: boolean;
      fallback?: string;
      description: string;
    }> = [
      { envVar: 'GEMINI_API_KEY', label: 'Gemini AI API Key', category: 'AI & LLM Keys', scope: 'Server Env', description: 'Server-side AI & Gemini API integrations.' },
      { envVar: 'FIREBASE_PROJECT_ID', label: 'Firebase Project ID', category: 'Firebase & Cloud', scope: 'Public Web Config', isPublic: true, fallback: firebaseConfig.projectId, description: 'Active Firebase project identifier.' },
      { envVar: 'FIREBASE_DATABASE_ID', label: 'Firestore Database ID', category: 'Firebase & Cloud', scope: 'Public Web Config', isPublic: true, fallback: firebaseConfig.firestoreDatabaseId, description: 'Named Firestore Enterprise database instance.' },
      { envVar: 'VITE_FIREBASE_API_KEY', label: 'Firebase Web API Key', category: 'Firebase & Cloud', scope: 'Public Web Config', fallback: firebaseConfig.apiKey, description: 'Browser Firebase Auth & Firestore web key.' },
      { envVar: 'VITE_FIREBASE_AUTH_DOMAIN', label: 'Firebase Auth Domain', category: 'Firebase & Cloud', scope: 'Public Web Config', isPublic: true, fallback: firebaseConfig.authDomain, description: 'Google Sign-In OAuth domain.' },
      { envVar: 'VITE_FIREBASE_STORAGE_BUCKET', label: 'Firebase Storage Bucket', category: 'Firebase & Cloud', scope: 'Public Web Config', isPublic: true, fallback: firebaseConfig.storageBucket, description: 'Cloud Storage bucket for uploads.' },
      { envVar: 'VITE_FIREBASE_APP_ID', label: 'Firebase Web App ID', category: 'Firebase & Cloud', scope: 'Public Web Config', fallback: firebaseConfig.appId, description: 'Registered Firebase web application ID.' },
      { envVar: 'FIREBASE_OWNER_EMAILS', label: 'Owner Admin Allowlist', category: 'Firebase & Cloud', scope: 'Server Env', isPublic: true, fallback: BOOTSTRAPPED_OWNER_EMAILS.join(', '), description: 'Verified emails granted Store Owner privileges.' },
      { envVar: 'GOOGLE_MAPS_API_KEY', label: 'Google Maps Server Key', category: 'Maps & Delivery', scope: 'Server Env', description: 'Server-side Geocoding & Maps platform key.' },
      { envVar: 'VITE_GOOGLE_MAPS_API_KEY', label: 'Google Maps Browser Key', category: 'Maps & Delivery', scope: 'Public Web Config', description: 'Client-side Store Location & delivery map key.' },
      { envVar: 'RAZORPAY_KEY_ID', label: 'Razorpay Key ID', category: 'Payment Gateway', scope: 'Server Env', description: 'Razorpay checkout & orders API key ID.' },
      { envVar: 'RAZORPAY_KEY_SECRET', label: 'Razorpay Key Secret', category: 'Payment Gateway', scope: 'Server Env', description: 'Razorpay webhook & signature verification secret.' },
      { envVar: 'PHONEPE_MERCHANT_ID', label: 'PhonePe Merchant ID', category: 'Payment Gateway', scope: 'Server Env', description: 'PhonePe UPI/PG merchant identifier.' },
      { envVar: 'CLOUDINARY_CLOUD_NAME', label: 'Cloudinary Cloud Name', category: 'Media & Storage', scope: 'Server Env', isPublic: true, description: 'Cloudinary account cloud name.' },
      { envVar: 'CLOUDINARY_API_KEY', label: 'Cloudinary API Key', category: 'Media & Storage', scope: 'Server Env', description: 'Cloudinary server upload API key.' },
      { envVar: 'CLOUDINARY_API_SECRET', label: 'Cloudinary API Secret', category: 'Media & Storage', scope: 'Server Env', description: 'Cloudinary signed upload/delete secret.' },
      { envVar: 'IMAGEKIT_PUBLIC_KEY', label: 'ImageKit Public Key', category: 'Media & Storage', scope: 'Server Env', description: 'ImageKit media CDN public key.' },
      { envVar: 'IMAGEKIT_PRIVATE_KEY', label: 'ImageKit Private Key', category: 'Media & Storage', scope: 'Server Env', description: 'ImageKit signed upload/delete private key.' },
      { envVar: 'IMAGEKIT_URL_ENDPOINT', label: 'ImageKit URL Endpoint', category: 'Media & Storage', scope: 'Server Env', isPublic: true, description: 'ImageKit HTTPS delivery endpoint URL.' },
      { envVar: 'R2_ACCOUNT_ID', label: 'Cloudflare R2 Account ID', category: 'Media & Storage', scope: 'Server Env', description: 'Cloudflare R2 object storage account ID.' },
      { envVar: 'R2_ACCESS_KEY_ID', label: 'Cloudflare R2 Access Key', category: 'Media & Storage', scope: 'Server Env', description: 'S3-compatible R2 access key ID.' },
      { envVar: 'R2_SECRET_ACCESS_KEY', label: 'Cloudflare R2 Secret Key', category: 'Media & Storage', scope: 'Server Env', description: 'S3-compatible R2 secret access key.' },
      { envVar: 'R2_BUCKET_NAME', label: 'Cloudflare R2 Bucket', category: 'Media & Storage', scope: 'Server Env', isPublic: true, description: 'Target R2 bucket name.' },
      { envVar: 'R2_PUBLIC_BASE_URL', label: 'Cloudflare R2 Public URL', category: 'Media & Storage', scope: 'Server Env', isPublic: true, description: 'Public CDN base URL for R2 media.' },
      { envVar: 'WHATSAPP_CLOUD_TOKEN', label: 'WhatsApp Cloud Token', category: 'Messaging & Social', scope: 'Server Env', description: 'Meta WhatsApp Business Cloud API access token.' },
      { envVar: 'WHATSAPP_PHONE_NUMBER_ID', label: 'WhatsApp Phone Number ID', category: 'Messaging & Social', scope: 'Server Env', isPublic: true, description: 'Verified Meta WhatsApp sender phone ID.' },
      { envVar: 'WHATSAPP_APP_SECRET', label: 'WhatsApp App Secret', category: 'Messaging & Social', scope: 'Server Env', description: 'HMAC-SHA256 webhook verification secret.' },
      { envVar: 'WHATSAPP_WEBHOOK_VERIFY_TOKEN', label: 'WhatsApp Webhook Token', category: 'Messaging & Social', scope: 'Server Env', description: 'Meta webhook handshake verify token.' },
      { envVar: 'SSL_CERTIFICATE_DOMAIN', label: 'SSL / Custom Domain', category: 'HTTPS & SSL', scope: 'Server Env', isPublic: true, description: 'Primary HTTPS domain bound to SSL cert.' },
      { envVar: 'ATTENDANCE_SIGNING_SECRET', label: 'Attendance Signing Secret', category: 'Other API', scope: 'Server Env', description: 'HMAC signing key for face-attendance records.' },
    ];

    const items = catalog.map((item) => {
      const raw = process.env[item.envVar] ?? item.fallback ?? '';
      const configured = Boolean(String(raw).trim());
      return {
        envVar: item.envVar,
        label: item.label,
        category: item.category,
        scope: item.scope,
        configured,
        maskedValue: configured ? maskEnvVal(String(raw), Boolean(item.isPublic)) : 'Not Configured',
        description: item.description,
        serverOnly: item.scope === 'Server Env' && !item.isPublic,
      };
    });

    sendJson(res, 200, {
      ok: true,
      scannedAtIso: new Date().toISOString(),
      configuredCount: items.filter((i) => i.configured).length,
      totalCount: items.length,
      items,
    });
  } catch (err) {
    console.error('Vault env inventory error:', err);
    sendJson(res, 500, { ok: false, error: 'Failed to inspect server environment status.' });
  }
}
