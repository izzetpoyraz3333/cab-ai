"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Copy, KeyRound, LifeBuoy, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surfaces";
import { useI18n } from "@/i18n/client";
import { signOut } from "@/lib/actions/auth";
import { startTotpEnrollment, verifyRecoveryCode, verifyTotp, type EnrollmentData } from "@/lib/actions/mfa";

type MfaPanelProps = {
  /** Existing verified factor to challenge; null means the user must enroll first. */
  factorId: string | null;
  next: string;
  stepUp: boolean;
  adminRequired: boolean;
};

export function MfaPanel({ factorId, next, stepUp, adminRequired }: MfaPanelProps) {
  const { t } = useI18n();
  const m = t.mfa;
  const [enrollment, setEnrollment] = useState<EnrollmentData | null>(null);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const activeFactor = factorId ?? enrollment?.factorId ?? null;

  function begin() {
    setError(null);
    startTransition(async () => {
      const result = await startTotpEnrollment();
      if (result.ok) setEnrollment(result.data);
      else setError(result.error);
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeFactor) return;
    setError(null);
    startTransition(async () => {
      // On success the action redirects; a returned value means failure.
      const result = useRecovery ? await verifyRecoveryCode({ code: code.trim(), next }) : await verifyTotp({ factorId: activeFactor, code, next });
      if (!result) return;
      if (!result.ok) {
        setError(result.error);
        setCode("");
      } else if (result.data && "recoveryCodes" in result.data && result.data.recoveryCodes) {
        // New enrollment: show the one-time recovery codes before continuing.
        setRecoveryCodes(result.data.recoveryCodes);
      }
    });
  }

  const codeForm = (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {useRecovery ? (
        <Field label={t.auth.recoveryCodeLabel} htmlFor="recovery">
          <Input
            id="recovery"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={12}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 12))}
            className="text-center font-mono text-lg tracking-widest"
            aria-invalid={error ? true : undefined}
          />
        </Field>
      ) : (
      <Field label={m.code} htmlFor="totp">
        <Input
          id="totp"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="text-center font-mono text-lg tracking-[0.4em]"
          aria-invalid={error ? true : undefined}
        />
      </Field>
      )}
      <Button type="submit" loading={pending} disabled={useRecovery ? code.trim().length < 8 : code.length !== 6}>
        <ShieldCheck /> {m.verify}
      </Button>
    </form>
  );

  return (
    <div className="flex flex-col gap-5">
      {adminRequired && !factorId && (
        <Alert tone="warning">
          <KeyRound />
          <p>{m.adminRequired}</p>
        </Alert>
      )}
      {error && (
        <Alert tone="danger">
          <AlertCircle />
          <p>{error}</p>
        </Alert>
      )}

      {recoveryCodes ? (
        <>
          <div>
            <h2 className="text-sm font-semibold">{m.recoveryTitle}</h2>
            <p className="mt-1 text-sm text-muted">{m.recoveryBody}</p>
          </div>
          <ul className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface-raised p-4 font-mono text-[13px]" aria-label={m.recoveryTitle}>
            {recoveryCodes.map((c) => (
              <li key={c} className="text-center select-all">
                {c}
              </li>
            ))}
          </ul>
          <Button variant="secondary" size="sm" onClick={() => void navigator.clipboard?.writeText(recoveryCodes.join(String.fromCharCode(10)))}>
            <Copy /> {m.copyCodes}
          </Button>
          <Button onClick={() => window.location.assign(next)}>{m.recoveryContinue}</Button>
        </>
      ) : factorId ? (
        <>
          <p className="text-sm text-muted">{stepUp ? m.stepUpBody : m.verifyBody}</p>
          {codeForm}
          <Button
            variant="ghost"
            size="sm"
            className="self-center"
            onClick={() => {
              setUseRecovery((v) => !v);
              setCode("");
              setError(null);
            }}
          >
            <LifeBuoy /> {useRecovery ? t.auth.useAuthenticator : t.auth.recoveryCode}
          </Button>
        </>
      ) : enrollment ? (
        <>
          <p className="text-sm text-muted">{m.enrollBody}</p>
          <div className="self-center rounded-xl bg-white p-3">
            {/* The QR code is a data URI generated on the server; rendered as an image, never as markup. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- data: URI, not an optimisable remote image */}
            <img src={enrollment.qrCode} alt={m.qrAlt} width={180} height={180} />
          </div>
          <div className="text-xs text-subtle">
            <p>{m.manualKey}</p>
            <code className="mt-1 block rounded-md bg-surface-raised px-3 py-2 font-mono text-[13px] break-all text-text select-all">
              {enrollment.secret}
            </code>
          </div>
          {codeForm}
        </>
      ) : (
        <>
          <p className="text-sm text-muted">{m.enrollBody}</p>
          <Button onClick={begin} loading={pending}>
            <KeyRound /> {m.start}
          </Button>
        </>
      )}

      <Button variant="ghost" size="sm" className="self-center text-subtle" onClick={() => void signOut()}>
        {m.signOutInstead}
      </Button>
    </div>
  );
}
