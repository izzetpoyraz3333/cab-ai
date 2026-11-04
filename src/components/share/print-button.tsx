"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

/** Opens the browser's print dialog, where "Save as PDF" turns the deck into a file. */
export function PrintButton() {
  const { t } = useI18n();
  return (
    <Button size="sm" variant="secondary" onClick={() => window.print()} className="print:hidden">
      <Printer /> {t.shareDeck.savePdf}
    </Button>
  );
}
