"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ChatCircle,
  EnvelopeSimple,
  Phone,
  WhatsappLogo,
} from "@phosphor-icons/react";
import type { PublicContact } from "@/lib/public-contact";
import { whatsappUrl } from "@/lib/public-contact";
import { getStoredToken } from "@/lib/token-storage";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";

interface ContactActionsProps {
  /** Store the conversation/listing context belongs to. */
  storeId: string;
  /** Optional listing context — preserved on the conversation. */
  listingId?: string;
  contact: PublicContact | null | undefined;
  /** Compact mode for tight spaces (e.g. listing cards). */
  compact?: boolean;
}

/**
 * Public contact action bar — Message on FYND, WhatsApp, Call, Email.
 * Each channel renders only when the backend marked it publicly
 * available (verified + vendor-enabled). The FYND message action routes
 * through /messages/new which creates-or-reuses the conversation.
 */
export function ContactActions({
  storeId,
  listingId,
  contact,
  compact = false,
}: ContactActionsProps) {
  const router = useRouter();
  const [authPrompt, setAuthPrompt] = useState(false);

  if (!contact) return null;

  const hasAny =
    contact.messaging || contact.whatsapp || contact.phone || contact.email;
  if (!hasAny) return null;

  const messageHref = `/messages/new?storeId=${encodeURIComponent(storeId)}${
    listingId ? `&listingId=${encodeURIComponent(listingId)}` : ""
  }`;

  const handleMessage = () => {
    if (!getStoredToken()) {
      setAuthPrompt(true);
      return;
    }
    router.push(messageHref);
  };

  const btn = compact
    ? "inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
    : "flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong";

  return (
    <div className={compact ? "flex flex-wrap gap-2" : "flex flex-wrap gap-2 sm:flex-nowrap"}>
      {contact.messaging && (
        <button type="button" onClick={handleMessage} className={btn}>
          <ChatCircle size={compact ? 14 : 17} weight="fill" />
          Message
        </button>
      )}
      {contact.whatsapp && (
        <a
          href={whatsappUrl(contact.whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          className={btn}
        >
          <WhatsappLogo size={compact ? 14 : 17} weight="fill" className="text-green-600" />
          WhatsApp
        </a>
      )}
      {contact.phone && (
        <a href={`tel:${contact.phone}`} className={btn}>
          <Phone size={compact ? 14 : 17} />
          Call
        </a>
      )}
      {contact.email && (
        <a href={`mailto:${contact.email}`} className={btn}>
          <EnvelopeSimple size={compact ? 14 : 17} />
          Email
        </a>
      )}
      <AuthPromptSheet
        open={authPrompt}
        onClose={() => setAuthPrompt(false)}
        action="message this shop"
        next={messageHref}
      />
    </div>
  );
}
