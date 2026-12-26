import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  ExternalLink,
  Info,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';

export type VaultAllowedCategory =
  | 'AI & LLM Keys'
  | 'Payment Gateway'
  | 'HTTPS & SSL'
  | 'Domain & DNS'
  | 'Business License'
  | 'Messaging & Social'
  | 'Maps & Delivery'
  | 'Other API';

export interface VaultEnvStatusItem {
  envVar: string;
  label: string;
  category: string;
  configured: boolean;
  maskedValue: string;
}

export interface VaultEntryDraft {
  id: string | null;
  presetId?: string;
  shortName: string;
  category: string;
  description: string;
  keyReference: string;
  envVarName: string;
  endpointOrDomain: string;
  expiryDate: string;
  enabled: boolean;
}

export interface VaultSavePayload {
  shortName: string;
  category: VaultAllowedCategory;
  description: string;
  keyReference: string;
  envVarName?: string;
  endpointOrDomain?: string;
  expiryDate?: string;
  enabled: boolean;
}

export interface VaultServiceFieldSpec {
  key: string;
  label: string;
  envVar: string;
  placeholder: string;
  isSecret: boolean;
  isEndpoint?: boolean;
  helper?: string;
}

export interface VaultServicePreset {
  id: string;
  label: string;
  defaultName: string;
  category: VaultAllowedCategory;
  displayGroup: string;
  description: string;
  primaryEnvVar: string;
  endpointPlaceholder?: string;
  dashboardUrl?: string;
  dashboardLabel?: string;
  dashboardPath?: string;
  fields: VaultServiceFieldSpec[];
}

export const VAULT_ALLOWED_CATEGORIES: VaultAllowedCategory[] = [
  'AI & LLM Keys',
  'Payment Gateway',
  'Messaging & Social',
  'Maps & Delivery',
  'HTTPS & SSL',
  'Domain & DNS',
  'Business License',
  'Other API',
];

export const VAULT_SERVICE_PRESETS: VaultServicePreset[] = [
  {
    id: 'custom',
    label: 'Custom / License',
    defaultName: '',
    category: 'Business License',
    displayGroup: 'Business License / Custom',
    description: '',
    primaryEnvVar: '',
    endpointPlaceholder: 'https://onemorescoop.in',
    fields: [],
  },
  {
    id: 'cloudinary',
    label: 'Cloudinary',
    defaultName: 'Cloudinary Media Account',
    category: 'Other API',
    displayGroup: 'Media & Storage',
    description: 'Videos, PDFs & Customer Cake Order images (server-signed uploads).',
    primaryEnvVar: 'CLOUDINARY_CLOUD_NAME',
    endpointPlaceholder: 'https://res.cloudinary.com/your-cloud-name',
    dashboardUrl: 'https://console.cloudinary.com/settings/api-keys',
    dashboardLabel: 'Open Cloudinary API Keys',
    dashboardPath: 'Settings → API Keys',
    fields: [
      {
        key: 'cloud_name',
        label: 'Cloud Name',
        envVar: 'CLOUDINARY_CLOUD_NAME',
        placeholder: 'e.g. dxyz123ab',
        isSecret: false,
      },
      {
        key: 'api_key',
        label: 'API Key',
        envVar: 'CLOUDINARY_API_KEY',
        placeholder: 'Optional note or last 4 digits (e.g. ••••7890)',
        isSecret: true,
      },
      {
        key: 'api_secret',
        label: 'API Secret',
        envVar: 'CLOUDINARY_API_SECRET',
        placeholder: 'Optional note or last 4 digits (e.g. ••••abcd)',
        isSecret: true,
      },
    ],
  },
  {
    id: 'imagekit',
    label: 'ImageKit',
    defaultName: 'ImageKit CDN Account',
    category: 'Other API',
    displayGroup: 'Media & Storage',
    description: 'Menu, banner & storefront image CDN (HMAC-SHA1 signed uploads).',
    primaryEnvVar: 'IMAGEKIT_URL_ENDPOINT',
    endpointPlaceholder: 'https://ik.imagekit.io/your_id',
    dashboardUrl: 'https://imagekit.io/dashboard/developer/api-keys',
    dashboardLabel: 'Open ImageKit API Keys',
    dashboardPath: 'Developer Options → API Keys',
    fields: [
      {
        key: 'url_endpoint',
        label: 'URL Endpoint',
        envVar: 'IMAGEKIT_URL_ENDPOINT',
        placeholder: 'https://ik.imagekit.io/your_id',
        isSecret: false,
        isEndpoint: true,
      },
      {
        key: 'public_key',
        label: 'Public Key',
        envVar: 'IMAGEKIT_PUBLIC_KEY',
        placeholder: 'e.g. public_xxxx (saved as reference / hint)',
        isSecret: false,
      },
      {
        key: 'private_key',
        label: 'Private Key',
        envVar: 'IMAGEKIT_PRIVATE_KEY',
        placeholder: 'Optional note or last 4 digits (e.g. ••••wxyz)',
        isSecret: true,
      },
    ],
  },
  {
    id: 'r2',
    label: 'Cloudflare R2',
    defaultName: 'Cloudflare R2 Storage',
    category: 'Other API',
    displayGroup: 'Media & Storage',
    description: 'Zero-egress object storage bucket (AWS SigV4 presigned uploads).',
    primaryEnvVar: 'R2_BUCKET_NAME',
    endpointPlaceholder: 'https://pub-xxxx.r2.dev',
    dashboardUrl: 'https://dash.cloudflare.com',
    dashboardLabel: 'Open Cloudflare Dashboard',
    dashboardPath: 'R2 Object Storage → Manage R2 API Tokens',
    fields: [
      {
        key: 'account_id',
        label: 'Account ID',
        envVar: 'R2_ACCOUNT_ID',
        placeholder: 'Cloudflare Account ID',
        isSecret: false,
      },
      {
        key: 'bucket_name',
        label: 'Bucket Name',
        envVar: 'R2_BUCKET_NAME',
        placeholder: 'e.g. one-more-scoop-media',
        isSecret: false,
      },
      {
        key: 'public_url',
        label: 'Public Base URL',
        envVar: 'R2_PUBLIC_BASE_URL',
        placeholder: 'https://pub-xxxx.r2.dev',
        isSecret: false,
        isEndpoint: true,
      },
      {
        key: 'access_key_id',
        label: 'Access Key ID',
        envVar: 'R2_ACCESS_KEY_ID',
        placeholder: 'Optional note or last 4 digits',
        isSecret: true,
      },
      {
        key: 'secret_access_key',
        label: 'Secret Access Key',
        envVar: 'R2_SECRET_ACCESS_KEY',
        placeholder: 'Optional note or last 4 digits',
        isSecret: true,
      },
    ],
  },
  {
    id: 'razorpay',
    label: 'Razorpay',
    defaultName: 'Razorpay Live Gateway',
    category: 'Payment Gateway',
    displayGroup: 'Payment Gateway',
    description: 'Online checkout orders and payment webhook signature verification.',
    primaryEnvVar: 'RAZORPAY_KEY_ID',
    endpointPlaceholder: 'https://api.razorpay.com',
    dashboardUrl: 'https://dashboard.razorpay.com/app/keys',
    dashboardLabel: 'Open Razorpay API Keys',
    dashboardPath: 'Account & Settings → API Keys',
    fields: [
      {
        key: 'key_id',
        label: 'Key ID',
        envVar: 'RAZORPAY_KEY_ID',
        placeholder: 'Optional note or prefix (e.g. rzp_live_••••)',
        isSecret: false,
      },
      {
        key: 'key_secret',
        label: 'Key Secret',
        envVar: 'RAZORPAY_KEY_SECRET',
        placeholder: 'Optional note or last 4 digits',
        isSecret: true,
      },
    ],
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Cloud',
    defaultName: 'WhatsApp Business Cloud API',
    category: 'Messaging & Social',
    displayGroup: 'Messaging & Social',
    description: 'Direct A4 PDF invoice dispatch & Meta webhook verification.',
    primaryEnvVar: 'WHATSAPP_PHONE_NUMBER_ID',
    endpointPlaceholder: 'https://graph.facebook.com/v21.0',
    dashboardUrl: 'https://developers.facebook.com/apps',
    dashboardLabel: 'Open Meta Developer Console',
    dashboardPath: 'App → WhatsApp → API Setup & Basic Settings',
    fields: [
      {
        key: 'phone_id',
        label: 'Phone Number ID',
        envVar: 'WHATSAPP_PHONE_NUMBER_ID',
        placeholder: 'e.g. 123456789012345',
        isSecret: false,
      },
      {
        key: 'cloud_token',
        label: 'Cloud Access Token',
        envVar: 'WHATSAPP_CLOUD_TOKEN',
        placeholder: 'Optional note or last 4 digits',
        isSecret: true,
      },
      {
        key: 'app_secret',
        label: 'App Secret',
        envVar: 'WHATSAPP_APP_SECRET',
        placeholder: 'Optional note or last 4 digits',
        isSecret: true,
      },
      {
        key: 'verify_token',
        label: 'Webhook Verify Token',
        envVar: 'WHATSAPP_WEBHOOK_VERIFY_TOKEN',
        placeholder: 'Optional note or last 4 digits',
        isSecret: true,
      },
    ],
  },
  {
    id: 'maps',
    label: 'Google Maps',
    defaultName: 'Google Maps Platform',
    category: 'Maps & Delivery',
    displayGroup: 'Maps & Delivery',
    description: 'Store location map, geocoding & delivery distance tracking.',
    primaryEnvVar: 'VITE_GOOGLE_MAPS_API_KEY',
    endpointPlaceholder: 'https://maps.googleapis.com',
    dashboardUrl: 'https://console.cloud.google.com/google/maps-apis/credentials',
    dashboardLabel: 'Open Google Cloud Credentials',
    dashboardPath: 'Maps Platform → Keys & Credentials',
    fields: [
      {
        key: 'browser_key',
        label: 'Browser Key (Public Restricted)',
        envVar: 'VITE_GOOGLE_MAPS_API_KEY',
        placeholder: 'Optional note or last 4 digits',
        isSecret: true,
      },
      {
        key: 'server_key',
        label: 'Server API Key',
        envVar: 'GOOGLE_MAPS_API_KEY',
        placeholder: 'Optional note or last 4 digits',
        isSecret: true,
      },
    ],
  },
  {
    id: 'gemini',
    label: 'Gemini AI',
    defaultName: 'Gemini AI Server Key',
    category: 'AI & LLM Keys',
    displayGroup: 'AI & LLM Keys',
    description: 'Server-side AI integrations (never exposed to browser).',
    primaryEnvVar: 'GEMINI_API_KEY',
    endpointPlaceholder: 'https://generativelanguage.googleapis.com',
    dashboardUrl: 'https://aistudio.google.com/apikey',
    dashboardLabel: 'Open API Keys',
    dashboardPath: 'API Keys → Create or copy key',
    fields: [
      {
        key: 'api_key',
        label: 'API Key',
        envVar: 'GEMINI_API_KEY',
        placeholder: 'Optional note or last 4 digits',
        isSecret: true,
      },
    ],
  },
];

export function mapToAllowedVaultCategory(rawCategory: string): VaultAllowedCategory {
  if (VAULT_ALLOWED_CATEGORIES.includes(rawCategory as VaultAllowedCategory)) {
    return rawCategory as VaultAllowedCategory;
  }
  const lower = (rawCategory || '').toLowerCase();
  if (lower.includes('payment')) return 'Payment Gateway';
  if (lower.includes('ai') || lower.includes('llm')) return 'AI & LLM Keys';
  if (lower.includes('ssl') || lower.includes('https')) return 'HTTPS & SSL';
  if (lower.includes('domain') || lower.includes('dns')) return 'Domain & DNS';
  if (lower.includes('license') || lower.includes('fssai') || lower.includes('gst')) {
    return 'Business License';
  }
  if (lower.includes('messag') || lower.includes('social') || lower.includes('whatsapp')) {
    return 'Messaging & Social';
  }
  if (lower.includes('map') || lower.includes('deliver')) return 'Maps & Delivery';
  return 'Other API';
}

export function detectServicePresetId(envVarName?: string, shortName?: string): string {
  const haystack = `${envVarName || ''} ${shortName || ''}`.toUpperCase();
  if (haystack.includes('CLOUDINARY')) return 'cloudinary';
  if (haystack.includes('IMAGEKIT')) return 'imagekit';
  if (haystack.includes('R2_') || haystack.includes('CLOUDFLARE R2')) return 'r2';
  if (haystack.includes('RAZORPAY')) return 'razorpay';
  if (haystack.includes('WHATSAPP')) return 'whatsapp';
  if (haystack.includes('MAPS')) return 'maps';
  if (haystack.includes('GEMINI')) return 'gemini';
  return 'custom';
}

function sanitizeHint(raw: string): string {
  const trimmed = raw.trim().slice(0, 60);
  if (!trimmed) return '';
  return trimmed.replace(/[\r\n|;]+/g, ' ');
}

function looksLikeRawSecret(value: string): boolean {
  const v = value.trim();
  if (v.length < 12) return false;
  if (/^(AIza|sk-|pk_live_|rzp_live_|EAAG|ghp_|xoxb-|private_)/i.test(v)) return true;
  if (/^https?:\/\//i.test(v) || /^ENV_BOUND:/i.test(v)) return false;
  // Numeric API keys (e.g. 15-digit Cloudinary API Key) or long token strings
  if (/^\d{12,}$/.test(v)) return true;
  return /^[A-Za-z0-9+/=_-]{20,}$/.test(v);
}

function toSafeLast4Hint(raw: string): string {
  const cleaned = raw.trim().replace(/^[•*\s]+/, '').replace(/[\r\n|;()]+/g, '');
  if (!cleaned) return '';
  return cleaned.length > 4 ? cleaned.slice(-4) : cleaned;
}

interface VaultEntryModalProps {
  open: boolean;
  draft: VaultEntryDraft;
  envItems: VaultEnvStatusItem[];
  envLoading?: boolean;
  saving: boolean;
  saveError: string | null;
  theme: {
    card: string;
    subCard: string;
    muted: string;
    heading: string;
    input: string;
    divider: string;
    ghostBtn: string;
  };
  onClose: () => void;
  onSave: (payload: VaultSavePayload, editingId: string | null) => Promise<void>;
  onRescanEnv?: () => void;
  onCopyToast: (msg: string) => void;
}

function parseSavedStructuredFields(keyReference: string, preset: VaultServicePreset): Record<string, string> {
  const values: Record<string, string> = {};
  if (!keyReference || preset.fields.length === 0) return values;
  const segments = keyReference.split('|').map((s) => s.trim());
  for (const field of preset.fields) {
    const prefix = `${field.key}=`;
    const match = segments.find((seg) => seg.startsWith(prefix));
    if (match) {
      const val = match.slice(prefix.length).trim();
      const boundPrefix = `ENV_BOUND:${field.envVar}`;
      if (!val || val === boundPrefix) continue;
      if (val.startsWith(`${boundPrefix}(`) && val.endsWith(')')) {
        const inner = val.slice(boundPrefix.length + 1, -1).trim();
        values[field.key] = field.isSecret ? toSafeLast4Hint(inner) : inner;
      } else {
        values[field.key] = field.isSecret ? toSafeLast4Hint(val) : val;
      }
    }
  }
  return values;
}

export function VaultEntryModal({
  open,
  draft,
  envItems,
  envLoading = false,
  saving,
  saveError,
  theme: t,
  onClose,
  onSave,
  onRescanEnv,
  onCopyToast,
}: VaultEntryModalProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>('custom');
  const [shortName, setShortName] = useState('');
  const [category, setCategory] = useState<VaultAllowedCategory>('Business License');
  const [description, setDescription] = useState('');
  const [keyReference, setKeyReference] = useState('');
  const [envVarName, setEnvVarName] = useState('');
  const [endpointOrDomain, setEndpointOrDomain] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [setupGuideTab, setSetupGuideTab] = useState<'vercel' | 'aistudio'>('vercel');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [displayGroupNote, setDisplayGroupNote] = useState<string>('');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const copyWithFeedback = async (id: string, text: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
      onCopyToast(toastMsg);
    } catch {
      onCopyToast('Could not copy to clipboard.');
    }
  };

  const envMap = useMemo(() => {
    const map = new Map<string, VaultEnvStatusItem>();
    for (const item of envItems) {
      map.set(item.envVar.toUpperCase(), item);
    }
    return map;
  }, [envItems]);
  const envMapRef = useRef(envMap);
  envMapRef.current = envMap;

  const activePreset = useMemo(
    () => VAULT_SERVICE_PRESETS.find((p) => p.id === selectedPresetId) || VAULT_SERVICE_PRESETS[0],
    [selectedPresetId]
  );

  useEffect(() => {
    if (!open) return;
    const detected =
      draft.presetId && VAULT_SERVICE_PRESETS.some((p) => p.id === draft.presetId)
        ? draft.presetId
        : detectServicePresetId(draft.envVarName, draft.shortName);
    const preset =
      VAULT_SERVICE_PRESETS.find((p) => p.id === detected) || VAULT_SERVICE_PRESETS[0];
    const currentEnvMap = envMapRef.current;

    setSelectedPresetId(preset.id);
    setLocalError(null);
    setDisplayGroupNote(
      draft.category && !VAULT_ALLOWED_CATEGORIES.includes(draft.category as VaultAllowedCategory)
        ? draft.category
        : preset.id !== 'custom' && preset.displayGroup !== preset.category
          ? preset.displayGroup
          : ''
    );

    if (draft.id) {
      setShortName(draft.shortName);
      setCategory(mapToAllowedVaultCategory(draft.category));
      setDescription(draft.description);
      setKeyReference(draft.keyReference);
      setEnvVarName(draft.envVarName || preset.primaryEnvVar);
      setEndpointOrDomain(draft.endpointOrDomain);
      setExpiryDate(draft.expiryDate);
      setEnabled(draft.enabled);
      setFieldValues(parseSavedStructuredFields(draft.keyReference, preset));
    } else if (preset.id !== 'custom') {
      setShortName(preset.defaultName);
      setCategory(preset.category);
      setDescription(preset.description);
      setKeyReference('');
      setEnvVarName(preset.primaryEnvVar);
      setEndpointOrDomain(draft.endpointOrDomain);
      setExpiryDate(draft.expiryDate);
      const anyConfigured = preset.fields.some((f) => currentEnvMap.get(f.envVar)?.configured);
      setEnabled(draft.enabled || anyConfigured);
      setFieldValues({});
    } else {
      setShortName(draft.shortName);
      setCategory(mapToAllowedVaultCategory(draft.category || 'Business License'));
      setDescription(draft.description);
      setKeyReference(draft.keyReference);
      setEnvVarName(draft.envVarName);
      setEndpointOrDomain(draft.endpointOrDomain);
      setExpiryDate(draft.expiryDate);
      setEnabled(draft.enabled);
      setFieldValues({});
    }
  }, [open, draft]);

  if (!open) return null;

  const applyPreset = (presetId: string) => {
    const preset = VAULT_SERVICE_PRESETS.find((p) => p.id === presetId) || VAULT_SERVICE_PRESETS[0];
    setSelectedPresetId(preset.id);
    setLocalError(null);
    setFieldValues({});
    if (preset.id === 'custom') {
      setDisplayGroupNote('');
      if (!draft.id) {
        setShortName('');
        setCategory('Business License');
        setDescription('');
        setKeyReference('');
        setEnvVarName('');
        setEndpointOrDomain('');
      }
      return;
    }
    setShortName(preset.defaultName);
    setCategory(preset.category);
    setDisplayGroupNote(preset.displayGroup !== preset.category ? preset.displayGroup : '');
    setDescription(preset.description);
    setEnvVarName(preset.primaryEnvVar);
    const anyConfigured = preset.fields.some((f) => envMap.get(f.envVar)?.configured);
    setEnabled(anyConfigured);
  };

  const handleCopyEnvTemplate = async () => {
    const lines =
      activePreset.fields.length > 0
        ? activePreset.fields.map((f) => {
            const val = !f.isSecret ? (fieldValues[f.key] || '').trim() : '';
            return `${f.envVar}=${val || '<set-value-in-vercel>'}`;
          })
        : [
            envVarName.trim()
              ? `${envVarName.trim()}=<set-value-in-vercel>`
              : '# Set variable name first',
          ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onCopyToast(`Copied ${activePreset.label} .env template for Vercel / server`);
    } catch {
      onCopyToast('Could not copy to clipboard.');
    }
  };

  const buildStructuredReference = (): string => {
    if (activePreset.id === 'custom' || activePreset.fields.length === 0) {
      return keyReference.trim().slice(0, 400);
    }
    const parts = activePreset.fields.map((field) => {
      const raw = sanitizeHint(fieldValues[field.key] || '');
      if (!field.isSecret && raw) {
        return `${field.key}=${raw}`;
      }
      if (field.isSecret && raw) {
        const last4 = toSafeLast4Hint(raw);
        return last4
          ? `${field.key}=ENV_BOUND:${field.envVar}(••••${last4})`
          : `${field.key}=ENV_BOUND:${field.envVar}`;
      }
      return `${field.key}=ENV_BOUND:${field.envVar}`;
    });
    return parts.join(' | ').slice(0, 400);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const trimmedName = shortName.trim();
    const trimmedDesc = description.trim();
    if (!trimmedName) {
      setLocalError('Please enter a Key or Service Name.');
      return;
    }
    if (!trimmedDesc) {
      setLocalError('Please enter a short description of where this key/license is used.');
      return;
    }

    let finalKeyRef = buildStructuredReference();
    if (!finalKeyRef) {
      setLocalError('Please enter a value, license number, or ENV_BOUND reference.');
      return;
    }

    if (activePreset.id === 'custom' && looksLikeRawSecret(finalKeyRef)) {
      const fallbackEnv = envVarName.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      if (fallbackEnv) {
        finalKeyRef = `ENV_BOUND:${fallbackEnv}`;
        onCopyToast(
          `For security, raw secret was replaced with ENV_BOUND:${fallbackEnv}. Store the real secret in Vercel Env Vars.`
        );
      } else {
        setLocalError(
          'Security guard: Avoid saving raw API secret keys directly in Firestore. Add a Server Env Var name (e.g. RAZORPAY_KEY_SECRET) or choose a Service Preset above.'
        );
        return;
      }
    }

    let finalEndpoint = endpointOrDomain.trim();
    if (!finalEndpoint && activePreset.fields.length > 0) {
      const endpointField = activePreset.fields.find((f) => f.isEndpoint);
      if (endpointField && (fieldValues[endpointField.key] || '').trim()) {
        finalEndpoint = fieldValues[endpointField.key].trim();
      } else if (activePreset.id === 'cloudinary' && (fieldValues.cloud_name || '').trim()) {
        finalEndpoint = `https://res.cloudinary.com/${fieldValues.cloud_name.trim().toLowerCase()}`;
      }
    }

    await onSave(
      {
        shortName: trimmedName.slice(0, 80),
        category,
        description: trimmedDesc.slice(0, 500),
        keyReference: finalKeyRef.slice(0, 400),
        envVarName: (activePreset.id !== 'custom' ? activePreset.primaryEnvVar : envVarName.trim()).slice(0, 80) || undefined,
        endpointOrDomain: finalEndpoint.slice(0, 250) || undefined,
        expiryDate: expiryDate.trim().slice(0, 30) || undefined,
        enabled,
      },
      draft.id
    );
  };

  const activeError = localError || saveError;
  const secretCount = activePreset.fields.filter((f) => f.isSecret).length;
  const envTemplatePreview =
    activePreset.fields.length > 0
      ? activePreset.fields
          .map((f) => {
            const val = !f.isSecret ? (fieldValues[f.key] || '').trim() : '';
            return `${f.envVar}=${val || '<paste-value>'}`;
          })
          .join('\n')
      : '';
  const configuredPresetCount = activePreset.fields.filter(
    (f) => envMap.get(f.envVar.toUpperCase())?.configured
  ).length;
  const missingPresetFields = activePreset.fields.filter(
    (f) => !envMap.get(f.envVar.toUpperCase())?.configured
  );
  const allPresetConfigured =
    activePreset.fields.length > 0 && missingPresetFields.length === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
      <div className={`w-full max-w-2xl my-auto ${t.card} p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto`}>
        <div className={`flex items-center justify-between pb-3 border-b ${t.divider}`}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className={`text-base sm:text-lg font-bold ${t.heading}`}>
                {draft.id ? 'Edit Vault Record' : 'Add Key, Cloud Service or License'}
              </h3>
              <p className={`text-[11px] ${t.muted}`}>
                Pick a service preset to see every required field name clearly
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg cursor-pointer ${t.ghostBtn}`}
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Service Presets */}
        <div className="mt-4">
          <div className={`text-[11px] font-bold uppercase tracking-wider ${t.muted} mb-2`}>
            1. Choose Service Template (Easy Setup)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {VAULT_SERVICE_PRESETS.map((preset) => {
              const isSelected = preset.id === selectedPresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors border ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : `${t.ghostBtn}`
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {activeError && (
          <div className="mt-3 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{activeError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block text-xs font-semibold ${t.muted} mb-1`}>
                Service / Key Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="e.g. Cloudinary Media Account"
                className={`w-full px-3 py-2 text-sm ${t.input}`}
              />
            </div>
            <div>
              <label className={`block text-xs font-semibold ${t.muted} mb-1`}>
                Category {displayGroupNote ? `(${displayGroupNote})` : ''}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as VaultAllowedCategory)}
                className={`w-full px-3 py-2 text-sm ${t.input}`}
              >
                {VAULT_ALLOWED_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={`block text-xs font-semibold ${t.muted} mb-1`}>Description</label>
            <textarea
              rows={2}
              required
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Where this service, key, or license is used..."
              className={`w-full px-3 py-2 text-sm ${t.input}`}
            />
          </div>

          {/* Preset Multi-Field Checklist & Professional Setup Guide */}
          {activePreset.fields.length > 0 ? (
            <div className={`p-4 rounded-xl border ${t.subCard} flex flex-col gap-4`}>
              {/* Header + Progress */}
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div>
                  <div className={`text-xs font-bold ${t.heading} flex flex-wrap items-center gap-2`}>
                    <Server className="w-3.5 h-3.5 text-emerald-400" />
                    <span>2. {activePreset.label} Keys &amp; Live Status</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        allPresetConfigured
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : configuredPresetCount > 0
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-slate-500/20 text-slate-300'
                      }`}
                    >
                      {configuredPresetCount}/{activePreset.fields.length} Live
                    </span>
                  </div>
                  <p className={`text-[11px] ${t.muted} mt-1 flex items-start gap-1.5`}>
                    <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                    <span>
                      For security, API keys and secrets are never typed into this form—they live safely inside your server environment settings.
                    </span>
                  </p>
                </div>

                {onRescanEnv && (
                  <button
                    type="button"
                    disabled={envLoading}
                    onClick={onRescanEnv}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 shrink-0 ${t.ghostBtn}`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${envLoading ? 'animate-spin' : ''}`} />
                    {envLoading ? 'Checking...' : 'Check Live Status'}
                  </button>
                )}
              </div>

              {/* Overall Status Callout */}
              {allPresetConfigured ? (
                <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>
                    All {activePreset.fields.length} {activePreset.label} variables are live on the server and ready to use.
                  </span>
                </div>
              ) : (
                <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-200 text-[11px] flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400 mt-0.5" />
                  <span>
                    Still missing on server:{' '}
                    <code className="font-mono text-amber-100">
                      {missingPresetFields.map((f) => f.envVar).join(', ')}
                    </code>
                  </span>
                </div>
              )}

              {/* Clean Variable Rows */}
              <div className="flex flex-col gap-2">
                {activePreset.fields.map((field) => {
                  const status = envMap.get(field.envVar.toUpperCase());
                  const configured = Boolean(status?.configured);
                  const savedHint = fieldValues[field.key] || '';
                  const isCopied = copiedKey === field.envVar;
                  return (
                    <div
                      key={field.key}
                      className={`p-3 rounded-lg border ${t.divider} bg-slate-900/40 flex flex-col gap-2`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div
                            className={`mt-0.5 w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                              field.isSecret
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-sky-500/15 text-sky-400'
                            }`}
                          >
                            {field.isSecret ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`text-xs font-semibold ${t.heading}`}>
                                {field.label}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap ${
                                  field.isSecret
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : 'bg-sky-500/15 text-sky-300'
                                }`}
                              >
                                {field.isSecret ? 'Server Secret' : 'Public ID'}
                              </span>
                              {field.isSecret && savedHint && (
                                <code className="text-[10px] font-mono text-slate-400">
                                  note ••••{savedHint}
                                </code>
                              )}
                            </div>
                            <code className={`text-[10px] font-mono ${t.muted} block mt-0.5`}>
                              {field.envVar}
                            </code>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                              configured
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'bg-slate-500/20 text-slate-300'
                            }`}
                          >
                            {configured && <CheckCircle2 className="w-2.5 h-2.5" />}
                            {configured ? `Live (${status?.maskedValue || 'Set'})` : 'Not Set'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void copyWithFeedback(
                                field.envVar,
                                field.envVar,
                                `Copied name: ${field.envVar}`
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                              isCopied
                                ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                                : `${t.ghostBtn}`
                            }`}
                            title={`Copy ${field.envVar}`}
                          >
                            {isCopied ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {isCopied ? 'Copied' : 'Copy Name'}
                          </button>
                        </div>
                      </div>

                      {!field.isSecret ? (
                        <input
                          type="text"
                          value={fieldValues[field.key] || ''}
                          onChange={(e) =>
                            setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          placeholder={`${field.placeholder} (optional reference)`}
                          className={`w-full px-2.5 py-1.5 text-xs font-mono ${t.input}`}
                        />
                      ) : (
                        <div
                          className={`w-full px-2.5 py-1.5 rounded-lg border border-dashed flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                            configured
                              ? 'border-emerald-500/35 bg-emerald-500/5 text-emerald-300'
                              : 'border-amber-500/35 bg-slate-950/60 text-amber-200/90'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <Lock className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {configured
                                ? `Stored securely on server (${status?.maskedValue || 'hidden'})`
                                : 'Protected field — set value in Vercel or AI Studio Secrets'}
                            </span>
                          </span>
                          {!configured && (
                            <a
                              href="https://vercel.com/dashboard"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-200 hover:bg-amber-500/25 text-[10px] font-semibold whitespace-nowrap shrink-0"
                            >
                              Set on Vercel
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Professional 3-Step Guided Setup Card */}
              {secretCount > 0 && (
                <div className={`rounded-xl border ${t.divider} bg-slate-950/45 p-3.5 flex flex-col gap-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className={`flex items-center gap-1.5 text-xs font-bold ${t.heading}`}>
                      <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                      Where to Add {activePreset.label} Secrets (3 Easy Steps)
                    </div>
                    <div className="inline-flex rounded-lg p-0.5 bg-slate-900/90 border border-slate-700/60">
                      <button
                        type="button"
                        onClick={() => setSetupGuideTab('vercel')}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                          setupGuideTab === 'vercel'
                            ? 'bg-emerald-500 text-slate-950'
                            : `${t.muted} hover:text-white`
                        }`}
                      >
                        Vercel (Live Site)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSetupGuideTab('aistudio')}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                          setupGuideTab === 'aistudio'
                            ? 'bg-emerald-500 text-slate-950'
                            : `${t.muted} hover:text-white`
                        }`}
                      >
                        AI Studio (Preview)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {/* Step 1: Service Console */}
                    <div className={`p-2.5 rounded-lg border ${t.divider} bg-slate-900/40 flex flex-wrap items-center justify-between gap-2`}>
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          1
                        </span>
                        <div className="text-[11px] leading-relaxed">
                          <div className={`font-semibold ${t.heading}`}>
                            Copy your real keys from {activePreset.label}
                          </div>
                          {activePreset.dashboardPath && (
                            <div className={t.muted}>{activePreset.dashboardPath}</div>
                          )}
                        </div>
                      </div>
                      {activePreset.dashboardUrl && (
                        <a
                          href={activePreset.dashboardUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-sky-500/15 border border-sky-500/35 text-sky-300 hover:bg-sky-500/25 text-[10px] font-semibold whitespace-nowrap shrink-0"
                        >
                          {activePreset.dashboardLabel || `Open ${activePreset.label}`}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {/* Step 2: Hosting Env Settings */}
                    <div className={`p-2.5 rounded-lg border ${t.divider} bg-slate-900/40 flex flex-col gap-2`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                            2
                          </span>
                          <div className="text-[11px] leading-relaxed">
                            {setupGuideTab === 'vercel' ? (
                              <>
                                <div className={`font-semibold ${t.heading}`}>
                                  Paste Name &amp; Value in Vercel → Project Settings → Environment Variables
                                </div>
                                <div className={t.muted}>
                                  Select <strong>Production &amp; Preview</strong>, save each variable, then click <strong>Redeploy</strong>.
                                </div>
                              </>
                            ) : (
                              <>
                                <div className={`font-semibold ${t.heading}`}>
                                  Paste Name &amp; Value in AI Studio → Settings (gear icon) → Secrets
                                </div>
                                <div className={t.muted}>
                                  Use the exact variable names below and save—the preview server reads them securely.
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                        {setupGuideTab === 'vercel' && (
                          <a
                            href="https://vercel.com/dashboard"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800 border border-slate-600/80 text-slate-200 hover:bg-slate-700 text-[10px] font-semibold whitespace-nowrap shrink-0"
                          >
                            Open Vercel
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      <div className="relative rounded-lg border border-slate-800 bg-[#070B14] p-2.5">
                        <pre className="text-[11px] font-mono text-emerald-300/95 leading-relaxed whitespace-pre-wrap pr-24">
                          {envTemplatePreview}
                        </pre>
                        <button
                          type="button"
                          onClick={() => {
                            if (activePreset.fields.length === 0) {
                              void handleCopyEnvTemplate();
                              return;
                            }
                            const lines = activePreset.fields.map((f) => {
                              const val = !f.isSecret ? (fieldValues[f.key] || '').trim() : '';
                              return `${f.envVar}=${val || '<paste-value>'}`;
                            });
                            void copyWithFeedback(
                              '__env_block__',
                              lines.join('\n'),
                              `Copied ${activePreset.label} .env template`
                            );
                          }}
                          className={`absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                            copiedKey === '__env_block__'
                              ? 'bg-emerald-500 text-slate-950 border border-emerald-400'
                              : 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                          }`}
                        >
                          {copiedKey === '__env_block__' ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <ClipboardCopy className="w-3 h-3" />
                          )}
                          {copiedKey === '__env_block__' ? 'Copied!' : 'Copy .env'}
                        </button>
                      </div>
                    </div>

                    {/* Step 3: Verify */}
                    <div className={`p-2.5 rounded-lg border ${t.divider} bg-slate-900/40 flex flex-wrap items-center justify-between gap-2`}>
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span
                          className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                            allPresetConfigured
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-emerald-500/20 text-emerald-400'
                          }`}
                        >
                          {allPresetConfigured ? <Check className="w-3 h-3" /> : '3'}
                        </span>
                        <div className="text-[11px] leading-relaxed">
                          <div className={`font-semibold ${t.heading}`}>
                            {allPresetConfigured
                              ? 'Verified — all server keys are connected'
                              : 'Refresh to confirm all keys turned green'}
                          </div>
                          <div className={t.muted}>
                            {allPresetConfigured
                              ? 'You can save your tracking record below whenever ready.'
                              : 'No secret value is exposed to the browser; only Live/Not Set status is shown.'}
                          </div>
                        </div>
                      </div>
                      {onRescanEnv && (
                        <button
                          type="button"
                          disabled={envLoading}
                          onClick={onRescanEnv}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25 text-[10px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className={`w-3 h-3 ${envLoading ? 'animate-spin' : ''}`} />
                          {envLoading ? 'Checking...' : 'Verify Now'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div>
                <label className={`block text-xs font-semibold ${t.muted} mb-1`}>
                  Value / License Number / Env Reference
                </label>
                <input
                  type="text"
                  required
                  maxLength={400}
                  value={keyReference}
                  onChange={(e) => setKeyReference(e.target.value)}
                  placeholder="e.g. FSSAI-12724... or ENV_BOUND:RAZORPAY_KEY_ID"
                  className={`w-full px-3 py-2 text-sm font-mono ${t.input}`}
                />
              </div>
              <div>
                <label className={`block text-xs font-semibold ${t.muted} mb-1`}>
                  Server Env Var Name (Optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={envVarName}
                  onChange={(e) => setEnvVarName(e.target.value)}
                  placeholder="e.g. CLOUDINARY_API_KEY"
                  className={`w-full px-3 py-2 text-sm font-mono ${t.input}`}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block text-xs font-semibold ${t.muted} mb-1`}>
                HTTPS Domain / Endpoint (Optional)
              </label>
              <input
                type="text"
                maxLength={250}
                value={endpointOrDomain}
                onChange={(e) => setEndpointOrDomain(e.target.value)}
                placeholder={activePreset.endpointPlaceholder || 'https://onemorescoop.in'}
                className={`w-full px-3 py-2 text-sm font-mono ${t.input}`}
              />
            </div>
            <div>
              <label className={`block text-xs font-semibold ${t.muted} mb-1`}>
                Expiry / Renewal Date (Optional)
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className={`w-full px-3 py-2 text-sm font-mono ${t.input}`}
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
            <span className={`text-xs font-semibold ${t.heading}`}>
              Mark service / license as Active in Vault
            </span>
          </label>

          <div className={`flex flex-wrap items-center justify-between gap-2 pt-3 border-t ${t.divider}`}>
            <span className={`text-[11px] ${t.muted}`}>
              {activePreset.id !== 'custom'
                ? 'Saves tracking info only — raw secrets stay on server.'
                : 'Store real API secrets inside server environment settings.'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${t.ghostBtn}`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving
                  ? 'Saving...'
                  : draft.id
                    ? 'Update Tracking Record'
                    : activePreset.id !== 'custom'
                      ? 'Save Tracking Record'
                      : 'Save to Vault'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
