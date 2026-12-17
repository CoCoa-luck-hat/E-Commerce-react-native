import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getCorsHeaders, isUuid, jsonResponse } from '../_shared/cors.ts';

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

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !stripeSecretKey) {
      console.error('[create-promptpay-payment] Missing required environment configuration');
      return jsonResponse(
        { error: 'ระบบชำระเงินยังไม่พร้อมใช้งาน กรุณาติดต่อร้านค้า' },
        503,
        req
      );
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Unauthorized' }, 401, req);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401, req);
    }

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

    // Release any expired orders before issuing QR
    await adminClient.rpc('release_expired_orders');

    const { data: order, error: orderError } = await adminClient
      .from('orders')
      .select('*, payments(*)')
      .eq('id', orderId)
      .single();

    if (orderError || !order) {
      return jsonResponse({ error: 'ไม่พบคำสั่งซื้อ' }, 404, req);
    }

    if (order.user_id !== user.id) {
      return jsonResponse({ error: 'ไม่มีสิทธิ์เข้าถึงคำสั่งซื้อนี้' }, 403, req);
    }

    if (order.payment_method !== 'promptpay') {
      return jsonResponse({ error: 'คำสั่งซื้อนี้ไม่ได้เลือกการชำระเงินผ่าน PromptPay' }, 400, req);
    }

    if (order.status !== 'pending_payment') {
      return jsonResponse({ error: 'ออเดอร์นี้ไม่ได้อยู่ในสถานะรอชำระเงิน' }, 400, req);
    }

    const existingPayment = Array.isArray(order.payments) ? order.payments[0] : order.payments;
    if (
      existingPayment?.provider_payment_id &&
      existingPayment?.qr_image_url &&
      existingPayment.status === 'pending' &&
      (!existingPayment.expires_at || new Date(existingPayment.expires_at).getTime() > Date.now())
    ) {
      return jsonResponse(
        {
          paymentIntentId: existingPayment.provider_payment_id,
          qrImageUrl: existingPayment.qr_image_url,
          qrPayload: existingPayment.qr_payload,
          hostedInstructionsUrl: existingPayment.hosted_instructions_url,
          expiresAt: existingPayment.expires_at,
          amount: Number(order.total_amount),
        },
        200,
        req
      );
    }

    // Create & confirm Stripe PromptPay PaymentIntent directly via Stripe REST API
    const amountSatang = Math.round(Number(order.total_amount) * 100);
    if (!Number.isFinite(amountSatang) || amountSatang <= 0) {
      return jsonResponse({ error: 'ยอดชำระของคำสั่งซื้อไม่ถูกต้อง' }, 400, req);
    }
    const email = user.email ?? 'customer@velastudio.th';

    const form = new URLSearchParams();
    form.set('amount', String(amountSatang));
    form.set('currency', 'thb');
    form.set('payment_method_types[0]', 'promptpay');
    form.set('confirm', 'true');
    form.set('payment_method_data[type]', 'promptpay');
    form.set('payment_method_data[billing_details][email]', email);
    form.set('description', `VELA STUDIO Order ${order.order_number}`);
    form.set('metadata[order_id]', order.id);
    form.set('metadata[order_number]', order.order_number);

    const stripeRes = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': `promptpay-${order.id}`,
      },
      body: form.toString(),
    });

    const pi = await stripeRes.json();
    if (!stripeRes.ok) {
      console.error('[create-promptpay-payment] Stripe API error:', pi?.error?.message ?? stripeRes.status);
      return jsonResponse(
        { error: 'ไม่สามารถสร้าง PromptPay QR ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง' },
        502,
        req
      );
    }

    const qrAction = pi?.next_action?.promptpay_display_qr_code ?? {};
    const qrImageUrl: string | null = qrAction.image_url_png ?? null;
    const qrPayload: string | null = qrAction.data ?? qrAction.data_string ?? null;
    const hostedInstructionsUrl: string | null = qrAction.hosted_instructions_url ?? null;

    const { data: settings } = await adminClient
      .from('store_settings')
      .select('promptpay_expiry_minutes')
      .eq('id', 1)
      .maybeSingle();

    const expiryMinutes = settings?.promptpay_expiry_minutes ?? 15;
    const expiresAt =
      existingPayment?.expires_at ?? new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString();

    const { error: updateError } = await adminClient
      .from('payments')
      .update({
        provider: 'stripe',
        provider_payment_id: pi.id,
        qr_image_url: qrImageUrl,
        qr_payload: qrPayload,
        hosted_instructions_url: hostedInstructionsUrl,
        expires_at: expiresAt,
      })
      .eq('order_id', order.id);

    if (updateError) {
      console.error('[create-promptpay-payment] Failed to save payment record:', updateError.message);
      return jsonResponse({ error: 'ไม่สามารถบันทึกข้อมูลการชำระเงินได้' }, 500, req);
    }

    return jsonResponse(
      {
        paymentIntentId: pi.id,
        qrImageUrl,
        qrPayload,
        hostedInstructionsUrl,
        expiresAt,
        amount: Number(order.total_amount),
      },
      200,
      req
    );
  } catch (err) {
    console.error('[create-promptpay-payment] Unexpected error:', err);
    return jsonResponse({ error: 'เกิดข้อผิดพลาดในการสร้าง PromptPay QR' }, 500, req);
  }
});
