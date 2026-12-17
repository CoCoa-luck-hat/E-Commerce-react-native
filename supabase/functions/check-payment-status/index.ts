import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  getCorsHeaders,
  isStripePaymentIntentId,
  isUuid,
  jsonResponse,
} from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, req);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      console.error('[check-payment-status] Missing Supabase configuration');
      return jsonResponse({ error: 'Service misconfigured' }, 500, req);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return jsonResponse({ error: 'Unauthorized' }, 401, req);

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();
    if (userError || !user) return jsonResponse({ error: 'Unauthorized' }, 401, req);

    let body: { orderId?: unknown };
    try {
      body = (await req.json()) as { orderId?: unknown };
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400, req);
    }

    if (!isUuid(body.orderId)) {
      return jsonResponse({ error: 'Invalid orderId' }, 400, req);
    }
    const orderId = body.orderId;

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Check layer-1 expiry first
    const { data: expiredRows } = await adminClient.rpc('release_expired_orders');
    if (stripeSecretKey && Array.isArray(expiredRows)) {
      for (const row of expiredRows) {
        if (isStripePaymentIntentId(row?.provider_payment_id)) {
          await fetch(
            `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(row.provider_payment_id)}/cancel`,
            {
              method: 'POST',
              headers: { Authorization: `Bearer ${stripeSecretKey}` },
            }
          ).catch(() => {});
        }
      }
    }

    const { data: order, error: orderError } = await adminClient
      .from('orders')
      .select('id, user_id, status, payments(*)')
      .eq('id', orderId)
      .single();

    if (orderError || !order) {
      return jsonResponse({ error: 'ไม่พบคำสั่งซื้อ' }, 404, req);
    }

    if (order.user_id !== user.id) {
      const { data: profile } = await adminClient
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      if (profile?.role !== 'admin') {
        return jsonResponse({ error: 'Forbidden' }, 403, req);
      }
    }

    const payment = Array.isArray(order.payments) ? order.payments[0] : order.payments;

    if (
      order.status === 'pending_payment' &&
      isStripePaymentIntentId(payment?.provider_payment_id) &&
      stripeSecretKey
    ) {
      const stripeRes = await fetch(
        `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(payment.provider_payment_id)}`,
        {
          headers: { Authorization: `Bearer ${stripeSecretKey}` },
        }
      );

      if (stripeRes.ok) {
        const pi = await stripeRes.json();
        if (pi.status === 'succeeded' && isStripePaymentIntentId(pi.id)) {
          const { error: paidErr } = await adminClient.rpc('mark_order_paid_from_stripe', {
            p_provider_payment_id: pi.id,
            p_paid_at: new Date().toISOString(),
          });
          if (paidErr) {
            console.error('[check-payment-status] mark_order_paid_from_stripe failed:', paidErr.message);
            return jsonResponse({ error: 'ไม่สามารถอัปเดตสถานะการชำระเงินได้' }, 500, req);
          }
          return jsonResponse({ orderStatus: 'paid', paymentStatus: 'succeeded' }, 200, req);
        }

        if (pi.status === 'canceled') {
          const { error: cancelErr } = await adminClient.rpc('cancel_order_atomic', {
            p_order_id: order.id,
            p_reason: 'การชำระเงิน PromptPay ถูกยกเลิก',
          });
          if (cancelErr) {
            console.error('[check-payment-status] cancel_order_atomic failed:', cancelErr.message);
            return jsonResponse({ error: 'ไม่สามารถอัปเดตสถานะคำสั่งซื้อได้' }, 500, req);
          }
          return jsonResponse({ orderStatus: 'cancelled', paymentStatus: 'cancelled' }, 200, req);
        }
      }
    }

    return jsonResponse(
      {
        orderStatus: order.status,
        paymentStatus: payment?.status ?? 'pending',
      },
      200,
      req
    );
  } catch (err) {
    console.error('[check-payment-status] Unexpected error:', err);
    return jsonResponse({ error: 'ไม่สามารถตรวจสอบสถานะการชำระเงินได้' }, 500, req);
  }
});
