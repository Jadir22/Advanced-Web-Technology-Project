"use client";

import Image from "next/image";
import Link from "next/link";
import { EyeOff } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { ActionButton, TextField } from "@/components/ui/lostlink";
import { signInSchema } from "@/lib/auth-schema";

const messages: Record<number, string> = {
  400: "Check your email and password.",
  401: "Incorrect email or password. Please try again.",
  403: "Login was blocked. Refresh the page and try again.",
  429: "Too many attempts. Please wait before trying again.",
  504: "Login timed out. Please try again.",
};

export default function LoginForm() {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [visible, setVisible] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const result = signInSchema.safeParse({
      email: fields.get("email"), password: fields.get("password"),
    });
    setMessage("");
    setRecovery(false);
    if (!result.success) {
      const invalid = result.error.issues.map((issue) => issue.path[0]);
      setErrors({
        email: invalid.includes("email") ? "Enter a valid email address." : undefined,
        password: invalid.includes("password") ? "Enter your password (up to 128 characters)." : undefined,
      });
      form.querySelector<HTMLInputElement>(invalid.includes("email") ? "#email" : "#password")?.focus();
      return;
    }

    setErrors({});
    busy.current = true;
    setPending(true);
    let navigating = false;
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.data),
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) {
        setMessage(messages[response.status] ?? "Login is unavailable. Please try again later.");
        return;
      }
      const data = await response.json();
      const role = data?.user?.role;
      if ((role !== "USER" && role !== "ADMIN") ||
          data.redirectTo !== (role === "ADMIN" ? "/admin/users" : "/dashboard")) {
        setMessage("Unexpected login response. Please try again.");
        return;
      }
      // Read the new HttpOnly cookie on a fresh request, without a prefetched page.
      window.location.replace(data.redirectTo);
      navigating = true;
    } catch {
      setMessage("Could not complete login. Check your connection and try again.");
    } finally {
      if (!navigating) {
        busy.current = false;
        setPending(false);
      }
    }
  }

  return (
    <>
      <form className="mt-8 grid gap-6 [&_label]:leading-[19px]" method="post"
        action="/api/auth/login" noValidate onSubmit={submit} aria-busy={pending}>
        <TextField id="email" name="email" label="Email Address" type="email"
          autoComplete="email" autoCapitalize="none" spellCheck={false}
          aria-required="true" placeholder="Enter your email address" error={errors.email}
          className="text-base sm:text-sm" />
        <div>
          <div className="relative">
            <TextField id="password" name="password" label="Password"
              type={visible ? "text" : "password"} autoComplete="current-password"
              aria-required="true" placeholder="Enter your password" error={errors.password}
              className="pr-14 text-base sm:text-sm" />
            <button type="button" aria-controls="password"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)}
              className="absolute top-[31px] right-1 grid size-11 cursor-pointer place-items-center rounded-lg text-muted-foreground focus-visible:outline-2">
              {visible ? <EyeOff size={20} aria-hidden /> :
                <Image src="/lostlink/login/Eye.svg" width={20} height={20} alt="" />}
            </button>
          </div>
          <button type="button" aria-expanded={recovery} aria-controls="recovery"
            onClick={() => setRecovery(!recovery)}
            className="mt-3 ml-auto block cursor-pointer text-[13px] leading-4 font-semibold text-[#008F97] hover:underline">
            Forgot Password?
          </button>
          <p id="recovery" hidden={!recovery} className="mt-2 text-right text-sm text-muted-foreground">
            Password reset is not available yet.
          </p>
        </div>
        {message && <p role="alert" className="text-sm text-[#A33C3C]">{message}</p>}
        <ActionButton type="submit" disabled={pending} className="h-[52px]! w-full cursor-pointer text-base!">
          {pending ? "Logging in…" : "Login"}
        </ActionButton>
      </form>
      <p className="mt-8 text-center text-sm leading-[1.5] text-muted-foreground">
        Don’t have an account?{" "}
        <Link href="/register" prefetch={false} className="font-semibold text-[#008F97] hover:underline">
          Create Account
        </Link>
      </p>
    </>
  );
}
