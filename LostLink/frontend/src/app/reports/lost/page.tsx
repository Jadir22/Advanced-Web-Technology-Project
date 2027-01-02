import { Suspense } from "react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Feedback, PageHeading } from "@/components/ui/lostlink";
import { categories } from "@/components/report-form/contract";
import ReportForm from "@/components/report-form/report-form";
import { requireUser } from "@/lib/session";
import { apiJson, ApiError } from "@/lib/api";

export const metadata = { title: "Report Lost Item | LostLink" };

function Privacy() {
  return (
    <aside className="space-y-6 text-sm leading-[22px] text-muted-foreground">
      <div className="space-y-6 rounded-[14px] border bg-accent p-5 lg:p-6">
        <h2 className="flex items-center gap-3 text-lg font-semibold text-foreground">
          <Image src="/lostlink/report-form/ShieldCheck1.svg" alt="" width={26} height={26} />
          Private by design
        </h2>
        <p>Your report is never posted publicly. Share details with confidence.</p>
        {[
          ["ShieldCheck", "Relevant matches only", "Private matching connects you with people whose reports may match your item."],
          ["LockKeyhole", "You stay in control", "Private chat unlocks after both sides confirm and payment is verified."],
        ].map(([icon, title, body]) => (
          <div key={title} className="flex items-start gap-3">
            <Image src={"/lostlink/report-form/" + icon + ".svg"} alt="" width={28} height={28} />
            <div><h3 className="font-bold text-foreground">{title}</h3>
              <p className="mt-2 text-xs leading-5">{body}</p></div>
          </div>
        ))}
        <p className="border-t pt-6 text-xs leading-5">Never share full ID, account or device serial numbers, passwords or one-time codes.</p>
      </div>
      <div className="px-2"><h3 className="font-semibold text-foreground">A little detail goes a long way</h3>
        <p className="mt-2 text-[13px]">Distinctive marks and an accurate location help us find better matches. You can review your report in My Reports after submission.</p>
      </div>
    </aside>
  );
}

async function Screen() {
  const user = await requireUser().catch(error => {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    return null;
  });
  if (!user) return <Feedback state="error" title="Could not verify your session"><form action="/reports/lost"><button>Try again</button></form></Feedback>;
  if (user.role !== "USER") redirect("/admin/users");
  const [items, unread] = await Promise.all([
    apiJson("/categories", { auth: false }).then(data => categories.parse(data)).catch(() => null),
    apiJson<{ unreadCount: number }>("/notifications/unread-count").catch(() => null),
  ]);
  return (
    <AppShell name={user.name} unread={unread?.unreadCount}>
      <PageHeading title="Report Lost Item" subtitle="Tell us what you lost. Your details stay private and help us find a secure match." />
      <div className="grid min-w-0 gap-7 lg:grid-cols-[minmax(0,1fr)_28%]">
        {items?.length ? <ReportForm categories={items} /> :
          <Feedback state={items ? "empty" : "error"} title={items ? "No categories available" : "Could not load categories"}>
            <form action="/reports/lost"><button className="underline">Try again</button></form>
          </Feedback>}
        <Privacy />
      </div>
    </AppShell>
  );
}

export default function Page() {
  return <Suspense fallback={<Feedback state="loading" title="Loading report form…" />}><Screen /></Suspense>;
}
