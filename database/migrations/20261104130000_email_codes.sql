-- Six-digit email codes: confirm an email address, reset a password, and a second sign-in
-- factor sent by email (an alternative to an authenticator app).
--
-- Codes are stored as HMAC-SHA256 (keyed with APP_SECRET, bound to user and purpose), expire
-- after minutes, allow five wrong guesses, and are single-use. One live code per user and
-- purpose: sending a new one replaces the old. Like the rest of `auth`, nothing is granted to
-- request roles.

create table auth.email_codes (
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose text not null check (purpose in ('email_verification', 'password_reset', 'mfa')),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts between 0 and 10),
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, purpose)
);

-- Email becomes a second-factor type next to TOTP. Still one verified factor per user
-- (unique index mfa_one_verified_totp), so mfa_satisfied() and every restrictive policy
-- apply unchanged.
alter table auth.mfa_factors drop constraint mfa_factors_factor_type_check;
alter table auth.mfa_factors add constraint mfa_factors_factor_type_check check (factor_type in ('totp', 'email'));
