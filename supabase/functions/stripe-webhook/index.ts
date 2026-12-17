import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  isStripePaymentIntentId,
  serverJsonResponse,
  timingSafeEqual,
} from '../_shared/cors.ts';

async function verifyStripeSignature(
  rawBody: string,
  sigHeader: string | null,
  secret: string
): Promise<boolean> {
  if (!sigHeader) return false;

  let timestamp = '';
  const v1Signatures: string[] = [];

  for (const item of sigHeader.split(',')) {
    const eqIdx = item.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = item.slice(0, eqIdx).trim();
    const val = item.slice(eqIdx + 1).trim();
    if (key === 't' && !timestamp) {
      timestamp = val;
    } else if (key === 'v1' && val) {
      v1Signatures.push(val.toLowerCase());
    }
  }

  if (!/^\d+$/.test(timestamp) || v1Signatures.length === 0) return false;

  // Reject events older than 5 minutes to protect against replay attacks
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(ageSeconds) || ageSeconds > 300) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signedPayload = `${timestamp}.${rawBody}`;
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(signedPayload));
  const computedHex = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  // Support multiple v1 signatures sent during Stripe webhook secret rotation
  return v1Signatures.some((sig) => timingSafeEqual(computedHex, sig));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return serverJsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');

  if (!supabaseUrl || !serviceRoleKey || !webhookSecret) {
    console.error('[stripe-webhook] Missing required webhook or Supabase environment secrets');
    return serverJsonResponse({ error: 'Webhook service misconfigured' }, 500);
  }

  const rawBody = await req.text();
  const sigHeader = req.headers.get('stripe-signature');
  const valid = await verifyStripeSignature(rawBody, sigHeader, webhookSecret);

  if (!valid) {
    return serverJsonResponse({ error: 'Invalid webhook signature' }, 400);
  }

  let event: { type?: string; data?: { object?: { id?: string; status?: string } } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return serverJsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  try {
    if (event.type === 'payment_intent.succeeded') {
      const pi = event.data?.object;
      if (isStripePaymentIntentId(pi?.id)) {
        const { error } = await adminClient.rpc('mark_order_paid_from_stripe', {
          p_provider_payment_id: pi.id,
          p_paid_at: new Date().toISOString(),
        });
        if (error) {
          console.error('[stripe-webhook] mark_order_paid_from_stripe failed:', error.message);
          return serverJsonResponse({ error: 'Failed to process payment event' }, 500);
        }
      }
    } else if (
      event.type === 'payment_intent.payment_failed' ||
      event.type === 'payment_intent.canceled'
    ) {
      const pi = event.data?.object;
      if (isStripePaymentIntentId(pi?.id)) {
        const { data: payment, error: lookupError } = await adminClient
          .from('payments')
          .select('order_id')
          .eq('provider_payment_id', pi.id)
          .maybeSingle();

        if (lookupError) {
          console.error('[stripe-webhook] Payment lookup failed:', lookupError.message);
          return serverJsonResponse({ error: 'Failed to process cancellation event' }, 500);
        }

        if (payment?.order_id) {
          const { error: cancelError } = await adminClient.rpc('cancel_order_atomic', {
            p_order_id: payment.order_id,
            p_reason: 'การชำระเงิน PromptPay ถูกยกเลิกหรือไม่สำเร็จ',
          });
          if (cancelError) {
            console.error('[stripe-webhook] cancel_order_atomic failed:', cancelError.message);
            return serverJsonResponse({ error: 'Failed to process cancellation event' }, 500);
          }
        }
      }
    }

    return serverJsonResponse({ received: true });
  } catch (err) {
    console.error('[stripe-webhook] Unexpected processing error:', err);
    return serverJsonResponse({ error: 'Webhook processing failed' }, 500);
  }
});
