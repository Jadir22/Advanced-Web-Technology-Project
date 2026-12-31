import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const links = [
  ["/dashboard", "Dashboard"],
  ["/my-reports", "My Reports"],
  ["/matches", "Potential Matches"],
  ["/chat", "Chats"],
] as const;

type ShellProps = {
  children: ReactNode;
  name: string;
  active?: (typeof links)[number][0];
  unread?: number;
  notificationsActive?: boolean;
};

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-[7px] text-[28px] font-bold">
      <span className="grid size-[46px] place-items-center">
        <Image src="/lostlink/link.svg" alt="" width={36} height={36} className="-rotate-[20deg]" />
      </span>
      <span>Lost<span className="text-[#00A8AA]">Link</span></span>
    </Link>
  );
}

export function AppShell({ children, name, active, unread = 0, notificationsActive = false }: ShellProps) {
  const first = name.trim().split(/\s+/)[0] || "User";
  const width = "mx-auto w-[calc(100%_-_32px)] max-w-[1232px] sm:w-[calc(100%_-_64px)]";

  return (
    <>
      <header className="relative lg:h-20 lg:border-b lg:border-border">
        <div className={cn(width, "flex flex-wrap items-center justify-between")}>
          <Brand href="/dashboard" />
          <nav aria-label="Main" className="order-last flex h-12 w-full px-[7px] lg:px-0 items-center justify-between gap-3 overflow-x-auto whitespace-nowrap text-xs font-medium lg:order-none lg:h-20 lg:w-auto lg:gap-8 lg:text-sm">
            {links.map(([href, label]) => (
              <Link key={href} href={href} aria-current={active === href ? "page" : undefined}
                className="flex h-11 items-center border-b-2 border-transparent hover:text-[#008F97] aria-[current=page]:border-[#00A8AA] aria-[current=page]:font-semibold aria-[current=page]:text-[#008F97]">
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex h-16 items-center gap-2 pr-[3px] lg:pr-0 lg:h-20 lg:gap-5">
            <Link href="/notifications" aria-current={notificationsActive ? "page" : undefined} aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
              className="relative grid size-10 place-items-center rounded-full hover:bg-muted">
              {notificationsActive ? <Image src="/lostlink/notifications/active-bell.svg" alt="" width={36} height={36} /> :
                <Image src="/lostlink/bell.svg" alt="" width={20} height={20} />}
              {unread > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-[#008F97]" />}
            </Link>
            <span className="hidden h-7 w-px bg-border lg:block" />
            <Link href="/profile" aria-label={`Profile of ${name}`} className="flex items-center gap-2.5 text-sm font-semibold">
              <span className="grid size-[38px] place-items-center rounded-full bg-accent text-base text-[#008F97]">
                {first.charAt(0).toUpperCase()}
              </span>
              <span className="hidden max-w-28 truncate lg:block">{first}</span>
              <Image src={notificationsActive ? "/lostlink/notifications/chevron.svg" : "/lostlink/chevron.svg"} alt="" width={16} height={16} className="hidden lg:block" />
            </Link>
          </div>
        </div>
        <span className="absolute inset-x-0 top-16 h-px bg-border lg:hidden" />
      </header>
      <main className={cn(width, "flex flex-col gap-7 pb-12 pt-6 lg:gap-8 lg:pt-10")}>
        {children}
      </main>
    </>
  );
}
