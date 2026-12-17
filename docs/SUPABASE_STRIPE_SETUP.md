# คู่มือเชื่อมต่อ Supabase + Stripe Thailand (PromptPay อัตโนมัติ)

แอป **VELA STUDIO** ออกแบบให้เปิดใช้งาน **Demo Mode ได้ทันที** เมื่อยังไม่ได้ใส่คีย์ใน `.env` และเมื่อคุณพร้อมเชื่อมต่อระบบจริงบน Cloud ให้ทำตามขั้นตอนนี้ครับ:

---

## ขั้นที่ 1: สร้างโปรเจกต์ Supabase และรัน SQL

1. สมัครและสร้างโปรเจกต์ใหม่ที่ [supabase.com](https://supabase.com) (เลือก Region: **Singapore `ap-southeast-1`** เพื่อความเร็วสูงสุดในไทย)
2. ไปที่ **SQL Editor** แล้วรันไฟล์ตามลำดับนี้:
   1. `supabase/migrations/20261217000001_initial_schema.sql`
   2. `supabase/migrations/20261217000002_rls_and_storage.sql`
   3. `supabase/migrations/20261217000003_rpc_functions.sql`
   4. `supabase/seed.sql` (ข้อมูลสินค้าตัวอย่าง 14 รายการ, หมวดหมู่, คูปอง และแบนเนอร์)

## ขั้นที่ 2: ตั้งค่าบัญชีเจ้าของร้าน (Admin)

1. เปิดแอปแล้วสมัครสมาชิกด้วยอีเมลของคุณตามปกติ (หรือสร้างผู้ใช้ใน **Authentication → Users**)
2. รันคำสั่ง SQL ใน **SQL Editor** เพื่อกำหนดสิทธิ์ Admin ให้บัญชีของคุณ:
   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE email = 'your-admin-email@example.com';
   ```
3. รีเฟรชหน้าโปรไฟล์ในแอป จะเห็นการ์ด **โหมดเจ้าของร้าน (Admin Mode)** ปรากฏขึ้นทันที

## ขั้นที่ 3: ตั้งค่า Stripe Thailand (Test Mode ฟรีทันที)

1. สมัครบัญชีที่ [dashboard.stripe.com](https://dashboard.stripe.com) และเปิดโหมด **Test Mode**
2. ไปที่ **Settings → Payment methods** และเปิดใช้งาน **PromptPay**
3. คัดลอก **Secret Key** (`sk_test_...`) จากเมนู **Developers → API keys**

## ขั้นที่ 4: Deploy Supabase Edge Functions

ติดตั้ง [Supabase CLI](https://supabase.com/docs/guides/cli) แล้วรันคำสั่งในโฟลเดอร์โปรเจกต์:

```bash
supabase login
supabase link --project-ref <YOUR_PROJECT_REF>

# ตั้งค่า Secrets (ไม่เก็บไว้ในฝั่งแอปมือถือ)
supabase secrets set STRIPE_SECRET_KEY=sk_test_...
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
supabase secrets set CRON_SECRET=velastudio-cron-secret

# Deploy Edge Functions ทั้ง 4 ตัว
supabase functions deploy create-promptpay-payment
supabase functions deploy check-payment-status
supabase functions deploy stripe-webhook --no-verify-jwt
supabase functions deploy expire-pending-orders --no-verify-jwt
```

## ขั้นที่ 5: ตั้งค่า Stripe Webhook & Cron กันสต็อกค้าง

1. **Stripe Webhook**:
   - ไปที่ Stripe Dashboard → **Developers → Webhooks → Add endpoint**
   - Endpoint URL: `https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/stripe-webhook`
   - เลือก Events:
     - `payment_intent.succeeded`
     - `payment_intent.payment_failed`
     - `payment_intent.canceled`
   - นำ Signing Secret (`whsec_...`) มาอัปเดตด้วย `supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...`
2. **Cron เคลียร์สต็อกค้างทุก 5 นาที (Layer-2)**:
   - ใน Supabase Dashboard → **Integrations → Cron** สร้าง Scheduled HTTP Job เรียก `POST https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/expire-pending-orders` ทุก `*/5 * * * *` พร้อม Header `Authorization: Bearer velastudio-cron-secret`

## ขั้นที่ 6: เชื่อมแอปกับ Supabase ผ่าน `.env`

1. คัดลอก `.env.example` เป็น `.env`
2. กรอกค่าจาก Supabase Dashboard → **Settings → API**:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   EXPO_PUBLIC_STRIPE_MODE=test
   ```
3. รีสตาร์ต Metro (`npx expo start -c`) แอปจะเปลี่ยนจาก **Demo Mode** เป็น **Supabase Live** อัตโนมัติ!
4. ตอนทดสอบสั่งซื้อด้วย **PromptPay QR** ในโหมด Test Mode ให้กดปุ่ม **"เปิดหน้าจำลองชำระเงิน Stripe Test"** แล้วกด **Authorize Test Payment** — หน้าจอแอปจะอัปเดตเป็น **"ชำระเงินสำเร็จ!"** อัตโนมัติทันที
