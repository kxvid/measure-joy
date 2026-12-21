"use client";

import { useRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { trackGuestInteraction } from "@/lib/guest-analytics";
import { faqLabels, type FaqId } from "@/lib/guest-engagement";

export function EventQuestion({ id, children, initiallyOpen = false }: {
  id: FaqId;
  children: ReactNode;
  initiallyOpen?: boolean;
}) {
  // Native <details> also fires toggle on initial render and find-in-page.
  // Count only an actual opening following a pointer or keyboard activation.
  const opening = useRef(false);
  return (
    <details open={initiallyOpen} onToggle={event => {
      if (opening.current && event.currentTarget.open) {
        trackGuestInteraction({ type: "faq", id });
      }
      opening.current = false;
    }}>
      <summary onClick={event => {
        const details = event.currentTarget.closest("details");
        opening.current = event.isTrusted && !event.defaultPrevented &&
          details?.open === false;
      }}>
        {faqLabels[id]} <ChevronDown aria-hidden="true" />
      </summary>
      {children}
    </details>
  );
}
