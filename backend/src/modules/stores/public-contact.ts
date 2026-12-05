import { Prisma } from '@prisma/client';

/**
 * Public contact projection — the ONLY contact fields public store and
 * listing surfaces may emit. A method appears only when ALL of these hold:
 *   1. the contact value exists on the store,
 *   2. the method is verified (email/phone verification flags),
 *   3. the vendor enabled that channel's public visibility.
 * FYND messaging exposes no contact details — it is gated solely by the
 * store's messagingEnabled flag.
 *
 * Raw contactEmail/contactPhone are selected here so the mapper can gate
 * them, but they are NEVER copied into the output object — the mapper
 * builds `contact` field-by-field, so hidden values cannot leak even if
 * the select grows.
 */
export const PUBLIC_CONTACT_STORE_SELECT = {
  contactEmail: true,
  contactPhone: true,
  contactEmailVerified: true,
  contactPhoneVerified: true,
  contactPhoneVisible: true,
  contactWhatsappVisible: true,
  contactEmailVisible: true,
  messagingEnabled: true,
} satisfies Prisma.StoreSelect;

export type PublicContactStoreRow = Prisma.StoreGetPayload<{
  select: typeof PUBLIC_CONTACT_STORE_SELECT;
}>;

/** Shape emitted on public store cards and listing detail store blocks. */
export interface PublicContact {
  /** tel: target — present only when phone is verified AND visible. */
  phone: string | null;
  /** Same verified number for wa.me links — verified AND whatsapp-visible. */
  whatsapp: string | null;
  /** mailto: target — verified AND email-visible. */
  email: string | null;
  /** Whether the FYND message action should be offered. */
  messaging: boolean;
}

export function toPublicContact(store: PublicContactStoreRow): PublicContact {
  const phoneVerified = store.contactPhoneVerified && store.contactPhone !== null;
  return {
    phone:
      phoneVerified && store.contactPhoneVisible ? store.contactPhone : null,
    whatsapp:
      phoneVerified && store.contactWhatsappVisible ? store.contactPhone : null,
    email:
      store.contactEmailVerified &&
      store.contactEmailVisible &&
      store.contactEmail !== null
        ? store.contactEmail
        : null,
    messaging: store.messagingEnabled,
  };
}
