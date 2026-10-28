import { AlertTriangle } from "lucide-react";
import { Alert } from "@/components/ui/surfaces";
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
export function AuthConfigNotice() {
  if (isSupabaseConfigured()) return null;
  return (
    <Alert tone="warning" className="mb-6">
      <AlertTriangle />
      <div>
        <p className="font-medium">Authentication isn&apos;t configured</p>
        <p className="mt-1 text-muted">
          Set <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in <code className="font-mono text-xs">.env.local</code>, then restart the dev server.
        </p>
      </div>
    </Alert>
  );
}
