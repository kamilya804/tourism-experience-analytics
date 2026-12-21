// "Messagerie" page: folders and labels | conversation list | thread | visitor profile.
// Data and writes go through @/lib/messaging.functions; this file only lays things out.
import { openGlobalSearch } from "@/lib/preferences";
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  Inbox as InboxIcon,
  Loader2,
  Mail,
  MailOpen,
  MapPin,
  Plus,
  Search,
  Send,
  Share2,
  Star,
  Tag,
  type LucideIcon,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fmtDateUtc, fmtRating, fmtTimeUtc, modeLabels, monthsShort, utcDay, visitorName, visitorPlace, type Person } from "@/lib/dashboard-data";
import { labels, type ConversationSummary, type Folder, type Inbox, type Label, type Thread } from "@/lib/messaging.functions";
import { cn } from "@/lib/utils";

export type MessagingActions = {
  setMe: (id: number) => void;
  setFolder: (f: Folder) => void;
  setLabel: (l: Label | undefined) => void;
  open: (id: string) => void;
  startWith: (visitorId: number) => void;
  send: (text: string, attractionId?: number) => Promise<void>;
  update: (patch: { starred?: boolean; label?: Label | null; unread?: boolean }) => Promise<void>;
};

const labelColors: Record<Label, string> = {
  Excursion: "#22c55e",
  Transport: "#f59e0b",
  Hébergement: "#ef4444",
  Restaurants: "#3b82f6",
  "Bons plans": "#a855f7",
};
const avatarColors = ["#ec4899", "#6366f1", "#06b6d4", "#22c55e", "#f97316", "#8b5cf6", "#ef4444", "#0ea5e9"];

function Avatar({ person, size = "md" }: { person: Person; size?: "sm" | "md" | "lg" }) {
  const initials = String(person.id).slice(-2);
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
        size === "sm" && "size-8 text-[11px]",
        size === "md" && "size-10 text-xs",
        size === "lg" && "size-16 text-lg",
      )}
      style={{ backgroundColor: avatarColors[person.id % avatarColors.length] }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

/** Same day as `now`: time; otherwise a short date (UTC, see dashboard-data). */
const when = (iso: string, now: string) => (utcDay(iso) === utcDay(now) ? fmtTimeUtc(iso) : fmtDateUtc(iso, { day: "numeric", month: "short" }));

// ---- Column 1: identity, folders, labels ----------------------------------------------------

function NavRow({ icon: Icon, label, count, active, onClick, dot }: { icon?: LucideIcon; label: string; count?: number; active?: boolean; onClick: () => void; dot?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-[13px] transition-colors",
        active ? "bg-primary-soft font-medium text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      {Icon ? <Icon className="size-4" strokeWidth={1.6} /> : <span className="ml-1 size-2.5 rounded-sm border-2" style={{ borderColor: dot }} />}
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined && count > 0 && (
        <span className={cn("rounded px-1.5 py-0.5 text-[10px]", active ? "bg-card text-primary" : "bg-surface")}>{count}</span>
      )}
    </button>
  );
}

function NewConversation({ onStart }: { onStart: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" onClick={openGlobalSearch} title="Tapez le numéro d'un visiteur pour lui écrire" aria-label="Nouvelle conversation" className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary/90">
          <Plus className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const id = Number(value);
            if (id > 0) {
              onStart(id);
              setOpen(false);
              setValue("");
            }
          }}
          className="grid gap-2"
        >
          <label className="grid gap-1 text-xs text-muted-foreground">
            Écrire au visiteur n°
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              placeholder="ex. 26235"
              className="h-8 rounded-md border bg-card px-2 text-sm text-foreground"
            />
          </label>
          <button type="submit" disabled={!value} className="h-8 rounded-md bg-primary text-xs font-medium text-primary-foreground disabled:opacity-60">
            Ouvrir la conversation
          </button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

function Folders({ inbox, folder, label, actions }: { inbox: Inbox; folder: Folder; label: Label | undefined; actions: MessagingActions }) {
  const [me, setMe] = useState(String(inbox.me.id));
  useEffect(() => setMe(String(inbox.me.id)), [inbox.me.id]);
  return (
    <aside className="flex flex-col gap-5 border-r bg-card p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[15px] font-semibold text-foreground">Messages</h1>
        <NewConversation onStart={actions.startWith} />
      </div>
      <nav aria-label="Dossiers" className="grid gap-0.5">
        <NavRow icon={InboxIcon} label="Boîte de réception" count={inbox.counts.inbox} active={folder === "inbox" && !label} onClick={() => actions.setFolder("inbox")} />
        <NavRow icon={Mail} label="Non lus" count={inbox.counts.unread} active={folder === "unread"} onClick={() => actions.setFolder("unread")} />
        <NavRow icon={Star} label="Favoris" count={inbox.counts.starred} active={folder === "starred"} onClick={() => actions.setFolder("starred")} />
      </nav>
      <div>
        <p className="mb-1 px-3 text-[11px] font-medium uppercase tracking-wide text-primary">Étiquettes</p>
        <nav aria-label="Étiquettes" className="grid gap-0.5">
          {labels.map((l) => (
            <NavRow key={l} label={l} dot={labelColors[l]} count={inbox.counts.labels[l] ?? 0} active={label === l} onClick={() => actions.setLabel(label === l ? undefined : l)} />
          ))}
        </nav>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (Number(me) > 0) actions.setMe(Number(me));
        }}
        className="mt-auto grid gap-1.5 rounded-md bg-surface p-3 text-[11px] text-muted-foreground"
      >
        Connecté en tant que visiteur n°
        <span className="flex gap-1.5">
          <input
            value={me}
            onChange={(e) => setMe(e.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            aria-label="Mon identifiant visiteur"
            className="h-7 min-w-0 flex-1 rounded border bg-card px-2 text-xs text-foreground"
          />
          <button type="submit" className="rounded bg-card px-2 text-xs text-foreground hover:bg-accent">
            OK
          </button>
        </span>
        <span>{visitorPlace(inbox.me)}</span>
      </form>
    </aside>
  );
}

// ---- Column 2: conversation list ------------------------------------------------------------

function ConversationList({ items, activeId, now, actions }: { items: ConversationSummary[]; activeId: string | undefined; now: string; actions: MessagingActions }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter((c) => [String(c.other.id), c.other.city ?? "", c.other.country, c.last?.text ?? ""].some((v) => v.toLowerCase().includes(s)));
  }, [items, q]);
  return (
    <section className="flex min-h-0 flex-col border-r bg-surface/40">
      <label className="m-3 flex items-center gap-2 rounded-md border bg-card px-3">
        <Search className="size-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un visiteur, un pays…" className="h-9 min-w-0 flex-1 bg-transparent text-xs outline-none" />
      </label>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {shown.map((c) => {
          const active = c.id === activeId;
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => actions.open(c.id)}
                className={cn("flex w-full gap-3 border-l-[3px] px-4 py-3.5 text-left transition-colors", active ? "border-primary bg-card shadow-card" : "border-transparent hover:bg-card/70")}
              >
                <span className="relative">
                  <Avatar person={c.other} />
                  {c.unread > 0 && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-card bg-success" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("truncate text-[13px] text-foreground", c.unread > 0 ? "font-semibold" : "font-medium")}>{visitorName(c.other)}</span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">{c.last ? when(c.last.sentAt, now) : ""}</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {c.label && <span className="size-1.5 rounded-full" style={{ backgroundColor: labelColors[c.label] }} title={c.label} />}
                    <span className="truncate">{visitorPlace(c.other)}</span>
                    {c.starred && <Star className="size-3 shrink-0 fill-amber-400 text-amber-400" />}
                  </span>
                  <span className={cn("mt-1 line-clamp-2 text-[11px]", c.unread > 0 ? "text-foreground" : "text-muted-foreground")}>
                    {c.last ? `${c.last.mine ? "Vous : " : ""}${c.last.text}` : "Nouvelle conversation"}
                  </span>
                </span>
                {c.unread > 0 && <span className="self-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{c.unread}</span>}
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="p-6 text-center text-xs text-muted-foreground">Aucune conversation.</li>}
      </ul>
    </section>
  );
}

// ---- Column 3: thread -----------------------------------------------------------------------

function IconButton({ label, onClick, children, active }: { label: string; onClick?: () => void; children: ReactNode; active?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} aria-pressed={active} className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground">
      {children}
    </button>
  );
}

function Composer({ inbox, onSend }: { inbox: Inbox; onSend: MessagingActions["send"] }) {
  const [text, setText] = useState("");
  const [attraction, setAttraction] = useState<{ id: number; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (busy || (!text.trim() && !attraction)) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(text.trim(), attraction?.id);
      setText("");
      setAttraction(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi impossible.");
    } finally {
      setBusy(false);
    }
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  };

  return (
    <form onSubmit={submit} className="m-4 rounded-md border bg-card p-2 shadow-card">
      {attraction && (
        <p className="mb-2 flex items-center gap-2 rounded bg-primary-soft px-2 py-1 text-[11px] text-primary">
          <MapPin className="size-3" /> {attraction.name}
          <button type="button" onClick={() => setAttraction(null)} className="ml-auto" aria-label="Retirer l'attraction">
            ×
          </button>
        </p>
      )}
      {error && <p role="alert" className="mb-2 text-[11px] text-destructive">{error}</p>}
      <div className="flex items-end gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label="Partager une attraction" title="Partager une attraction" className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-primary">
              <Share2 className="size-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="max-h-72 w-72 overflow-y-auto p-1">
            <p className="px-2 py-1.5 text-[11px] text-muted-foreground">Partager une attraction</p>
            {inbox.attractions.map((a) => (
              <button key={a.id} type="button" onClick={() => setAttraction(a)} className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-accent">
                {a.name}
              </button>
            ))}
          </PopoverContent>
        </Popover>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          maxLength={1000}
          placeholder="Écrire un message…"
          aria-label="Message"
          className="max-h-32 min-h-9 min-w-0 flex-1 resize-none bg-transparent py-2 text-sm outline-none"
        />
        <button type="submit" disabled={busy || (!text.trim() && !attraction)} aria-label="Envoyer" className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </button>
      </div>
    </form>
  );
}

function ThreadView({ thread, inbox, actions }: { thread: Thread; inbox: Inbox; actions: MessagingActions }) {
  const endRef = useRef<HTMLDivElement>(null);
  const count = thread.messages.length;
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [thread.id, count]);

  return (
    <section className="flex min-h-0 flex-col bg-surface/40">
      <header className="m-4 mb-0 flex items-center gap-3 rounded-md bg-card px-4 py-3 shadow-card">
        <Avatar person={thread.other} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{visitorName(thread.other)}</p>
          <p className="truncate text-[11px] text-muted-foreground">{visitorPlace(thread.other)}</p>
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] text-muted-foreground hover:bg-accent">
              <Tag className="size-3.5" style={thread.label ? { color: labelColors[thread.label] } : undefined} />
              {thread.label ?? "Étiquette"}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-44 p-1">
            {labels.map((l) => (
              <button key={l} type="button" onClick={() => void actions.update({ label: l })} className={cn("flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-accent", thread.label === l && "font-semibold")}>
                <span className="size-2 rounded-full" style={{ backgroundColor: labelColors[l] }} /> {l}
              </button>
            ))}
            {thread.label && (
              <button type="button" onClick={() => void actions.update({ label: null })} className="w-full rounded px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-accent">
                Retirer l'étiquette
              </button>
            )}
          </PopoverContent>
        </Popover>
        <IconButton label={thread.starred ? "Retirer des favoris" : "Ajouter aux favoris"} active={thread.starred} onClick={() => void actions.update({ starred: !thread.starred })}>
          <Star className={cn("size-4", thread.starred && "fill-amber-400 text-amber-400")} />
        </IconButton>
        {count > 0 && (
          <IconButton label="Marquer comme non lu" onClick={() => void actions.update({ unread: true })}>
            <MailOpen className="size-4" />
          </IconButton>
        )}
      </header>

      <ol className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-5">
        {count === 0 && <li className="py-10 text-center text-xs text-muted-foreground">Aucun message. Écrivez le premier !</li>}
        {thread.messages.map((m, i) => {
          const prev = thread.messages[i - 1];
          const newDay = !prev || utcDay(prev.sentAt) !== utcDay(m.sentAt);
          return (
            <li key={m.id}>
              {newDay && (
                <p className="my-3 text-center text-[10px] uppercase tracking-wide text-muted-foreground">
                  {fmtDateUtc(m.sentAt, { weekday: "long", day: "numeric", month: "long" })}
                </p>
              )}
              <div className={cn("flex items-end gap-2", m.mine && "flex-row-reverse")}>
                <Avatar person={m.mine ? inbox.me : thread.other} size="sm" />
                <div className={cn("max-w-[75%] space-y-1.5", m.mine && "items-end")}>
                  {m.text && (
                    <p className={cn("whitespace-pre-line rounded-lg px-4 py-2.5 text-[13px] leading-relaxed", m.mine ? "rounded-br-none bg-primary text-primary-foreground" : "rounded-bl-none bg-card text-foreground shadow-card")}>
                      {m.text}
                    </p>
                  )}
                  {m.attraction && (
                    <p className={cn("flex items-center gap-3 rounded-lg px-4 py-2.5", m.mine ? "bg-primary text-primary-foreground" : "bg-card text-foreground shadow-card")}>
                      <MapPin className="size-5 shrink-0" />
                      <span>
                        <span className="block text-[13px] font-medium">{m.attraction.name}</span>
                        <span className="text-[10px] opacity-75">{m.attraction.type} · {m.attraction.city}</span>
                      </span>
                    </p>
                  )}
                  <p className={cn("text-[10px] text-muted-foreground", m.mine && "text-right")}>{fmtTimeUtc(m.sentAt)} UTC</p>
                </div>
              </div>
            </li>
          );
        })}
        <div ref={endRef} />
      </ol>
      <Composer inbox={inbox} onSend={actions.send} />
    </section>
  );
}

// ---- Column 4: visitor profile --------------------------------------------------------------

function ProfileCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-md bg-card p-4 shadow-card">
      <h3 className="mb-2 text-xs font-medium text-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Profile({ thread }: { thread: Thread }) {
  const p = thread.other;
  return (
    <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto border-l bg-surface/40 p-4">
      <section className="flex flex-col items-center rounded-md bg-card p-5 text-center shadow-card">
        <Avatar person={p} size="lg" />
        <p className="mt-3 text-sm font-semibold text-foreground">{visitorName(p)}</p>
        <p className="text-[11px] text-muted-foreground">{visitorPlace(p)}</p>
        {p.continent && <p className="text-[10px] text-muted-foreground">{p.continent}</p>}
      </section>
      <ProfileCard title="Profil voyageur">
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            ["Visites", String(p.visits)],
            ["Note donnée", p.avgRating === null ? "—" : fmtRating(p.avgRating)],
            ["Voyage", p.favoriteMode ? (modeLabels[p.favoriteMode] ?? p.favoriteMode) : "—"],
          ].map(([k, v]) => (
            <div key={k} className="rounded bg-surface p-2">
              <dt className="text-[9px] uppercase tracking-wide text-muted-foreground">{k}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      </ProfileCard>
      <ProfileCard title={`Attractions en commun (${p.common.length})`}>
        {p.common.length ? (
          <ul className="space-y-1 text-[11px] text-muted-foreground">
            {p.common.map((a) => (
              <li key={a} className="flex items-center gap-1.5">
                <MapPin className="size-3 text-primary" /> {a}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-muted-foreground">Aucune attraction visitée en commun.</p>
        )}
      </ProfileCard>
      <ProfileCard title="Dernières visites">
        <ul className="space-y-2">
          {p.recent.map((v) => (
            <li key={`${v.attraction}-${v.year}-${v.month}`} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="min-w-0">
                <span className="block truncate text-foreground">{v.attraction}</span>
                <span className="text-muted-foreground">{monthsShort[v.month - 1]} {v.year}</span>
              </span>
              <span className="flex shrink-0 items-center gap-0.5 text-foreground">
                <Star className="size-3 fill-amber-400 text-amber-400" /> {v.rating}
              </span>
            </li>
          ))}
          {p.recent.length === 0 && <li className="text-[11px] text-muted-foreground">Aucune visite enregistrée.</li>}
        </ul>
      </ProfileCard>
    </aside>
  );
}

// ---- Page -----------------------------------------------------------------------------------

export function MessagingPage({ inbox, thread, folder, label, actions }: { inbox: Inbox; thread: Thread | null; folder: Folder; label: Label | undefined; actions: MessagingActions }) {
  const items = inbox.conversations.filter((c) =>
    label ? c.label === label : folder === "unread" ? c.unread > 0 || c.id === thread?.id : folder === "starred" ? c.starred : true,
  );
  return (
    <div className="grid h-full min-h-0 min-w-0 flex-1 grid-cols-[13rem_18rem_minmax(0,1fr)] xl:grid-cols-[13rem_19rem_minmax(0,1fr)_17rem]">
      <Folders inbox={inbox} folder={folder} label={label} actions={actions} />
      <ConversationList items={items} activeId={thread?.id} now={inbox.now} actions={actions} />
      {thread ? (
        <>
          <ThreadView thread={thread} inbox={inbox} actions={actions} />
          <div className="hidden min-h-0 xl:flex">
            <Profile thread={thread} />
          </div>
        </>
      ) : (
        <div className="flex items-center justify-center text-sm text-muted-foreground xl:col-span-2">Choisissez une conversation.</div>
      )}
    </div>
  );
}
