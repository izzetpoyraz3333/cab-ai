"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { AlertCircle, Copy, KeyRound, LifeBuoy, Mail, MailCheck, RotateCw, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surfaces";
import { useI18n } from "@/i18n/client";
import { clearPrivateOfflineCopies } from "@/components/layout/service-worker";
import { signOut } from "@/lib/actions/auth";
import {
  completeEnrollment,
  sendEmailMfaCode,
  startTotpEnrollment,
  verifyEmailMfa,
  verifyRecoveryCode,
  verifyTotp,
  type EnrollmentData,
} from "@/lib/actions/mfa";

function SentNote({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-bg-subtle p-3 text-sm text-muted" role="status">
      <MailCheck className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden />
      <span>{text}</span>
    </p>
  );
}

function ResendButton({ cooldown, pending, onClick, label }: { cooldown: number; pending: boolean; onClick: () => void; label: string }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="self-center" disabled={cooldown > 0 || pending} onClick={onClick}>
      <RotateCw /> {cooldown > 0 ? `${label} (${cooldown})` : label}
    </Button>
  );
}

type MfaPanelProps = {
  /** Existing verified factor to challenge; null means the user must enroll first. */
  factorId: string | null;
  factorType: "totp" | "email" | null;
  email: string;
  next: string;
  stepUp: boolean;
  adminRequired: boolean;
};

export function MfaPanel({ factorId, factorType, email, next, stepUp, adminRequired }: MfaPanelProps) {
  const { t, fmt } = useI18n();
  const m = t.mfa;
  const c = t.codes;
  /** Enrolment choice: authenticator app or email codes. */
  const [emailEnroll, setEmailEnroll] = useState(false);
  const usesEmail = factorType === "email" || (!factorId && emailEnroll);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const autoSent = useRef(false);
  const [enrollment, setEnrollment] = useState<EnrollmentData | null>(null);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const activeFactor = factorId ?? enrollment?.factorId ?? null;

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const sendCode = useCallback(() => {
    setError(null);
    startTransition(async () => {
      const result = await sendEmailMfaCode();
      if (!result.ok) return void setError(result.error);
      setSent(true);
      setCooldown(45);
    });
  }, []);

  // Signing in with email codes: send the first code as soon as the page opens (client-side, so
  // a prefetch of /mfa never sends mail).
  useEffect(() => {
    if (factorType !== "email" || autoSent.current) return;
    autoSent.current = true;
    sendCode();
  }, [factorType, sendCode]);

  function begin() {
    setError(null);
    startTransition(async () => {
      const result = await startTotpEnrollment();
      if (result.ok) setEnrollment(result.data);
      else setError(result.error);
    });
  }

  function finish() {
    if (!ticket) return;
    setError(null);
    startTransition(async () => {
      // On success the action redirects; a returned value means failure.
      const result = await completeEnrollment({ ticket, next });
      if (result && !result.ok) setError(result.error);
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeFactor && !usesEmail) return;
    setError(null);
    startTransition(async () => {
      // On success the action redirects; a returned value means failure.
      const result = useRecovery
        ? await verifyRecoveryCode({ code: code.trim(), next })
        : usesEmail
          ? await verifyEmailMfa({ code, next })
          : await verifyTotp({ factorId: activeFactor!, code, next });
      if (!result) return;
      if (!result.ok) {
        setError(result.error);
        setCode("");
      } else if (result.data && "recoveryCodes" in result.data && result.data.recoveryCodes) {
        // New enrollment: show the one-time recovery codes before continuing.
        setRecoveryCodes(result.data.recoveryCodes);
        setTicket(result.data.ticket ?? null);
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
      <Field label={usesEmail ? c.label : m.code} htmlFor="totp">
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
          <Button loading={pending} onClick={finish}>
            {m.recoveryContinue}
          </Button>
        </>
      ) : factorId ? (
        <>
          <p className="text-sm text-muted">{stepUp ? m.stepUpBody : usesEmail ? c.mfaBody : m.verifyBody}</p>
          {usesEmail && !useRecovery && sent && <SentNote text={fmt(c.sentTo, { email })} />}
          {codeForm}
          {usesEmail && !useRecovery && <ResendButton cooldown={cooldown} pending={pending} onClick={sendCode} label={c.resend} />}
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
            <LifeBuoy /> {useRecovery ? (usesEmail ? c.useEmailCode : t.auth.useAuthenticator) : t.auth.recoveryCode}
          </Button>
        </>
      ) : emailEnroll ? (
        <>
          <p className="text-sm text-muted">{c.enrollBody}</p>
          {sent ? (
            <>
              <SentNote text={fmt(c.sentTo, { email })} />
              {codeForm}
              <ResendButton cooldown={cooldown} pending={pending} onClick={sendCode} label={c.resend} />
            </>
          ) : (
            <Button onClick={sendCode} loading={pending}>
              <Mail /> {c.sendCode}
            </Button>
          )}
          <Button variant="ghost" size="sm" className="self-center" onClick={() => (setEmailEnroll(false), setSent(false), setError(null))}>
            {c.otherMethod}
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
          <p className="text-sm text-muted">{c.chooseMethod}</p>
          <div className="grid gap-3" role="group" aria-label={c.chooseMethod}>
            <button
              type="button"
              onClick={begin}
              disabled={pending}
              className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-accent/50 disabled:opacity-60"
            >
              <Smartphone className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden />
              <span>
                <span className="block text-sm font-semibold">
                  {c.methodApp} <span className="ml-1 rounded bg-accent-soft px-1.5 py-0.5 text-[11px] text-accent-text">{c.recommended}</span>
                </span>
                <span className="mt-0.5 block text-xs text-muted">{c.methodAppBody}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEmailEnroll(true);
                sendCode();
              }}
              disabled={pending}
              className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-accent/50 disabled:opacity-60"
            >
              <Mail className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden />
              <span>
                <span className="block text-sm font-semibold">{c.methodEmail}</span>
                <span className="mt-0.5 block text-xs text-muted">{fmt(c.methodEmailBody, { email })}</span>
              </span>
            </button>
          </div>
        </>
      )}

      <Button variant="ghost" size="sm" className="self-center text-subtle" onClick={() => void clearPrivateOfflineCopies().then(() => signOut())}>
        {m.signOutInstead}
      </Button>
    </div>
  );
}
