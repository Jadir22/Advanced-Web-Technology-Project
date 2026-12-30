import Image from "next/image";
import Link from "next/link";
import { cache, Fragment, Suspense } from "react";
import { requireUser } from "@/lib/session";
import { ApiError } from "@/lib/api";
import type { Role } from "@/lib/auth-schema";
import { cn } from "@/lib/utils";

const width = "mx-auto w-[calc(100%_-_32px)] max-w-[1232px] sm:w-[calc(100%_-_64px)]";
const asset = "/lostlink/landing/";

function Icon({ name, size }: { name: string; size: number }) {
  return <Image src={asset + name + ".svg"} alt="" width={size} height={size} className="shrink-0" />;
}

function Logo() {
  return (
    <a href="#home" aria-label="LostLink home" className="inline-flex items-center gap-1 text-xl font-bold sm:gap-[7px] sm:text-[28px]">
      <span className="grid size-8 -rotate-[20deg] place-items-center sm:size-[46px]"><Icon name="Link" size={36} /></span>
      <span>Lost<span className="text-[#00A8AA]">Link</span></span>
    </a>
  );
}

const sessionRole = cache(async () => {
  try {
    return (await requireUser()).role;
  } catch (error) {
    return error instanceof ApiError && error.status === 401 ? "guest" : "unavailable";
  }
});

type Visitor = Role | "guest" | "unavailable";

function Actions({ visitor, reports }: { visitor: Visitor; reports: boolean }) {
  const user = visitor === "USER";
  const admin = visitor === "ADMIN";
  if (reports) {
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:gap-3.5">
        {(["lost", "found"] as const).map(kind => (
          <Link key={kind} prefetch={false}
            href={user ? "/reports/" + kind : admin ? "/admin/users" : "/login"}
            className={cn("flex h-12 items-center justify-center gap-2.5 rounded-lg px-6 font-semibold text-white hover:brightness-95 lg:h-[54px]",
              kind === "lost" ? "bg-brand-blue" : "bg-brand-teal")}>
            <Icon name={kind === "lost" ? "Search1" : "HandHeart1"} size={20} />
            {kind === "lost" ? "Report Lost Item" : "Report Found Item"}
          </Link>
        ))}
      </div>
    );
  }
  const button = "grid h-10 place-items-center rounded-lg px-3 text-[13px] font-semibold sm:px-[22px] sm:text-sm";
  const solid = button + " bg-brand-teal text-white hover:brightness-95";
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {user || admin ? (
        <Link className={solid} prefetch={false} href={admin ? "/admin/users" : "/dashboard"}>
          {admin ? "Admin" : "Dashboard"}
        </Link>
      ) : (
        <>
          <Link href="/login" prefetch={false} className={button + " border hover:bg-muted"}>Login</Link>
          <Link href="/register" prefetch={false} className={solid}>Sign Up</Link>
        </>
      )}
    </div>
  );
}

async function SessionActions({ reports = false }: { reports?: boolean }) {
  const visitor = await sessionRole();
  if (reports && visitor === "ADMIN") {
    return <Link prefetch={false} className="inline-block rounded-lg bg-brand-teal px-6 py-4 font-semibold text-white" href="/admin/users">Manage Users</Link>;
  }
  return (
    <div>
      <Actions visitor={visitor} reports={reports} />
      {reports && visitor === "unavailable" && (
        <form action="/" method="get" className="mt-2 text-sm"><span role="status">Session unavailable.</span> <button className="cursor-pointer underline">Try again</button></form>
      )}
    </div>
  );
}

const sections = [["home", "Home"], ["how-it-works", "How it Works"], ["safety", "Safety & Privacy"]];

function Header() {
  return (
    <header id="home" className="border-b">
      <div className={width + " grid grid-cols-[1fr_auto] items-center lg:h-[79px] lg:grid-cols-[1fr_auto_1fr]"}>
        <div className="flex h-16 items-center"><Logo /></div>
        <nav aria-label="Main" className="col-span-2 flex h-12 items-center justify-between gap-2 text-xs font-medium sm:justify-center sm:gap-9 sm:text-sm lg:col-span-1">
          {sections.map(([id, title]) => (
            <a key={id} href={"#" + id} className="border-b-2 border-transparent py-2 first:border-[#00A8AA] first:text-brand-teal hover:text-brand-teal">{title}</a>
          ))}
        </nav>
        <div className="col-start-2 row-start-1 justify-self-end lg:col-start-3">
          <Suspense fallback={<span className="text-sm">Loading…</span>}><SessionActions /></Suspense>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section aria-labelledby="headline" className="relative isolate bg-[#eef8ff]">
      <div className={width + " relative z-10 py-7 lg:min-h-[550px] lg:pt-[55px]"}>
        <div className="lg:w-[49%]">
          <p className="inline-flex items-center gap-[7px] rounded-full bg-accent px-3 py-[7px] text-xs font-semibold text-brand-teal">
            <Icon name="HeartHandshake" size={16} /> A little kindness. A big difference.
          </p>
          <h1 id="headline" className="mt-[22px] text-[clamp(29px,8vw,48px)] leading-[1.16] font-bold lg:text-[min(3.5vw,50px)]">
            Lost something?<br />Found something?
            <span className="block text-[clamp(21px,6vw,41px)] leading-[1.2] text-brand-teal lg:text-[min(2.94vw,41px)]">Reconnect with confidence.</span>
          </h1>
          <p className="my-[22px] max-w-[524px] text-[15px] leading-[1.6] text-muted-foreground lg:text-[17px]">
            LostLink helps owners and finders reconnect lost items with their rightful owners through private, automated matching. A simple, secure way to help each other and reconnect belongings.
          </p>
          <Suspense fallback={<p className="min-h-12" role="status">Loading report options…</p>}><SessionActions reports /></Suspense>
          <p className="mt-[22px] flex items-center gap-[7px] text-xs text-muted-foreground">
            <Icon name="ShieldCheck2" size={16} /> Private reports. Secure connections. No public feed.
          </p>
        </div>
      </div>
      <div className="relative aspect-[1.45] lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[calc(50%_+_70px)]">
        <Image src={asset + "reunion.jpg"} fill unoptimized preload alt="A finder returns a lost item to its owner by the lake" className="object-cover" />
        <div className="absolute inset-0 bg-linear-to-b from-[#eef8ff] to-transparent to-15% lg:bg-linear-to-r lg:from-5% lg:to-25%" />
        <p className="absolute top-[7%] right-[13%] text-[clamp(10px,2.2vw,16px)] leading-snug font-semibold italic">Small acts.<br />Brighter<br />tomorrows.</p>
        <div className="absolute right-[9%] bottom-[14%] flex items-center gap-2.5 rounded-xl bg-white px-3 py-2 shadow-sm sm:w-[228px] sm:px-4 sm:py-3.5">
          <Icon name="ShieldCheck3" size={30} />
          <p className="text-[11px] text-muted-foreground sm:text-xs"><strong className="block text-foreground sm:mb-1 sm:text-[13px]">Lost items.</strong>Found connections.</p>
        </div>
      </div>
    </section>
  );
}

const steps = [
  ["FilePenLine", "Post Item", "Share a few details about an item you've lost or found. Your report stays private."],
  ["Search", "Smart Matching", "Our system looks for possible matches and helps connect the right people."],
  ["ShieldCheck1", "Confirm & Connect", "Both sides confirm the potential match before secure communication is unlocked."],
];
const benefits = [
  ["ShieldCheck", "Safe & Secure Matching", "Reports are matched privately, never shared in a public feed."],
  ["LockKeyhole", "Private Until Match Unlock", "Detailed information and in-app chat remain locked until both sides confirm and the match is unlocked."],
  ["Users", "A Helpful Community", "Honest people helping each other recover what matters."],
  ["HandHeart", "For a Better Neighbourhood", "Small acts of kindness create trust and stronger connections."],
];

function Guide() {
  return (
    <div className={width}>
      <section id="how-it-works" className="pt-10 lg:pt-[62px]">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold text-brand-teal">A SIMPLE WAY BACK</p>
            <h2 className="mt-2 text-2xl font-bold lg:text-[32px] lg:leading-[39px]">How LostLink Works</h2>
          </div>
          <p className="text-[15px] text-muted-foreground">A simple and secure way to get your lost items back.</p>
        </div>
        <div className="mt-6 flex flex-col items-center gap-2 lg:mt-8 lg:flex-row lg:gap-3.5">
          {steps.map(([icon, title, copy], index) => (
            <Fragment key={title}>
              {index > 0 && <span className="rotate-90 lg:rotate-0"><Icon name="MoveRight" size={24} /></span>}
              <article className={cn("flex w-full flex-1 gap-[18px] self-stretch rounded-[14px] border px-5 py-6 lg:min-h-[174px] lg:px-[23px] lg:py-[32px]",
                index === 1 ? "border-[#cceeee] bg-[#f0fbfa]" : "border-[#d5eaff] bg-[#f5faff]")}>
                <div className="relative grid size-14 shrink-0 place-items-center">
                  <span className="absolute inset-0"><Icon name={index === 1 ? "IconBackground1" : "IconBackground"} size={56} /></span>
                  <span className="relative"><Icon name={icon} size={29} /></span>
                  <span className={cn("absolute -top-2 left-0 grid size-[22px] place-items-center rounded-full border-2 border-white text-xs font-bold text-white", index === 1 ? "bg-brand-teal" : "bg-brand-blue")}>{index + 1}</span>
                </div>
                <div><h3 className="text-lg font-bold">{title}</h3><p className="mt-2 text-sm leading-[22px] text-muted-foreground">{copy}</p></div>
              </article>
            </Fragment>
          ))}
        </div>
      </section>
      <section id="safety" className="py-10 lg:pt-[68px] lg:pb-[60px]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[22px] leading-tight font-bold lg:text-[26px]">Built on kindness. Backed by privacy.</h2>
            <p className="mt-1.5 text-[15px] text-muted-foreground">Getting your belongings back shouldn’t mean giving your privacy away.</p>
          </div>
          <a href="#safety" className="flex shrink-0 items-center gap-2 text-sm font-medium text-brand-teal hover:underline">Our safety promise <Icon name="ArrowRight" size={17} /></a>
        </div>
        <div className="mt-6 grid gap-6 rounded-[14px] bg-accent p-6 sm:grid-cols-2 lg:grid-cols-4 lg:p-7">
          {benefits.map(([icon, title, copy]) => (
            <article key={title} className="flex gap-3">
              <span><span className="block w-7"><Icon name={icon} size={28} /></span></span>
              <div><h3 className="text-sm font-bold">{title}</h3><p className="mt-2 text-xs leading-[19px] text-muted-foreground">{copy}</p></div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function Footer() {
  return (
    <footer className="border-t bg-[#f6fafc] text-muted-foreground">
      <div className={width}>
        <div className="flex flex-col items-center justify-between gap-5 py-6 lg:flex-row lg:pt-8">
          <div className="text-center lg:text-left">
            <div className="text-foreground"><Logo /></div>
            <p className="mt-1 text-xs">Reconnecting belongings. Rebuilding smiles.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap justify-center gap-4 text-[13px] sm:gap-7">
            {sections.map(([id, title]) => <a className="hover:underline" key={id} href={"#" + id}>{title}</a>)}
            <a href="#how-it-works" className="hover:underline">About Us</a>
            <span>Contact Us</span>
          </nav>
          <div aria-hidden="true" className="flex gap-4">
            {["Facebook", "Instagram", "Linkedin"].map(name => <Icon key={name} name={name} size={18} />)}
          </div>
        </div>
        <div className="flex flex-col items-center justify-between gap-3 border-t py-6 text-[11px] sm:flex-row">
          <p>© 2026 LostLink. All rights reserved.</p>
          <div className="flex gap-6"><a href="#safety" className="hover:underline">Privacy Policy</a><span>Terms of Service</span></div>
          <p className="flex items-center gap-1">Made with <Icon name="Heart" size={12} /> for a more connected world.</p>
        </div>
      </div>
    </footer>
  );
}

export default function Home() {
  return <><Header /><main><Hero /><Guide /></main><Footer /></>;
}
