"use client";

import { useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, TextField } from "@/components/ui/lostlink";
import { fields, reportInput, type Category, type Field } from "./contract";
import { ImagePicker } from "./image-picker";

const control = "w-full min-w-0 rounded-lg border px-4 bg-white focus-visible:outline-2 focus-visible:outline-ring aria-invalid:border-red-600";
const select = control + " h-[52px] appearance-none bg-[url('/lostlink/report-form/ChevronDown.svg')] bg-no-repeat bg-[right_16px_center] pr-10";
const button = "inline-flex min-h-[50px] items-center justify-center rounded-lg border px-5 font-semibold cursor-pointer disabled:opacity-60";
const submit = button + " gap-2 bg-brand-blue text-white hover:brightness-95";
const action = "cursor-pointer font-semibold text-brand-blue hover:underline";
const api = "/api/report-form";

async function send(url: string, body: string | FormData) {
  const response = await fetch(url, {
    method: "POST", body,
    headers: typeof body === "string" ? { "Content-Type": "application/json" } : undefined,
  });
  const result = await response.json();
  if (!response.ok || !result.id) throw new Error(result.message || "Could not confirm submission.");
  return result.id as string;
}

type Errors = Record<string, string>;
function ErrorLine({ message }: { message?: string }) {
  return message ? <span role="alert" className="text-xs font-normal text-red-700">{message}</span> : null;
}

export function CategoryDetails({ name, rows, errors }: { name: string; rows: Field[]; errors: Errors }) {
  if (!rows.length) return null;
  return (
    <section className="space-y-5 rounded-lg border bg-[#f6fafc] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{name} details</h3>
        <span className="flex items-center gap-1 rounded-full bg-accent px-2 py-1 text-[11px] text-brand-teal">
          <Image src="/lostlink/report-form/Private.svg" alt="" width={13} height={13} />Private details
        </span>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {rows.map(f => f.fieldType === "select" ? (
          <label key={f.id} className="grid min-w-0 content-start gap-2 font-semibold">
            <span>{f.label}{f.required && " *"}</span>
            <select className={select + " font-normal"} required={f.required} name={f.id} aria-invalid={!!errors[f.id]}>
              <option value="">Select an option</option>
              {f.options?.map(o => <option key={o}>{o}</option>)}
            </select>
            <ErrorLine message={errors[f.id]} />
          </label>
        ) : (
          <TextField key={f.id} className="bg-white" id={f.id} name={f.id} label={f.label} required={f.required}
            inputMode={f.fieldType === "number" ? "decimal" : "text"} maxLength={500} error={errors[f.id]} />
        ))}
      </div>
    </section>
  );
}

export function Areas({ errors }: { errors: Errors }) {
  const [ids, setIds] = useState([0]);
  const next = useRef(1);
  return (
    <div className="space-y-3">
      {ids.map((id, i) => (
        <div key={id} className="grid items-start gap-5 sm:grid-cols-2">
          <div>
            <TextField id={"area-" + id} name="area" required maxLength={150}
              label={i ? "Possible Area " + (i + 1) : "Possible Area(s)"} placeholder="e.g. Bashundhara"
              error={errors["area-" + id]} />
            {i > 0 && <button type="button" className="mt-2 text-xs text-red-700 underline"
              onClick={() => setIds(ids.filter(k => k !== id))}>Remove area {i + 1}</button>}
          </div>
          <TextField id={"place-" + id} name="place" label={i ? "Specific Place " + (i + 1) : "Specific Place"}
            maxLength={255} placeholder="e.g. Near the main university gate" />
        </div>
      ))}
      {ids.length < 5 && <button className={action + " text-xs"} type="button" onClick={() => setIds([...ids, next.current++])}>+ Add another area ({ids.length}/5)</button>}
    </div>
  );
}

export default function ReportForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [category, setCategory] = useState("");
  const [rows, setRows] = useState<Field[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("ready");
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const lock = useRef(false);
  const request = useRef<AbortController | null>(null);
  const summary = useRef<HTMLDivElement>(null);

  async function change(id: string) {
    request.current?.abort();
    setCategory(id); setRows([]); setErrors({}); setNotice("");
    if (!id) { setState("ready"); return; }
    const controller = new AbortController();
    request.current = controller;
    setState("loading");
    try {
      const res = await fetch(api + "?categoryId=" + id, { signal: controller.signal, cache: "no-store" });
      if (res.status === 401) { router.replace("/login"); return; }
      if (!res.ok) throw new Error();
      const data = fields.parse(await res.json());
      if (!controller.signal.aborted) { setRows(data); setState("ready"); }
    } catch {
      if (!controller.signal.aborted) setState("failed");
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || saved || state !== "ready") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const read = (key: string) => String(data.get(key) ?? "").trim();
    const title = read("title"), description = read("description"), eventDate = read("eventDate");
    const issues: Errors = {};
    if (!category) issues.category = "Select a category.";
    if (!title) issues.title = "Enter an item title.";
    if (!eventDate) issues.date = "Please select the date you lost the item.";
    if (!description) issues.description = "Please enter a description of the lost item.";
    const places = data.getAll("place");
    const seen = new Set<string>();
    const areas = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="area"]'), (input, i) => {
      const areaName = input.value.trim(), specificPlace = String(places[i] ?? "").trim();
      if (!areaName) issues[input.id] = "Enter a possible area.";
      else if (seen.has(areaName.toLowerCase())) issues[input.id] = "This area is already listed.";
      seen.add(areaName.toLowerCase());
      return specificPlace ? { areaName, specificPlace } : { areaName };
    });
    const attributes = rows.flatMap(f => {
      const value = read(f.id);
      if (!value && f.required) issues[f.id] = f.label + " is required.";
      if (value && f.fieldType === "number" && (!/^-?\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value))))
        issues[f.id] = "Enter a valid number.";
      return value ? [{ categoryFieldId: f.id, value }] : [];
    });
    const result = reportInput.safeParse({ reportType: "LOST", categoryId: category, title, description, eventDate, areas, attributes });
    setErrors(issues); setNotice("");
    if (Object.keys(issues).length || !result.success) {
      if (!Object.keys(issues).length) setNotice("Please check the date and field lengths.");
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    lock.current = true; setBusy(true);
    try {
      const id = await send(api, JSON.stringify(result.data));
      setSaved(id);
      if (file) await attach(id, file);
    } catch (error) {
      setNotice(error instanceof Error && !(error instanceof TypeError) ? error.message : "Could not confirm submission. Check My Reports before retrying.");
      requestAnimationFrame(() => summary.current?.focus());
    } finally { lock.current = false; setBusy(false); }
  }

  async function attach(id: string, image: File) {
    const body = new FormData();
    body.set("file", image);
    setNotice(""); setBusy(true);
    try {
      await send(api + "?reportId=" + id, body);
      setUploaded(true);
    } catch { setNotice("Image upload could not be confirmed. Your report is saved. Retry only the image."); }
    finally { setBusy(false); }
  }

  if (saved) return (
    <Card role="status" className="h-fit space-y-4 wrap-anywhere">
      <h2 className="text-xl font-bold">Lost item report submitted</h2>
      <p className="text-sm text-muted-foreground">Report ID · {saved}</p>
      {busy && <p>Uploading image…</p>}
      {uploaded && <p>Image uploaded successfully.</p>}
      {notice && <p role="alert" className="text-red-700">{notice}</p>}
      {!busy && file && !uploaded && <button className={submit} onClick={() => attach(saved, file)}>Retry image upload</button>}
      {!busy && <div className="flex flex-wrap gap-5">
        <Link className={action} href="/dashboard">Dashboard</Link>
        <Link className={action} href="/my-reports" prefetch={false}>My Reports</Link>
      </div>}
    </Card>
  );

  const count = Object.keys(errors).length;
  return (
    <Card className="p-0!">
      <form noValidate onSubmit={save} className="text-sm">
        <fieldset disabled={busy} className="min-w-0 space-y-6 p-4 lg:p-[27px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold lg:text-[22px]">Item information</h2>
            <span className="text-xs text-muted-foreground">* Required fields</span>
          </div>
          {(count > 0 || notice) && <div ref={summary} tabIndex={-1} role="alert" className="rounded-lg border border-red-200 bg-[#fceeee] p-4 text-red-800">
            {count > 0 ? <><strong>Please correct the {count} highlighted {count === 1 ? "field" : "fields"}.</strong>
            <p className="mt-1 text-xs">Your report has not been submitted. Review the messages below and try again.</p></> : notice}
          </div>}
          <label className="grid gap-2 font-semibold"><span>Item Category *</span>
            <select required className={select + " font-normal"} value={category} aria-invalid={!!errors.category}
              onChange={e => change(e.target.value)}>
              <option value="">Select a category</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <ErrorLine message={errors.category} />
          </label>
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <TextField id="eventDate" name="eventDate" label="Date Lost" type="date" required error={errors.date} />
            <TextField id="title" name="title" label="Item Title" placeholder="e.g. Lost Samsung Galaxy A54" maxLength={200} required error={errors.title} />
          </div>
          <Areas errors={errors} />
          <label className="grid gap-2"><strong className="font-semibold">Description *</strong>
            <textarea className={control + " min-h-24 py-4"} name="description" required maxLength={2000} aria-invalid={!!errors.description}
              placeholder="Describe your item and where you last remember having it." />
            <ErrorLine message={errors.description} />
            <span className="text-xs text-muted-foreground">Include helpful details, but leave out contact details and sensitive numbers.</span>
          </label>
          {state === "loading" && <p role="status">Loading category fields…</p>}
          {state === "failed" && <p role="alert">Could not load fields. <button type="button" className={action} onClick={() => change(category)}>Retry</button></p>}
          <CategoryDetails name={categories.find(c => c.id === category)?.name ?? ""} rows={rows} errors={errors} />
          <ImagePicker file={file} onChange={setFile} />
        </fieldset>
        <div className="flex flex-col-reverse justify-end gap-3 border-t p-4 sm:flex-row lg:p-[27px]">
          {!busy && <Link href="/dashboard" className={button}>Cancel</Link>}
          <button type="submit" disabled={busy || state !== "ready"} className={submit}>
            <Image alt="" src="/lostlink/plus.svg" width={20} height={20} />{busy ? "Submitting…" : "Submit Report"}
          </button>
        </div>
      </form>
    </Card>
  );
}
