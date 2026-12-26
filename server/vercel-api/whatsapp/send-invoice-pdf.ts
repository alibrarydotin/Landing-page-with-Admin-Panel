import {
  ensureMethod,
  getWhatsAppConfig,
  normalizeWhatsAppPhone,
  parseJsonBody,
  parseValidatedPdfPayload,
  sanitizePdfFilename,
  sendJson,
  setNoStoreHeaders,
  verifyStaffRequest,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib/shared.js';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (!ensureMethod(req, res, ['POST'])) return;
  setNoStoreHeaders(res);

  try {
    const waCfg = getWhatsAppConfig();
    if (!waCfg) {
      sendJson(res, 503, {
        configured: false,
        fallbackAllowed: true,
        error:
          'Direct WhatsApp Cloud API is not configured yet. Add WHATSAPP_CLOUD_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Vercel Environment Variables.',
      });
      return;
    }

    const authResult = await verifyStaffRequest(req);
    if (!authResult.ok) {
      sendJson(res, authResult.status, { configured: true, error: authResult.error });
      return;
    }

    const parsed = await parseJsonBody<{
      phone?: unknown;
      filename?: unknown;
      pdfBase64?: unknown;
    }>(req, 12 * 1024 * 1024);

    if (!parsed.ok) {
      sendJson(res, parsed.status, { configured: true, error: parsed.error });
      return;
    }

    const body = parsed.data;
    const recipientPhone = normalizeWhatsAppPhone(body.phone);
    if (!recipientPhone) {
      sendJson(res, 400, {
        configured: true,
        error: 'Valid 10-digit WhatsApp mobile number is required.',
      });
      return;
    }

    const parsedPdf = parseValidatedPdfPayload(body.pdfBase64);
    if (!parsedPdf.ok) {
      sendJson(res, 400, { configured: true, error: parsedPdf.error });
      return;
    }

    const filename = sanitizePdfFilename(body.filename);

    const formData = new FormData();
    formData.append('messaging_product', 'whatsapp');
    formData.append('type', 'application/pdf');
    formData.append(
      'file',
      new Blob([new Uint8Array(parsedPdf.buffer)], { type: 'application/pdf' }),
      filename
    );

    const mediaRes = await fetch(
      `https://graph.facebook.com/v21.0/${waCfg.phoneNumberId}/media`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waCfg.token}`,
        },
        body: formData,
      }
    );

    const mediaJson = (await mediaRes.json()) as {
      id?: string;
      error?: { message?: string; code?: number };
    };

    if (!mediaRes.ok || !mediaJson.id) {
      sendJson(res, 502, {
        configured: true,
        fallbackAllowed: true,
        error:
          mediaJson.error?.message || 'WhatsApp Cloud API rejected the A4 PDF media upload.',
      });
      return;
    }

    const messagePayload = waCfg.templateName
      ? {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: recipientPhone,
          type: 'template',
          template: {
            name: waCfg.templateName,
            language: { code: waCfg.templateLang },
            components: [
              {
                type: 'header',
                parameters: [
                  {
                    type: 'document',
                    document: {
                      id: mediaJson.id,
                      filename,
                    },
                  },
                ],
              },
            ],
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: recipientPhone,
          type: 'document',
          document: {
            id: mediaJson.id,
            filename,
          },
        };

    const msgRes = await fetch(
      `https://graph.facebook.com/v21.0/${waCfg.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waCfg.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messagePayload),
      }
    );

    const msgJson = (await msgRes.json()) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number };
    };

    if (!msgRes.ok) {
      sendJson(res, 502, {
        configured: true,
        fallbackAllowed: true,
        error:
          msgJson.error?.message ||
          'WhatsApp Cloud API could not deliver the A4 PDF bill to this number.',
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      configured: true,
      messageId: msgJson.messages?.[0]?.id || '',
      to: recipientPhone,
      filename,
    });
  } catch (err) {
    console.error('WhatsApp PDF dispatch error:', err);
    sendJson(res, 500, {
      configured: true,
      fallbackAllowed: true,
      error: 'Unexpected error while dispatching A4 PDF on WhatsApp.',
    });
  }
}
