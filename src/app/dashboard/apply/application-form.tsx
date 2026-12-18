"use client";

import { FileText, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import {
  DOC_MAX_BYTES,
  DOC_MAX_FILES,
  FILE_KEEP_DAYS,
  FOLLOWER_MINIMUM,
  ORG_TYPES,
  STAFF_POSITIONS,
  VERIFIED_CATEGORIES,
  type ApplicationKind,
  type StaffPosition,
} from "@/lib/validation/applications";

type Page = { id: string; slug: string; displayName: string };
type Errors = Record<string, string>;

const selectClass =
  "h-11 w-full rounded-(--radius-control) border border-white/10 bg-ink-900/70 px-3 text-[0.9375rem] text-ink-100 outline-none hover:border-white/15 focus-visible:border-(--accent) focus-visible:ring-3 focus-visible:ring-(--accent)/20";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid gap-4 border-t border-white/[0.06] pt-5 first:border-0 first:pt-0"
    >
      <div>
        <h2 id={id} className="font-medium">
          {title}
        </h2>
        {hint ? <p className="mt-0.5 text-sm text-ink-400">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function SelectField({
  label,
  name,
  options,
  error,
  defaultValue,
}: {
  label: string;
  name: string;
  options: Record<string, string>;
  error?: string;
  defaultValue?: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink-200">
        {label}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue}
        className={selectClass}
        aria-invalid={error ? true : undefined}
      >
        {Object.entries(options).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Big radio cards for the one choice that changes the rest of the form. */
function Choice<T extends string>({
  legend,
  name,
  value,
  onChange,
  options,
}: {
  legend: string;
  name: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; hint: string }[];
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium text-ink-200">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex cursor-pointer gap-3 rounded-xl border border-white/8 bg-white/3 p-3 transition-colors has-checked:border-(--accent)/60 has-checked:bg-(--accent)/8 has-focus-visible:ring-3 has-focus-visible:ring-(--accent)/30"
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="mt-1 accent-(--accent)"
            />
            <span>
              <span className="block text-sm font-medium text-ink-100">{o.label}</span>
              <span className="block text-sm text-ink-400">{o.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Check({ name, children, error }: { name: string; children: ReactNode; error?: string }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm text-ink-200">
        <input
          id={id}
          type="checkbox"
          name={name}
          aria-invalid={error ? true : undefined}
          className="mt-0.5 size-4 shrink-0 accent-(--accent)"
        />
        <span>{children}</span>
      </label>
      {error ? (
        <p role="alert" className="pl-7 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A growing list of link inputs that all share one name. */
function LinkList({
  label,
  name,
  hint,
  min,
  error,
  placeholder,
}: {
  label: string;
  name: string;
  hint?: string;
  min: number;
  error?: string;
  placeholder: string;
}) {
  const [rows, setRows] = useState(Math.max(min, 1));
  const id = useId();
  return (
    <fieldset className="grid gap-2" aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="mb-1.5 text-sm font-medium text-ink-200">{label}</legend>
      {hint ? (
        <p id={`${id}-hint`} className="-mt-1 mb-1 text-sm text-ink-400">
          {hint}
        </p>
      ) : null}
      {Array.from({ length: rows }, (_, i) => (
        <input
          key={i}
          name={name}
          type="text"
          inputMode="url"
          aria-label={`${label}, link ${i + 1}`}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          className={cn(selectClass, "px-3.5 placeholder:text-ink-400")}
        />
      ))}
      {rows < 5 ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="justify-self-start"
          onClick={() => setRows((r) => r + 1)}
        >
          <Plus className="size-3.5" aria-hidden />
          Add another link
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function PagePicker({ pages, error }: { pages: Page[]; error?: string }) {
  if (pages.length === 1)
    return (
      <div className="grid gap-1.5">
        <p className="text-sm font-medium text-ink-200">Page</p>
        <p className="text-sm text-ink-300">
          {pages[0]!.displayName} <span className="font-mono text-ink-400">/{pages[0]!.slug}</span>
        </p>
        <input type="hidden" name="profileId" value={pages[0]!.id} />
      </div>
    );
  return (
    <SelectField
      label="Which page is it for?"
      name="profileId"
      error={error}
      options={Object.fromEntries(pages.map((p) => [p.id, `${p.displayName} (/${p.slug})`]))}
    />
  );
}

function Documents({ error }: { error?: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const id = useId();
  const tooBig = files.find((f) => f.size > DOC_MAX_BYTES);
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink-200">
        Documents
      </label>
      <p id={`${id}-hint`} className="-mt-1 text-sm text-ink-400">
        A business register extract, certificate of incorporation, charity registration or similar.
        PDF, PNG, JPG or WebP, up to {DOC_MAX_FILES} files of {DOC_MAX_BYTES >> 20} MB. Only admins
        can open them, and they&apos;re deleted {FILE_KEEP_DAYS} days after we decide. Black out
        anything we don&apos;t need, like ID numbers or bank details.
      </p>
      <input
        id={id}
        type="file"
        name="files"
        multiple
        accept="application/pdf,image/png,image/jpeg,image/webp"
        aria-describedby={`${id}-hint`}
        aria-invalid={error ? true : undefined}
        onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, DOC_MAX_FILES))}
        className="text-sm text-ink-300 file:mr-3 file:rounded-full file:border-0 file:bg-white/10 file:px-4 file:py-2 file:text-sm file:text-ink-100 hover:file:bg-white/15"
      />
      {files.length ? (
        <ul className="grid gap-1.5">
          {files.map((f) => (
            <li key={f.name} className="flex items-center gap-2 text-sm text-ink-300">
              <FileText className="size-4 shrink-0 text-ink-400" aria-hidden />
              <span className="truncate">{f.name}</span>
              <span className="shrink-0 font-mono text-xs text-ink-400">
                {(f.size / 2 ** 20).toFixed(1)} MB
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {tooBig ? (
        <p role="alert" className="text-sm text-danger">
          {tooBig.name} is over {DOC_MAX_BYTES >> 20} MB.
        </p>
      ) : error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Turns the form into the JSON the server validates: lists stay lists, ticks become booleans. */
function answersOf(form: FormData) {
  const out: Record<string, unknown> = {};
  for (const key of new Set(form.keys())) {
    if (key === "files") continue;
    const all = form.getAll(key).map(String);
    out[key] = ["accounts", "press"].includes(key) ? all : all[0] === "on" ? true : all[0];
  }
  return out;
}

export function ApplicationForm({ kind, pages }: { kind: ApplicationKind; pages: Page[] }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [basis, setBasis] = useState<string>(kind === "verifiedorg" ? "documents" : "followers");
  const [position, setPosition] = useState<StaffPosition>("moderator");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body = new FormData();
    body.set("kind", kind);
    body.set("answers", JSON.stringify(answersOf(form)));
    for (const f of form.getAll("files")) if (f instanceof File && f.size) body.append("files", f);
    setPending(true);
    setError(null);
    const res = await fetch("/api/applications", { method: "POST", body }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as {
      error?: string;
      fields?: Errors;
    } | null;
    setPending(false);
    if (!res?.ok) {
      setErrors(data?.fields ?? {});
      setError(data?.error ?? "That didn't go through. Check your connection and try again.");
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>("[aria-invalid=true], [data-form-error]")?.focus(),
      );
      return;
    }
    router.push("/dashboard/apply?sent=1");
    router.refresh();
  }

  const err = (k: string) => errors[k];
  const notable = (
    <>
      <TextareaField
        label={kind === "verified" ? "What are you known for?" : "How is the organization known?"}
        name="notability"
        rows={4}
        maxLength={1500}
        error={err("notability")}
        hint={
          kind === "verified"
            ? "Your work, projects, awards or audience. Links below help most."
            : "For example: verified as an organization on X, a Wikipedia article, press coverage."
        }
      />
      <LinkList
        label="Proof"
        name="press"
        min={1}
        error={err("press")}
        placeholder="https://"
        hint="Articles, interviews, a Wikipedia page, an official verified account."
      />
    </>
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      {kind === "verified" ? (
        <>
          <Section title="About you">
            <PagePicker pages={pages} error={err("profileId")} />
            <SelectField
              label="What describes you best?"
              name="category"
              options={VERIFIED_CATEGORIES}
            />
          </Section>
          <Section
            title="Your accounts"
            hint="The social media accounts you run, so we can check they're yours."
          >
            <LinkList
              label="Accounts"
              name="accounts"
              min={2}
              error={err("accounts")}
              placeholder="https://youtube.com/@you"
            />
            <Check name="linkInBio" error={err("linkInBio")}>
              I&apos;ve put my Refract page link in the bio of one of these accounts. You can take
              it out again after we decide.
            </Check>
          </Section>
          <Section title="Why you qualify">
            <Choice
              legend="I'm applying because"
              name="basis"
              value={basis}
              onChange={setBasis}
              options={[
                {
                  value: "followers",
                  label: "Followers",
                  hint: `${FOLLOWER_MINIMUM.toLocaleString("en")}+ on one account`,
                },
                { value: "notable", label: "I'm well known", hint: "In my field or in public" },
              ]}
            />
            {basis === "followers" ? (
              <Field
                label="Followers on your biggest account"
                name="followers"
                type="number"
                inputMode="numeric"
                min={0}
                error={err("followers")}
                hint="We check this on the account itself."
              />
            ) : (
              notable
            )}
          </Section>
        </>
      ) : null}

      {kind === "verifiedorg" ? (
        <>
          <Section title="The organization">
            <PagePicker pages={pages} error={err("profileId")} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" name="orgName" maxLength={100} error={err("orgName")} />
              <SelectField label="Type" name="orgType" options={ORG_TYPES} />
              <Field
                label="Website"
                name="website"
                inputMode="url"
                placeholder="https://"
                error={err("website")}
              />
              <Field label="Country" name="country" maxLength={60} error={err("country")} />
              <Field
                label="Registration number (optional)"
                name="registration"
                maxLength={100}
                hint="Company, charity or chamber of commerce number."
              />
              <Field
                label="Your role there"
                name="role"
                maxLength={80}
                error={err("role")}
                placeholder="Founder, social media lead…"
              />
            </div>
            <Field
              label="Work email (optional)"
              name="workEmail"
              type="email"
              error={err("workEmail")}
              hint="An address at the organization's own domain helps us confirm you're part of it."
            />
          </Section>
          <Section title="How we can confirm it">
            <Choice
              legend="I'll show it with"
              name="basis"
              value={basis}
              onChange={setBasis}
              options={[
                {
                  value: "documents",
                  label: "Legal documents",
                  hint: "Registration papers or similar",
                },
                {
                  value: "notable",
                  label: "It's well known",
                  hint: "Verified elsewhere, press, Wikipedia",
                },
              ]}
            />
            {basis === "documents" ? <Documents error={err("files")} /> : notable}
            <Check name="authority" error={err("authority")}>
              I&apos;m allowed to represent this organization, and this is its official page.
            </Check>
          </Section>
        </>
      ) : null}

      {kind === "staff" ? (
        <>
          <Section title="The role">
            <Choice
              legend="I'd like to join as"
              name="position"
              value={position}
              onChange={setPosition}
              options={(Object.keys(STAFF_POSITIONS) as StaffPosition[]).map((p) => ({
                value: p,
                label: STAFF_POSITIONS[p].label,
                hint: STAFF_POSITIONS[p].about,
              }))}
            />
          </Section>
          <Section title="About you">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Time zone"
                name="timezone"
                maxLength={60}
                placeholder="e.g. Europe/Amsterdam"
                error={err("timezone")}
              />
              <Field
                label="Hours a week"
                name="hours"
                type="number"
                inputMode="numeric"
                min={1}
                max={40}
                error={err("hours")}
              />
              <Field
                label="Languages you speak"
                name="languages"
                maxLength={100}
                error={err("languages")}
              />
              <Field
                label="Discord username (optional)"
                name="discord"
                maxLength={40}
                hint="So we can reach you on our server."
              />
            </div>
            <TextareaField
              label="Relevant experience"
              name="experience"
              rows={4}
              maxLength={2000}
              error={err("experience")}
              hint="Moderating a server or forum, customer support, community work… Anything counts."
            />
            <TextareaField
              label="Why do you want to join?"
              name="why"
              rows={4}
              maxLength={2000}
              error={err("why")}
            />
          </Section>
          <Section
            title="A quick scenario"
            hint="There's no single right answer. We want to see how you think."
          >
            <TextareaField
              key={position}
              label={STAFF_POSITIONS[position].scenario}
              name="scenario"
              rows={5}
              maxLength={2000}
              error={err("scenario")}
            />
          </Section>
          <Section title="Last things">
            <Check name="adult" error={err("adult")}>
              I&apos;m 18 or older.
            </Check>
            <Check name="confidential" error={err("confidential")}>
              I&apos;ll keep reports, messages and anything I see as staff confidential.
            </Check>
          </Section>
        </>
      ) : null}

      {kind !== "staff" ? (
        <TextareaField label="Anything else? (optional)" name="notes" rows={3} maxLength={1000} />
      ) : null}

      {error ? (
        <div tabIndex={-1} data-form-error>
          <Alert>{error}</Alert>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send application"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push("/dashboard/apply")}>
          <X className="size-4" aria-hidden />
          Cancel
        </Button>
      </div>
    </form>
  );
}
