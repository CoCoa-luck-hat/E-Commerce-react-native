/**
 * EMVCo Standard Thai PromptPay QR Payload Generator (CRC-16/CCITT-FALSE).
 * Generates a standard scannable Thai QR Payment payload for the store's PromptPay ID and THB amount.
 */

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

const MAX_PROMPTPAY_AMOUNT = 999_999_999.99;

export function formatPromptPayTarget(rawTarget: string): {
  subTag: '01' | '02' | '03';
  formatted: string;
} {
  if (typeof rawTarget !== 'string') {
    throw new Error('เลขพร้อมเพย์ไม่ถูกต้อง');
  }

  const stripped = rawTarget.trim().replace(/[\s-]/g, '').replace(/^\+/, '');
  if (!stripped || /\D/.test(stripped)) {
    throw new Error(
      'รูปแบบเลขพร้อมเพย์ไม่ถูกต้อง กรุณากรอกเฉพาะตัวเลข (เบอร์โทร 10 หลัก, เลขบัตร/นิติบุคคล 13 หลัก หรือ e-Wallet 15 หลัก)'
    );
  }

  if (stripped.length === 15) {
    // e-Wallet ID
    return { subTag: '03', formatted: stripped };
  }
  if (stripped.length === 13 && stripped.startsWith('0066')) {
    // Already EMVCo-normalized Thai mobile number (0066 + 9 digits)
    return { subTag: '01', formatted: stripped };
  }
  if (stripped.length === 13) {
    // National ID / Tax ID
    return { subTag: '02', formatted: stripped };
  }
  if (stripped.length === 10 && stripped.startsWith('0')) {
    // Thai mobile number (e.g. 0986020470 -> 0066986020470)
    return { subTag: '01', formatted: `0066${stripped.slice(1)}` };
  }
  if (stripped.length === 11 && stripped.startsWith('66')) {
    // International Thai mobile number (e.g. 66986020470 -> 0066986020470)
    return { subTag: '01', formatted: `00${stripped}` };
  }

  throw new Error(
    'รูปแบบเลขพร้อมเพย์ไม่ถูกต้อง (รองรับเบอร์โทร 10 หลัก, เลขบัตร/นิติบุคคล 13 หลัก หรือ e-Wallet 15 หลัก)'
  );
}

export function isValidPromptPayTarget(rawTarget: string): boolean {
  try {
    formatPromptPayTarget(rawTarget);
    return true;
  } catch {
    return false;
  }
}

export function crc16CcittFalse(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= (payload.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function generatePromptPayPayload(target: string, amount?: number): string {
  const { subTag, formatted } = formatPromptPayTarget(target);
  const merchantAccountInfo = tlv('00', 'A000000677010111') + tlv(subTag, formatted);

  let roundedAmount = 0;
  if (amount !== undefined) {
    if (
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount < 0 ||
      amount > MAX_PROMPTPAY_AMOUNT
    ) {
      throw new Error('จำนวนเงินสำหรับสร้าง PromptPay QR ไม่ถูกต้อง');
    }
    roundedAmount = Math.round(amount * 100) / 100;
  }

  const hasAmount = roundedAmount > 0;
  const parts = [
    tlv('00', '01'), // Payload Format Indicator
    tlv('01', hasAmount ? '12' : '11'), // 12 = Dynamic (one-time with amount), 11 = Static
    tlv('29', merchantAccountInfo), // Merchant Account Information (PromptPay)
    tlv('58', 'TH'), // Country Code
    tlv('53', '764'), // Transaction Currency (THB = 764)
  ];

  if (hasAmount) {
    parts.push(tlv('54', roundedAmount.toFixed(2)));
  }

  const unsigned = `${parts.join('')}6304`;
  const checksum = crc16CcittFalse(unsigned);
  return `${unsigned}${checksum}`;
}

export function verifyPromptPayPayloadCrc(payload: string): boolean {
  if (typeof payload !== 'string' || payload.length < 12) return false;
  if (payload.slice(-8, -4) !== '6304') return false;
  const expected = payload.slice(-4).toUpperCase();
  if (!/^[0-9A-F]{4}$/.test(expected)) return false;
  const body = payload.slice(0, -4);
  return crc16CcittFalse(body) === expected;
}
