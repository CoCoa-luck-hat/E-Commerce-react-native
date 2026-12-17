import type { OrderStatus, PaymentMethod, ShippingMethod } from '@/types/commerce';

export function formatTHB(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `฿${safe.toLocaleString('th-TH')}`;
}

export function formatTHBExact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `฿${safe.toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatThaiDate(iso?: string | null, includeTime = true): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';

  const months = [
    'ม.ค.',
    'ก.พ.',
    'มี.ค.',
    'เม.ย.',
    'พ.ค.',
    'มิ.ย.',
    'ก.ค.',
    'ส.ค.',
    'ก.ย.',
    'ต.ค.',
    'พ.ย.',
    'ธ.ค.',
  ];
  const day = date.getDate();
  const month = months[date.getMonth()];
  const buddhistYear = date.getFullYear() + 543;

  if (!includeTime) {
    return `${day} ${month} ${buddhistYear}`;
  }

  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${buddhistYear} • ${hh}:${mm} น.`;
}

export function formatCountdown(targetIso?: string | null, nowMs = Date.now()): {
  hours: string;
  minutes: string;
  seconds: string;
  totalSeconds: number;
  expired: boolean;
} {
  if (!targetIso) {
    return { hours: '00', minutes: '00', seconds: '00', totalSeconds: 0, expired: true };
  }
  const diffMs = new Date(targetIso).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return { hours: '00', minutes: '00', seconds: '00', totalSeconds: 0, expired: true };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
    totalSeconds,
    expired: false,
  };
}

export interface OrderStatusMeta {
  label: string;
  shortLabel: string;
  tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger';
  description: string;
}

export function getOrderStatusMeta(status: OrderStatus): OrderStatusMeta {
  switch (status) {
    case 'pending_payment':
      return {
        label: 'รอชำระเงิน',
        shortLabel: 'รอชำระ',
        tone: 'warning',
        description: 'กรุณาสแกน PromptPay QR และแนบสลิปโอนเงินภายในเวลาที่กำหนด',
      };
    case 'verifying_slip':
      return {
        label: 'รอตรวจสอบสลิป',
        shortLabel: 'ตรวจสลิป',
        tone: 'warning',
        description: 'ได้รับรูปสลิปโอนเงินเรียบร้อยแล้ว กำลังรอเจ้าของร้านตรวจสอบยอดเงิน',
      };
    case 'paid':
      return {
        label: 'ชำระเงินแล้ว',
        shortLabel: 'ชำระแล้ว',
        tone: 'info',
        description: 'ร้านค้าตรวจสอบยอดชำระเรียบร้อยแล้ว กำลังเตรียมจัดสินค้า',
      };
    case 'confirmed':
      return {
        label: 'ยืนยันคำสั่งซื้อ (COD)',
        shortLabel: 'ยืนยันแล้ว',
        tone: 'info',
        description: 'ได้รับคำสั่งซื้อแบบเก็บเงินปลายทางแล้ว รอร้านค้าแพ็กสินค้า',
      };
    case 'packing':
      return {
        label: 'กำลังเตรียมพัสดุ',
        shortLabel: 'กำลังแพ็ก',
        tone: 'info',
        description: 'ทีมงาน VELA STUDIO กำลังตรวจสอบคุณภาพและแพ็กสินค้าของคุณ',
      };
    case 'shipped':
      return {
        label: 'จัดส่งแล้ว',
        shortLabel: 'จัดส่งแล้ว',
        tone: 'info',
        description: 'พัสดุอยู่ระหว่างการจัดส่ง สามารถติดตามได้จากเลขพัสดุด้านล่าง',
      };
    case 'delivered':
      return {
        label: 'ได้รับสินค้าแล้ว',
        shortLabel: 'สำเร็จ',
        tone: 'success',
        description: 'คำสั่งซื้อเสร็จสมบูรณ์ ขอบคุณที่ช้อปกับ VELA STUDIO',
      };
    case 'cancelled':
      return {
        label: 'ยกเลิกแล้ว',
        shortLabel: 'ยกเลิก',
        tone: 'danger',
        description: 'คำสั่งซื้อถูกยกเลิกและคืนสต็อกสินค้าเรียบร้อยแล้ว',
      };
  }
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  return method === 'promptpay'
    ? 'พร้อมเพย์ QR / โอนเงินแนบสลิป'
    : 'เก็บเงินปลายทาง (COD)';
}

export function formatPromptPayDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 13) {
    return `${digits[0]}-${digits.slice(1, 5)}-${digits.slice(5, 10)}-${digits.slice(10, 12)}-${digits[12]}`;
  }
  return raw;
}

export function getShippingMethodLabel(method: ShippingMethod): string {
  return method === 'express'
    ? 'จัดส่งด่วน Express (1–2 วันทำการ)'
    : 'จัดส่งมาตรฐาน Standard (2–4 วันทำการ)';
}

export function canCustomerCancelOrder(status: OrderStatus, paymentMethod: PaymentMethod): boolean {
  if (status === 'pending_payment') return true;
  if (status === 'confirmed' && paymentMethod === 'cod') return true;
  return false;
}

export function isValidThaiPhone(phone: string): boolean {
  const digits = phone.replace(/[\s-]/g, '');
  return /^0[689]\d{8}$/.test(digits) || /^02\d{7}$/.test(digits);
}

export function isValidThaiPostalCode(code: string): boolean {
  return /^\d{5}$/.test(code.trim());
}

export function calculateDiscountPercent(
  price: number,
  compareAt?: number | null
): number | null {
  if (!compareAt || compareAt <= price || price <= 0) return null;
  const pct = Math.round(((compareAt - price) / compareAt) * 100);
  return pct > 0 ? pct : null;
}

export function slugify(input: string): string {
  const base = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0E00-\u0E7F\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return base || `item-${Date.now()}`;
}
