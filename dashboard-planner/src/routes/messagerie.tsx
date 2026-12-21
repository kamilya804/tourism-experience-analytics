import { useEffect } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { MessagingPage, type MessagingActions } from "@/components/dashboard/messaging";
import { SidebarContent } from "@/components/dashboard/sidebar";
import { getInbox, labels, openThread, sendDirect, updateConversation, type Folder, type Label, type Thread } from "@/lib/messaging.functions";

const DEFAULT_ME = 63656;
const POLL_MS = 5000;

type Search = { me?: number; c?: string; with?: number; f?: Folder; l?: Label };

const positiveInt = (v: unknown) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

// Untrusted search params: anything malformed is dropped.
function parseSearch(raw: Record<string, unknown>): Search {
  const out: Search = {};
  const me = positiveInt(raw["me"]);
  const w = positiveInt(raw["with"]);
  if (me) out.me = me;
  if (w) out.with = w;
  if (typeof raw["c"] === "string" && /^\d+-\d+$/.test(raw["c"])) out.c = raw["c"];
  if (raw["f"] === "unread" || raw["f"] === "starred") out.f = raw["f"];
  if ((labels as readonly unknown[]).includes(raw["l"])) out.l = raw["l"] as Label;
  return out;
}

/** Copy of `s` with `patch` applied; undefined values remove the key. */
function patchSearch(s: Search, patch: Partial<Record<keyof Search, unknown>>): Search {
  const next: Record<string, unknown> = { ...s, ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  return next as Search;
}

export const Route = createFileRoute("/messagerie")({
  head: () => ({
    meta: [
      { title: "Messagerie — TourEx" },
      { name: "description", content: "Messagerie entre visiteurs : conversations, étiquettes, favoris et partage d'attractions, enregistrés dans MongoDB Atlas." },
    ],
  }),
  validateSearch: parseSearch,
  loaderDeps: ({ search }) => ({ me: search.me ?? DEFAULT_ME, c: search.c, with: search.with }),
  loader: async ({ deps }) => {
    let thread: Thread | null = null;
    let error: string | null = null;
    if (deps.c || deps.with) {
      try {
        thread = await openThread({ data: { me: deps.me, ...(deps.c ? { id: deps.c } : {}), ...(deps.with ? { with: deps.with } : {}) } });
      } catch (err) {
        error = err instanceof Error ? err.message : "Conversation introuvable.";
      }
    }
    // After openThread, which marks the conversation read, so the list shows it read.
    const inbox = await getInbox({ data: { me: deps.me } });
    return { inbox, thread, error };
  },
  component: Messagerie,
});

function Messagerie() {
  const { inbox, thread, error } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const me = inbox.me.id;

  // New messages from other visitors: reload the inbox and the open thread every few seconds.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void router.invalidate();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [router]);

  const go = (patch: Partial<Record<keyof Search, unknown>>) => navigate({ search: (s) => patchSearch(s, patch) });

  const actions: MessagingActions = {
    setMe: (id) => void go({ me: id, c: undefined, with: undefined }),
    setFolder: (f) => void go({ f: f === "inbox" ? undefined : f, l: undefined }),
    setLabel: (l) => void go({ l, f: undefined }),
    open: (id) => void go({ c: id, with: undefined }),
    startWith: (id) => void go({ with: id, c: undefined }),
    send: async (text, attractionId) => {
      if (!thread) return;
      const { id } = await sendDirect({ data: { me, to: thread.other.id, text, ...(attractionId !== undefined ? { attractionId } : {}) } });
      if (search.c !== id) await go({ c: id, with: undefined });
      else await router.invalidate();
    },
    update: async (patch) => {
      if (!thread) return;
      await updateConversation({ data: { me, id: thread.id, ...patch } });
      // Leaving the thread keeps it unread; staying would mark it read again on the next load.
      if (patch.unread) await go({ c: undefined });
      else await router.invalidate();
    },
  };

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 overflow-y-auto border-r bg-card 2xl:block">
        <SidebarContent />
      </aside>
      <div className="relative flex min-w-0 flex-1">
        {error && (
          <p role="alert" className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-md bg-destructive px-4 py-2 text-xs text-destructive-foreground shadow">
            {error}
          </p>
        )}
        <MessagingPage inbox={inbox} thread={thread} folder={search.f ?? "inbox"} label={search.l} actions={actions} />
      </div>
    </div>
  );
}
