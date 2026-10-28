import { AlertTriangle } from "lucide-react";
import { Alert } from "@/components/ui/surfaces";
import { getT } from "@/i18n/server";
import { isSupabaseConfigured } from "@/lib/env/public";

export function AuthHeading({ title, description }: { title: string; description: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted">{description}</p>
    </div>
  );
}

/** Shown on auth pages when Supabase env vars are missing, so the form's failure is explained up front. */
export async function AuthConfigNotice() {
  if (isSupabaseConfigured()) return null;
  const { t } = await getT();
  const code = (text: string) => <code className="font-mono text-xs">{text}</code>;
  // Split the sentence around its placeholders so they can be rendered as <code>.
  const parts = t.auth.notConfiguredBody.split(/(\{url\}|\{key\}|\{file\})/);
  const values: Record<string, string> = { "{url}": "NEXT_PUBLIC_SUPABASE_URL", "{key}": "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "{file}": ".env.local" };
  return (
    <Alert tone="warning" className="mb-6">
      <AlertTriangle />
      <div>
        <p className="font-medium">{t.auth.notConfiguredTitle}</p>
        <p className="mt-1 text-muted">{parts.map((part, i) => (values[part] ? <span key={i}>{code(values[part])}</span> : part))}</p>
      </div>
    </Alert>
  );
}
