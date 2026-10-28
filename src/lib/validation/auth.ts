import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "v.emailRequired")
  .max(254, "v.emailTooLong")
  .pipe(z.email("v.emailInvalid"));

// bcrypt (used by Supabase Auth) only considers the first 72 bytes.
export const passwordSchema = z
  .string()
  .min(8, "v.passwordMin")
  .max(72, "v.passwordMax")
  .regex(/[a-zA-Z]/, "v.passwordLetter")
  .regex(/[0-9]/, "v.passwordNumber");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "v.passwordRequired").max(72),
});

export const registerSchema = z.object({
  displayName: z.string().trim().min(1, "v.displayName").max(80, "v.max:80"),
  email: emailSchema,
  password: passwordSchema,
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "v.passwordsMatch",
  });
