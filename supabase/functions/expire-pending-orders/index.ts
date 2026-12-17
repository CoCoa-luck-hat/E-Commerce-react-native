import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  isStripePaymentIntentId,
  serverJsonResponse,
  timingSafeEqual,
} from '../_shared/cors.ts';

/**
 * Layer-2 Zombie-Stock Cleanup Cron Edge Function.
 * Invoke every 5 minutes via Supabase Cron / pg_cron with header:
 *   Authorization: Bearer <CRON_SECRET>
 */
Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return serverJsonResponse({ error: 'Method not allowed' }, 405);
  }

  const cronSecret = Deno.env.get('CRON_SECRET')?.trim();
  if (!cronSecret) {
    console.error('[expire-pending-orders] CRON_SECRET is not configured');
    return serverJsonResponse({ error: 'Service misconfigured' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!timingSafeEqual(authHeader, `Bearer ${cronSecret}`)) {
    return serverJsonResponse({ error: 'Unauthorized' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('[expire-pending-orders] Missing Supabase environment configuration');
    return serverJsonResponse({ error: 'Service misconfigured' }, 500);
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: expiredRows, error } = await adminClient.rpc('release_expired_orders');

    if (error) {
      console.error('[expire-pending-orders] release_expired_orders RPC failed:', error.message);
      return serverJsonResponse({ error: 'Failed to release expired orders' }, 500);
    }

    const canceledStripeIds: string[] = [];
    if (stripeSecretKey && Array.isArray(expiredRows)) {
      for (const row of expiredRows) {
        if (isStripePaymentIntentId(row?.provider_payment_id)) {
          try {
            const res = await fetch(
              `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(row.provider_payment_id)}/cancel`,
              {
                method: 'POST',
                headers: { Authorization: `Bearer ${stripeSecretKey}` },
              }
            );
            if (res.ok) {
              canceledStripeIds.push(row.provider_payment_id);
            }
          } catch (cancelErr) {
            console.error('[expire-pending-orders] Failed to cancel Stripe PaymentIntent:', cancelErr);
          }
        }
      }
    }

    return serverJsonResponse({
      releasedCount: Array.isArray(expiredRows) ? expiredRows.length : 0,
      canceledStripeCount: canceledStripeIds.length,
    });
  } catch (err) {
    console.error('[expire-pending-orders] Unexpected error:', err);
    return serverJsonResponse({ error: 'Internal server error' }, 500);
  }
});
