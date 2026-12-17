-- VELA STUDIO Atomic RPC Functions (Stock Transactions, Zombie-Stock Release, Fulfillment, Verified Reviews)
-- Hardened with strict EXECUTE privilege boundaries, service_role verification, coupon restoration, and deadlock-safe row locking.

-- 1. Layer-1 & Layer-2 Zombie-Stock Prevention: Release expired unpaid PromptPay orders atomically
-- Internal / service_role only — NEVER callable directly by anon or authenticated clients.
CREATE OR REPLACE FUNCTION public.release_expired_orders()
RETURNS TABLE (
  order_id UUID,
  provider_payment_id TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_item RECORD;
BEGIN
  FOR v_rec IN
    SELECT o.id AS oid, o.order_number, o.user_id, o.coupon_id, p.id AS pid, p.provider_payment_id AS stripe_pi
    FROM public.orders o
    JOIN public.payments p ON p.order_id = o.id
    WHERE o.status = 'pending_payment'
      AND p.status = 'pending'
      AND p.expires_at IS NOT NULL
      AND p.expires_at <= NOW()
    FOR UPDATE OF o, p SKIP LOCKED
  LOOP
    -- Restore stock atomically in deterministic variant order to prevent deadlocks
    FOR v_item IN
      SELECT variant_id, product_id, quantity
      FROM public.order_items
      WHERE order_items.order_id = v_rec.oid
      ORDER BY variant_id
    LOOP
      UPDATE public.product_variants
      SET stock = stock + v_item.quantity
      WHERE id = v_item.variant_id;

      UPDATE public.products
      SET sold_count = GREATEST(0, sold_count - v_item.quantity)
      WHERE id = v_item.product_id;
    END LOOP;

    -- Restore coupon usage slot so expired unpaid orders cannot exhaust limited coupons
    IF v_rec.coupon_id IS NOT NULL THEN
      UPDATE public.coupons
      SET used_count = GREATEST(0, used_count - 1)
      WHERE id = v_rec.coupon_id;
    END IF;

    UPDATE public.orders
    SET status = 'cancelled',
        cancelled_at = NOW(),
        cancel_reason = 'หมดเวลาชำระเงิน PromptPay QR โดยอัตโนมัติ'
    WHERE id = v_rec.oid;

    UPDATE public.payments
    SET status = 'expired'
    WHERE id = v_rec.pid;

    INSERT INTO public.notifications (user_id, title, body, type, order_id)
    VALUES (
      v_rec.user_id,
      'ออเดอร์หมดเวลาชำระเงิน',
      format('คำสั่งซื้อ %s ถูกยกเลิกอัตโนมัติเนื่องจากเกินกำหนดเวลาชำระเงิน PromptPay QR', v_rec.order_number),
      'payment',
      v_rec.oid
    );

    order_id := v_rec.oid;
    provider_payment_id := v_rec.stripe_pi;
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.release_expired_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_expired_orders() TO service_role;

-- 2. Atomic Order Creation with FOR UPDATE Stock Locking & Server-Side Pricing
CREATE OR REPLACE FUNCTION public.create_order_atomic(
  p_items JSONB,
  p_shipping_address JSONB,
  p_shipping_method TEXT,
  p_payment_method TEXT,
  p_coupon_code TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_settings public.store_settings%ROWTYPE;
  v_item RECORD;
  v_raw RECORD;
  v_variant public.product_variants%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_subtotal NUMERIC(12, 2) := 0;
  v_discount NUMERIC(12, 2) := 0;
  v_shipping_fee NUMERIC(12, 2) := 0;
  v_total NUMERIC(12, 2) := 0;
  v_coupon public.coupons%ROWTYPE;
  v_has_coupon BOOLEAN := FALSE;
  v_order_id UUID;
  v_order_number TEXT;
  v_initial_status TEXT;
  v_payment_provider TEXT;
  v_expires_at TIMESTAMPTZ;
  v_admin RECORD;
  v_qty INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'กรุณาเข้าสู่ระบบก่อนทำรายการสั่งซื้อ';
  END IF;

  IF p_payment_method NOT IN ('promptpay', 'cod') THEN
    RAISE EXCEPTION 'รูปแบบการชำระเงินไม่ถูกต้อง';
  END IF;

  IF p_shipping_method NOT IN ('standard', 'express') THEN
    RAISE EXCEPTION 'รูปแบบการจัดส่งไม่ถูกต้อง';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'ไม่มีสินค้าในคำสั่งซื้อ';
  END IF;

  IF jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'จำนวนรายการสินค้าในคำสั่งซื้อเกินกำหนด';
  END IF;

  IF p_shipping_address IS NULL
     OR jsonb_typeof(p_shipping_address) <> 'object'
     OR COALESCE(btrim(p_shipping_address ->> 'recipientName'), '') = ''
     OR COALESCE(btrim(p_shipping_address ->> 'phone'), '') = ''
     OR COALESCE(btrim(p_shipping_address ->> 'addressLine'), '') = ''
     OR COALESCE(btrim(p_shipping_address ->> 'subdistrict'), '') = ''
     OR COALESCE(btrim(p_shipping_address ->> 'district'), '') = ''
     OR COALESCE(btrim(p_shipping_address ->> 'province'), '') = ''
     OR COALESCE(btrim(p_shipping_address ->> 'postalCode'), '') !~ '^[0-9]{5}$'
  THEN
    RAISE EXCEPTION 'ข้อมูลที่อยู่จัดส่งไม่ครบถ้วนหรือไม่ถูกต้อง';
  END IF;

  -- Validate every element individually before aggregating so negative/null quantities cannot cancel out
  FOR v_raw IN SELECT elem FROM jsonb_array_elements(p_items) AS elem
  LOOP
    IF COALESCE(btrim(v_raw.elem ->> 'variant_id'), '') = '' THEN
      RAISE EXCEPTION 'รหัสตัวเลือกสินค้าไม่ถูกต้อง';
    END IF;
    IF (v_raw.elem ->> 'quantity') IS NULL OR (v_raw.elem ->> 'quantity') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'จำนวนสินค้าต้องเป็นจำนวนเต็มบวก';
    END IF;
    v_qty := (v_raw.elem ->> 'quantity')::INTEGER;
    IF v_qty <= 0 OR v_qty > 999 THEN
      RAISE EXCEPTION 'จำนวนสินค้าต้องอยู่ระหว่าง 1 ถึง 999 ชิ้น';
    END IF;
  END LOOP;

  -- Layer-1 lazy expiry: release any expired PromptPay reservations before checking stock
  PERFORM public.release_expired_orders();

  SELECT * INTO v_settings FROM public.store_settings WHERE id = 1;
  IF NOT FOUND THEN
    v_settings.standard_shipping_fee := 40;
    v_settings.express_shipping_fee := 70;
    v_settings.free_shipping_threshold := 1000;
    v_settings.promptpay_expiry_minutes := 15;
  END IF;

  -- Lock variants in deterministic order to avoid deadlocks
  FOR v_item IN
    SELECT
      (elem ->> 'variant_id')::TEXT AS variant_id,
      SUM((elem ->> 'quantity')::INTEGER)::INTEGER AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem ->> 'variant_id')::TEXT
    ORDER BY (elem ->> 'variant_id')::TEXT
  LOOP
    IF v_item.quantity <= 0 OR v_item.quantity > 999 THEN
      RAISE EXCEPTION 'จำนวนสินค้าต้องอยู่ระหว่าง 1 ถึง 999 ชิ้น';
    END IF;

    SELECT * INTO v_variant
    FROM public.product_variants
    WHERE id = v_item.variant_id AND is_active = TRUE
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ไม่พบตัวเลือกสินค้าที่เลือกหรือสินค้าถูกปิดการขายแล้ว';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_variant.product_id AND is_active = TRUE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'สินค้านี้ไม่พร้อมจำหน่ายในขณะนี้';
    END IF;

    IF v_variant.stock < v_item.quantity THEN
      RAISE EXCEPTION 'สินค้า "%s" (%s / %s) คงเหลือเพียง %s ชิ้น',
        v_product.name, v_variant.color_name, v_variant.size, v_variant.stock;
    END IF;

    v_subtotal := v_subtotal + (v_variant.price * v_item.quantity);
  END LOOP;

  -- Validate coupon server-side if provided
  IF p_coupon_code IS NOT NULL AND btrim(p_coupon_code) <> '' THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE UPPER(code) = UPPER(btrim(p_coupon_code))
    FOR UPDATE;

    IF NOT FOUND OR v_coupon.is_active = FALSE THEN
      RAISE EXCEPTION 'โค้ดส่วนลดไม่ถูกต้องหรือถูกปิดใช้งานแล้ว';
    END IF;

    IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at <= NOW() THEN
      RAISE EXCEPTION 'โค้ดส่วนลดนี้หมดอายุแล้ว';
    END IF;

    IF v_coupon.usage_limit IS NOT NULL AND v_coupon.used_count >= v_coupon.usage_limit THEN
      RAISE EXCEPTION 'สิทธิ์การใช้โค้ดส่วนลดนี้เต็มแล้ว';
    END IF;

    IF v_subtotal < v_coupon.min_spend THEN
      RAISE EXCEPTION 'ยอดสั่งซื้อไม่ถึงขั้นต่ำสำหรับโค้ดส่วนลดนี้';
    END IF;

    IF v_coupon.discount_type = 'percent' THEN
      v_discount := ROUND((v_subtotal * LEAST(100, v_coupon.discount_value)) / 100.0);
      IF v_coupon.max_discount IS NOT NULL AND v_coupon.max_discount > 0 THEN
        v_discount := LEAST(v_discount, v_coupon.max_discount);
      END IF;
    ELSE
      v_discount := ROUND(v_coupon.discount_value);
    END IF;

    v_discount := GREATEST(0, LEAST(v_discount, v_subtotal));
    v_has_coupon := TRUE;

    UPDATE public.coupons
    SET used_count = used_count + 1
    WHERE id = v_coupon.id;
  END IF;

  -- Compute shipping fee
  IF p_shipping_method = 'express' THEN
    v_shipping_fee := v_settings.express_shipping_fee;
  ELSIF v_settings.free_shipping_threshold > 0 AND v_subtotal >= v_settings.free_shipping_threshold THEN
    v_shipping_fee := 0;
  ELSE
    v_shipping_fee := v_settings.standard_shipping_fee;
  END IF;

  v_total := GREATEST(0, v_subtotal - v_discount + v_shipping_fee);

  v_order_number := 'VL-' || to_char(NOW() AT TIME ZONE 'Asia/Bangkok', 'YYYYMMDD') || '-' ||
    upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 5));

  IF p_payment_method = 'promptpay' THEN
    v_initial_status := 'pending_payment';
    v_payment_provider := 'stripe';
    v_expires_at := NOW() + make_interval(mins => v_settings.promptpay_expiry_minutes);
  ELSE
    v_initial_status := 'confirmed';
    v_payment_provider := 'cod';
    v_expires_at := NULL;
  END IF;

  INSERT INTO public.orders (
    order_number, user_id, status, payment_method, shipping_method,
    shipping_address, subtotal, discount_amount, shipping_fee, total_amount,
    coupon_id, coupon_code, note
  )
  VALUES (
    v_order_number, v_user_id, v_initial_status, p_payment_method, p_shipping_method,
    p_shipping_address, v_subtotal, v_discount, v_shipping_fee, v_total,
    CASE WHEN v_has_coupon THEN v_coupon.id ELSE NULL END,
    CASE WHEN v_has_coupon THEN v_coupon.code ELSE NULL END,
    NULLIF(left(btrim(COALESCE(p_note, '')), 400), '')
  )
  RETURNING id INTO v_order_id;

  -- Insert order items & atomically decrement stock
  FOR v_item IN
    SELECT
      (elem ->> 'variant_id')::TEXT AS variant_id,
      SUM((elem ->> 'quantity')::INTEGER)::INTEGER AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem ->> 'variant_id')::TEXT
    ORDER BY (elem ->> 'variant_id')::TEXT
  LOOP
    SELECT * INTO v_variant FROM public.product_variants WHERE id = v_item.variant_id;
    SELECT * INTO v_product FROM public.products WHERE id = v_variant.product_id;

    UPDATE public.product_variants
    SET stock = stock - v_item.quantity
    WHERE id = v_variant.id;

    UPDATE public.products
    SET sold_count = sold_count + v_item.quantity
    WHERE id = v_product.id;

    INSERT INTO public.order_items (
      order_id, product_id, variant_id, product_name, variant_label,
      image_url, unit_price, quantity, line_total
    )
    VALUES (
      v_order_id,
      v_product.id,
      v_variant.id,
      v_product.name,
      v_variant.color_name || ' • ' || v_variant.size,
      COALESCE(v_variant.image_url, v_product.images[1], ''),
      v_variant.price,
      v_item.quantity,
      v_variant.price * v_item.quantity
    );
  END LOOP;

  -- Insert initial payment record
  INSERT INTO public.payments (
    order_id, provider, amount, currency, status, expires_at
  )
  VALUES (
    v_order_id,
    v_payment_provider,
    v_total,
    'thb',
    'pending',
    v_expires_at
  );

  -- Notify buyer
  INSERT INTO public.notifications (user_id, title, body, type, order_id)
  VALUES (
    v_user_id,
    CASE WHEN p_payment_method = 'cod' THEN 'ยืนยันคำสั่งซื้อ (COD) แล้ว' ELSE 'สร้างคำสั่งซื้อสำเร็จ รอชำระเงิน' END,
    CASE WHEN p_payment_method = 'cod'
      THEN format('ออเดอร์ %s ยืนยันเรียบร้อยแล้ว ยอดเก็บเงินปลายทาง ฿%s', v_order_number, ROUND(v_total))
      ELSE format('ออเดอร์ %s กรุณาสแกน PromptPay QR ภายใน %s นาที (ยอด ฿%s)', v_order_number, v_settings.promptpay_expiry_minutes, ROUND(v_total))
    END,
    CASE WHEN p_payment_method = 'cod' THEN 'order' ELSE 'payment' END,
    v_order_id
  );

  -- Notify admins for COD immediately (PromptPay notifies admins upon payment succeeded)
  IF p_payment_method = 'cod' THEN
    FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'admin'
    LOOP
      INSERT INTO public.notifications (user_id, title, body, type, order_id)
      VALUES (
        v_admin.id,
        'มีออเดอร์ COD ใหม่',
        format('ออเดอร์ %s ยอด ฿%s รอแพ็กสินค้า', v_order_number, ROUND(v_total)),
        'admin',
        v_order_id
      );
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'status', v_initial_status,
    'total_amount', v_total,
    'expires_at', v_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_order_atomic(JSONB, JSONB, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order_atomic(JSONB, JSONB, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- 3. Atomic Order Cancellation, Stock Restore & Coupon Restoration
-- Explicitly requires service_role JWT claim, admin role, or authenticated order owner before payment/COD pre-pack.
-- NEVER trusts auth.uid() IS NULL (which anon also produces!).
CREATE OR REPLACE FUNCTION public.cancel_order_atomic(
  p_order_id UUID,
  p_reason TEXT DEFAULT 'ลูกค้าขอยกเลิกคำสั่งซื้อ'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_jwt_role TEXT := COALESCE(auth.role(), '');
  v_is_service_role BOOLEAN := (v_jwt_role = 'service_role');
  v_is_admin BOOLEAN := public.is_admin();
  v_order public.orders%ROWTYPE;
  v_item RECORD;
BEGIN
  IF NOT v_is_service_role AND v_user_id IS NULL THEN
    RAISE EXCEPTION 'กรุณาเข้าสู่ระบบก่อนยกเลิกคำสั่งซื้อ';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบคำสั่งซื้อ';
  END IF;

  IF v_order.status = 'cancelled' THEN
    RETURN;
  END IF;

  IF v_order.status = 'delivered' THEN
    RAISE EXCEPTION 'ไม่สามารถยกเลิกคำสั่งซื้อที่จัดส่งสำเร็จแล้วได้';
  END IF;

  IF NOT v_is_service_role AND NOT v_is_admin THEN
    IF v_order.user_id <> v_user_id THEN
      RAISE EXCEPTION 'คุณไม่มีสิทธิ์ยกเลิกคำสั่งซื้อนี้';
    END IF;

    IF NOT (
      v_order.status = 'pending_payment'
      OR (v_order.status = 'confirmed' AND v_order.payment_method = 'cod')
    ) THEN
      RAISE EXCEPTION 'ไม่สามารถยกเลิกออเดอร์ที่ชำระเงินแล้วหรืออยู่ระหว่างจัดเตรียมได้ กรุณาติดต่อร้านค้า';
    END IF;
  END IF;

  -- Restore stock in deterministic variant order to avoid deadlocks
  FOR v_item IN
    SELECT variant_id, product_id, quantity
    FROM public.order_items
    WHERE order_id = v_order.id
    ORDER BY variant_id
  LOOP
    UPDATE public.product_variants
    SET stock = stock + v_item.quantity
    WHERE id = v_item.variant_id;

    UPDATE public.products
    SET sold_count = GREATEST(0, sold_count - v_item.quantity)
    WHERE id = v_item.product_id;
  END LOOP;

  -- Restore coupon usage count
  IF v_order.coupon_id IS NOT NULL THEN
    UPDATE public.coupons
    SET used_count = GREATEST(0, used_count - 1)
    WHERE id = v_order.coupon_id;
  END IF;

  UPDATE public.orders
  SET status = 'cancelled',
      cancelled_at = NOW(),
      cancel_reason = COALESCE(NULLIF(left(btrim(p_reason), 300), ''), 'ยกเลิกคำสั่งซื้อ')
  WHERE id = v_order.id;

  UPDATE public.payments
  SET status = CASE WHEN status = 'succeeded' THEN 'succeeded' ELSE 'cancelled' END
  WHERE order_id = v_order.id;

  INSERT INTO public.notifications (user_id, title, body, type, order_id)
  VALUES (
    v_order.user_id,
    'ยกเลิกคำสั่งซื้อเรียบร้อย',
    format('ออเดอร์ %s ถูกยกเลิกและคืนสต็อกสินค้าแล้ว', v_order.order_number),
    'order',
    v_order.id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_order_atomic(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_order_atomic(UUID, TEXT) TO authenticated, service_role;

-- 4. Idempotent Stripe Webhook / Status-Check Payment Confirmation (STRICTLY service_role ONLY)
CREATE OR REPLACE FUNCTION public.mark_order_paid_from_stripe(
  p_provider_payment_id TEXT,
  p_paid_at TIMESTAMPTZ DEFAULT NOW()
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_admin RECORD;
BEGIN
  -- Defense-in-depth guard: reject direct calls from anon/authenticated even if grants are misconfigured
  IF COALESCE(auth.role(), '') <> 'service_role' AND current_user NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'Forbidden: service_role required';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE provider_payment_id = p_provider_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_payment.order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- Idempotent guard
  IF v_payment.status = 'succeeded' THEN
    RETURN v_order.id;
  END IF;

  UPDATE public.payments
  SET status = 'succeeded',
      paid_at = COALESCE(p_paid_at, NOW())
  WHERE id = v_payment.id;

  -- Handle late payment arriving after order already expired/cancelled (stock was already restored)
  IF v_order.status = 'cancelled' THEN
    FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'admin'
    LOOP
      INSERT INTO public.notifications (user_id, title, body, type, order_id)
      VALUES (
        v_admin.id,
        'แจ้งเตือน: พบยอดโอนล่าช้าสำหรับออเดอร์ที่ยกเลิกแล้ว',
        format('ออเดอร์ %s ถูกยกเลิกไปแล้วแต่ได้รับยอดชำระ ฿%s กรุณาตรวจสอบและคืนเงินหรือติดต่อลูกค้า', v_order.order_number, ROUND(v_order.total_amount)),
        'admin',
        v_order.id
      );
    END LOOP;
    RETURN v_order.id;
  END IF;

  IF v_order.status NOT IN ('pending_payment', 'verifying_slip') THEN
    RETURN v_order.id;
  END IF;

  UPDATE public.orders
  SET status = 'paid',
      paid_at = COALESCE(p_paid_at, NOW())
  WHERE id = v_order.id;

  INSERT INTO public.notifications (user_id, title, body, type, order_id)
  VALUES (
    v_order.user_id,
    'ชำระเงินสำเร็จแล้ว',
    format('ออเดอร์ %s ชำระผ่าน PromptPay ยอด ฿%s สำเร็จแล้ว ร้านค้ากำลังเตรียมจัดส่ง', v_order.order_number, ROUND(v_order.total_amount)),
    'payment',
    v_order.id
  );

  FOR v_admin IN SELECT id FROM public.profiles WHERE role = 'admin'
  LOOP
    INSERT INTO public.notifications (user_id, title, body, type, order_id)
    VALUES (
      v_admin.id,
      'รับชำระ PromptPay สำเร็จ',
      format('ออเดอร์ %s ชำระเงินแล้ว (฿%s) พร้อมแพ็กจัดส่ง', v_order.order_number, ROUND(v_order.total_amount)),
      'admin',
      v_order.id
    );
  END LOOP;

  RETURN v_order.id;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_order_paid_from_stripe(TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_order_paid_from_stripe(TEXT, TIMESTAMPTZ) TO service_role;

-- 5. Admin Order Fulfillment Status Update
CREATE OR REPLACE FUNCTION public.update_order_status_admin(
  p_order_id UUID,
  p_status TEXT,
  p_tracking_carrier TEXT DEFAULT NULL,
  p_tracking_number TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_title TEXT;
  v_body TEXT;
  v_carrier TEXT;
  v_tracking TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น';
  END IF;

  IF p_status NOT IN (
    'pending_payment', 'verifying_slip', 'paid', 'confirmed', 'packing', 'shipped', 'delivered', 'cancelled'
  ) THEN
    RAISE EXCEPTION 'สถานะคำสั่งซื้อไม่ถูกต้อง';
  END IF;

  IF p_status = 'cancelled' THEN
    PERFORM public.cancel_order_atomic(p_order_id, 'ร้านค้ายกเลิกคำสั่งซื้อ');
    RETURN;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบคำสั่งซื้อ';
  END IF;

  IF v_order.status = 'cancelled' THEN
    RAISE EXCEPTION 'ไม่สามารถเปลี่ยนสถานะคำสั่งซื้อที่ยกเลิกแล้วได้';
  END IF;

  IF v_order.status = 'delivered' AND p_status <> 'delivered' THEN
    RAISE EXCEPTION 'ไม่สามารถย้อนสถานะคำสั่งซื้อที่จัดส่งสำเร็จแล้วได้';
  END IF;

  v_carrier := COALESCE(NULLIF(left(btrim(p_tracking_carrier), 80), ''), v_order.tracking_carrier);
  v_tracking := COALESCE(NULLIF(left(btrim(p_tracking_number), 80), ''), v_order.tracking_number);

  UPDATE public.orders
  SET status = p_status,
      tracking_carrier = v_carrier,
      tracking_number = v_tracking,
      paid_at = CASE WHEN p_status = 'paid' THEN COALESCE(paid_at, NOW()) ELSE paid_at END,
      shipped_at = CASE WHEN p_status = 'shipped' THEN COALESCE(shipped_at, NOW()) ELSE shipped_at END,
      delivered_at = CASE WHEN p_status = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END
  WHERE id = p_order_id;

  IF p_status = 'paid' THEN
    UPDATE public.payments
    SET status = 'succeeded', paid_at = COALESCE(paid_at, NOW())
    WHERE order_id = p_order_id AND status <> 'succeeded';
  ELSIF p_status = 'delivered' AND v_order.payment_method = 'cod' THEN
    UPDATE public.payments SET status = 'succeeded', paid_at = NOW() WHERE order_id = p_order_id;
  END IF;

  IF p_status = 'packing' THEN
    v_title := 'ร้านค้ากำลังแพ็กสินค้า';
    v_body := format('ออเดอร์ %s อยู่ระหว่างตรวจสอบคุณภาพและบรรจุพัสดุ', v_order.order_number);
  ELSIF p_status = 'shipped' THEN
    v_title := 'จัดส่งพัสดุแล้ว';
    v_body := format(
      'ออเดอร์ %s จัดส่งผ่าน %s เลขพัสดุ %s',
      v_order.order_number,
      COALESCE(v_carrier, 'ขนส่งมาตรฐาน'),
      COALESCE(v_tracking, '-')
    );
  ELSIF p_status = 'delivered' THEN
    v_title := 'จัดส่งสำเร็จ — รีวิวสินค้าได้เลย';
    v_body := format('ออเดอร์ %s จัดส่งถึงเรียบร้อยแล้ว ขอบคุณที่ช้อปกับ VELA STUDIO', v_order.order_number);
  ELSE
    v_title := 'อัปเดตสถานะคำสั่งซื้อ';
    v_body := format('ออเดอร์ %s เปลี่ยนสถานะเป็น %s', v_order.order_number, p_status);
  END IF;

  INSERT INTO public.notifications (user_id, title, body, type, order_id)
  VALUES (v_order.user_id, v_title, v_body, 'order', v_order.id);
END;
$$;

REVOKE ALL ON FUNCTION public.update_order_status_admin(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_order_status_admin(UUID, TEXT, TEXT, TEXT) TO authenticated;

-- 6. Verified Buyer Review Submission
CREATE OR REPLACE FUNCTION public.submit_verified_review(
  p_order_id UUID,
  p_product_id TEXT,
  p_rating INTEGER,
  p_comment TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_review_id UUID;
  v_comment TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'กรุณาเข้าสู่ระบบก่อนเขียนรีวิว';
  END IF;

  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'คะแนนต้องอยู่ระหว่าง 1 ถึง 5 ดาว';
  END IF;

  v_comment := left(btrim(COALESCE(p_comment, '')), 2000);

  IF NOT EXISTS (
    SELECT 1
    FROM public.orders o
    JOIN public.order_items oi ON oi.order_id = o.id
    WHERE o.id = p_order_id
      AND o.user_id = v_user_id
      AND o.status = 'delivered'
      AND oi.product_id = p_product_id
  ) THEN
    RAISE EXCEPTION 'สามารถรีวิวได้เฉพาะสินค้าในออเดอร์ที่ได้รับสินค้าแล้วเท่านั้น';
  END IF;

  INSERT INTO public.reviews (product_id, order_id, user_id, rating, comment)
  VALUES (p_product_id, p_order_id, v_user_id, p_rating, v_comment)
  RETURNING id INTO v_review_id;

  UPDATE public.products p
  SET rating_avg = sub.avg_rating,
      rating_count = sub.cnt
  FROM (
    SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 0) AS avg_rating, COUNT(*)::INTEGER AS cnt
    FROM public.reviews
    WHERE product_id = p_product_id
  ) sub
  WHERE p.id = p_product_id;

  RETURN v_review_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_verified_review(UUID, TEXT, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_verified_review(UUID, TEXT, INTEGER, TEXT) TO authenticated;

-- 7. Admin Dashboard KPIs & Low Stock Alerts
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_metrics()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today_rev NUMERIC(12, 2);
  v_month_rev NUMERIC(12, 2);
  v_total_rev NUMERIC(12, 2);
  v_pending_pay INTEGER;
  v_verifying_slip INTEGER;
  v_to_fulfill INTEGER;
  v_shipped INTEGER;
  v_total_products INTEGER;
  v_low_stock JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น';
  END IF;

  PERFORM public.release_expired_orders();

  SELECT COALESCE(SUM(total_amount), 0) INTO v_today_rev
  FROM public.orders
  WHERE status IN ('paid', 'confirmed', 'packing', 'shipped', 'delivered')
    AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok';

  SELECT COALESCE(SUM(total_amount), 0) INTO v_month_rev
  FROM public.orders
  WHERE status IN ('paid', 'confirmed', 'packing', 'shipped', 'delivered')
    AND created_at >= date_trunc('month', NOW() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok';

  SELECT COALESCE(SUM(total_amount), 0) INTO v_total_rev
  FROM public.orders
  WHERE status IN ('paid', 'confirmed', 'packing', 'shipped', 'delivered');

  SELECT COUNT(*) INTO v_pending_pay FROM public.orders WHERE status = 'pending_payment';
  SELECT COUNT(*) INTO v_verifying_slip FROM public.orders WHERE status = 'verifying_slip';
  SELECT COUNT(*) INTO v_to_fulfill FROM public.orders WHERE status IN ('paid', 'confirmed', 'packing');
  SELECT COUNT(*) INTO v_shipped FROM public.orders WHERE status = 'shipped';
  SELECT COUNT(*) INTO v_total_products FROM public.products WHERE is_active = TRUE;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_low_stock
  FROM (
    SELECT
      p.id AS "productId",
      p.name AS "productName",
      v.id AS "variantId",
      v.sku,
      v.color_name AS "colorName",
      v.size,
      v.stock,
      COALESCE(v.image_url, p.images[1]) AS "imageUrl"
    FROM public.product_variants v
    JOIN public.products p ON p.id = v.product_id
    WHERE v.is_active = TRUE AND p.is_active = TRUE AND v.stock <= 5
    ORDER BY v.stock ASC, p.name ASC
    LIMIT 20
  ) t;

  RETURN jsonb_build_object(
    'todayRevenue', v_today_rev,
    'monthRevenue', v_month_rev,
    'totalRevenue', v_total_rev,
    'pendingPaymentCount', v_pending_pay,
    'verifyingSlipCount', v_verifying_slip,
    'toFulfillCount', v_to_fulfill,
    'shippedCount', v_shipped,
    'totalProducts', v_total_products,
    'lowStockVariants', v_low_stock
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_metrics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_metrics() TO authenticated;
