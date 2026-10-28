import { Info } from "lucide-react";
import { Alert } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { isMailConfigured } from "@/lib/email/mailer";

export function AuthHeading({ title, description }: { title: string; description: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted">{description}</p>
    </div>
  );
}

/** In development without SMTP, explain where verification and reset links go. */
export async function AuthConfigNotice() {
  if (isMailConfigured() || process.env.NODE_ENV === "production") return null;
  const { t } = await getT();
  return (
    <Alert tone="info" className="mb-6">
      <Info />
      <p className="text-muted">{t.auth.devMailNotice}</p>
    </Alert>
  );
}
