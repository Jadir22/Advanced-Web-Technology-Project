"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EyeOff } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { ActionButton, TextField } from "@/components/ui/lostlink";
import { registerSchema, userSchema } from "@/lib/auth-schema";

type Field = "name" | "email" | "password" | "confirm";
type Errors = Partial<Record<Field, string>>;
const messages: Record<number, string> = {
  400: "Check your name, email and password.",
  403: "Registration was blocked. Refresh the page and try again.",
  429: "Too many attempts. Please wait before trying again.",
  504: "Registration timed out. Check whether you can log in before retrying.",
};

function PasswordField({ confirm = false, error }: { confirm?: boolean; error?: string }) {
  const [visible, setVisible] = useState(false);
  const id = confirm ? "confirm" : "password";
  return (
    <div className="relative">
      <TextField id={id} name={id} label={confirm ? "Confirm Password" : "Password"}
        type={visible ? "text" : "password"} autoComplete="new-password"
        aria-required="true" placeholder={confirm ? "Confirm your password" : "Create a password"}
        className="pr-14 text-base sm:text-sm" error={error} />
      <button type="button" aria-controls={id}
        aria-label={(visible ? "Hide " : "Show ") + (confirm ? "confirmed password" : "password")}
        className="absolute top-[31px] right-1 grid size-11 cursor-pointer place-items-center rounded-lg text-muted-foreground focus-visible:outline-2"
        onClick={() => setVisible(value => !value)}>
        {visible ? <EyeOff size={20} aria-hidden /> :
          <Image src="/lostlink/login/Eye.svg" width={20} height={20} alt="" />}
      </button>
    </div>
  );
}

export default function RegisterForm() {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    const confirm = data.get("confirm");
    const result = registerSchema.safeParse({
      name: data.get("name"), email: data.get("email"), password,
    });
    const issues: Errors = {};
    if (!result.success) {
      const invalid = result.error.issues.map(issue => issue.path[0]);
      if (invalid.includes("name")) issues.name = "Enter a full name with 2 to 120 characters.";
      if (invalid.includes("email")) issues.email = "Enter a valid email address.";
      if (invalid.includes("password")) issues.password = Array.from(password).length < 8
        ? "Use at least 8 characters." : "Password must not exceed 72 UTF-8 bytes.";
    }
    if (!confirm) issues.confirm = "Confirm your password.";
    else if (password !== confirm) issues.confirm = "Passwords do not match.";
    setErrors(issues);
    setMessage("");
    if (!result.success || issues.confirm) {
      form.querySelector<HTMLInputElement>("#" + Object.keys(issues)[0])?.focus();
      return;
    }

    busy.current = true;
    setPending(true);
    let complete = false;
    try {
      // Only validated registration fields cross the network.
      const response = await fetch("/api/auth/register", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.data), redirect: "error", cache: "no-store",
      });
      if (response.status === 409) {
        setErrors({ email: "Email is already registered. Log in or use another email." });
        form.querySelector<HTMLInputElement>("#email")?.focus();
        return;
      }
      if (!response.ok) {
        setMessage(messages[response.status] ?? "Registration is unavailable. Please try again later.");
        return;
      }
      const body = await response.json();
      const user = userSchema.safeParse(body?.user);
      if (response.status !== 201 || !user.success || user.data.role !== "USER" ||
          user.data.email !== result.data.email || body?.redirectTo !== "/login") {
        setMessage("Could not confirm registration. Try logging in before submitting again.");
        return;
      }
      form.reset();
      router.replace("/login");
      complete = true;
    } catch {
      setMessage("Could not confirm registration. Check your connection and try logging in.");
    } finally {
      if (!complete) {
        busy.current = false;
        setPending(false);
      }
    }
  }

  return (
    <>
      <form method="post" action="/api/auth/register" onSubmit={submit} noValidate
        aria-busy={pending} className="mt-8 grid gap-6 [&_label]:leading-[19px]">
        <TextField id="name" name="name" label="Full Name" autoComplete="name" aria-required="true"
          placeholder="Enter your full name" error={errors.name} className="text-base sm:text-sm" />
        <TextField id="email" name="email" label="Email Address" type="email" autoComplete="email"
          autoCapitalize="none" spellCheck={false} aria-required="true" placeholder="Enter your email address"
          error={errors.email} className="text-base sm:text-sm" />
        <PasswordField error={errors.password} />
        <PasswordField confirm error={errors.confirm} />
        {message && <p role="alert" className="text-sm text-[#A33C3C]">{message}</p>}
        <ActionButton type="submit" disabled={pending} className="h-[52px]! w-full cursor-pointer text-base!">
          {pending ? "Creating account…" : "Create Account"}
        </ActionButton>
      </form>
      <p className="mt-8 text-center text-sm leading-[1.5] text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" prefetch={false} className="font-semibold text-[#008F97] hover:underline">Login</Link>
      </p>
    </>
  );
}
