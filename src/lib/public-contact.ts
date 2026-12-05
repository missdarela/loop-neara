/**
 * Public contact channels emitted by the backend — a method is present
 * only when the value exists, is verified, AND the vendor enabled that
 * channel's public visibility. Mirrors backend toPublicContact().
 */
export interface PublicContact {
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  messaging: boolean;
}

/** Digits-only phone for wa.me / tel: links. */
export function phoneDigits(phone: string): string {
  return phone.replace(/[^\d+]/g, "");
}

/** wa.me expects international format without the leading +. */
export function whatsappUrl(phone: string): string {
  const digits = phoneDigits(phone).replace(/^\+/, "");
  return `https://wa.me/${digits}`;
}
