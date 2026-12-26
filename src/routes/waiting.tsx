import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Clock } from "lucide-react";
import { Monogram } from "@/components/Monogram";
import { Screen, quietButton } from "@/components/Screen";
import { getArtist } from "@/lib/artists";
import { cancelMatch, findMatch, useFanly } from "@/lib/fanly-store";
import { artistName, useT } from "@/lib/i18n";

export const Route = createFileRoute("/waiting")({
  head: () => ({
    meta: [
      { title: "نبحث عن معجب — Fanly" },
      { name: "description", content: "لحظات ونوصلك بمعجب يحبّ فنانتك نفسها." },
      { property: "og:title", content: "نبحث عن معجب — Fanly" },
      { property: "og:description", content: "لحظات ونوصلك بمعجب يحبّ فنانتك نفسها." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Waiting,
});

/** The fans circling the artist: each ring has its own speed, size and colour. */
const ORBITS = [
  { inset: "inset-0", time: "[--orbit-time:14s]", dot: "size-4 bg-sky" },
  { inset: "inset-9", time: "[--orbit-time:9s] [animation-direction:reverse]", dot: "size-3.5 bg-rose" },
  { inset: "inset-[4.5rem]", time: "[--orbit-time:6.5s]", dot: "size-3 bg-mint" },
] as const;

/** How often we ask whether another fan has arrived. */
const ASK_EVERY_MS = 2500;

function Waiting() {
  const { ready, favorite, extras } = useFanly();
  const { lang, t } = useT();
  const navigate = useNavigate();
  const [elapsed, setElapsed] = useState(0);
  const [wide, setWide] = useState(false);
  const [failed, setFailed] = useState(false);
  const done = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!ready || done.current) return;
    if (!favorite) {
      done.current = true;
      void navigate({ to: "/pick", replace: true });
      return;
    }
    const pool = wide ? [favorite, ...extras] : [favorite];
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function ask() {
      try {
        const chatId = await findMatch(pool);
        // A match found by a search that was restarted (e.g. after widening) still
        // counts: the chat exists and the other fan is already in it.
        if (chatId && mounted.current && !done.current) {
          done.current = true;
          void navigate({ to: "/chat/$chatId", params: { chatId }, replace: true });
          return;
        }
        if (!active) return;
        setFailed(false);
        if (chatId) return;
      } catch {
        if (!active) return;
        setFailed(true);
      }
      timer = setTimeout(() => void ask(), ASK_EVERY_MS);
    }
    void ask();

    return () => {
      active = false;
      clearTimeout(timer);
      // Leaving without a match: stop waiting so nobody is paired with an empty seat.
      if (!done.current) void cancelMatch().catch(() => undefined);
    };
  }, [ready, favorite, extras, wide, navigate]);

  const artist = getArtist(favorite);
  const name = artist ? artistName(artist, lang) : null;
  const extraNames = extras.flatMap((id) => {
    const extra = getArtist(id);
    return extra ? [artistName(extra, lang)] : [];
  });
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  function widen() {
    setWide(true);
  }

  return (
    <Screen className="px-6 pt-safe pb-safe">
      <main className="flex flex-1 flex-col items-center justify-center text-center">
        {/* The artist in the middle, fans circling her, a soft sweep passing over them. */}
        <div aria-hidden="true" className="relative flex size-72 items-center justify-center">
          <span className="absolute inset-0 rounded-full border border-primary/10" />
          <span className="absolute inset-9 rounded-full border border-primary/15" />
          <span className="absolute inset-[4.5rem] rounded-full bg-tint" />
          <span className="radar-sweep animate-orbit absolute inset-0 rounded-full [--orbit-time:3.6s]" />
          {ORBITS.map((orbit) => (
            <span key={orbit.inset} className={`animate-orbit absolute ${orbit.inset} ${orbit.time}`}>
              <span className={`absolute start-1/2 top-0 -translate-y-1/2 rounded-full ring-4 ring-background ${orbit.dot}`} />
            </span>
          ))}
          {artist ? (
            <Monogram
              artist={artist}
              priority
              className="relative size-24 text-4xl shadow-soft ring-4 ring-card"
            />
          ) : null}
        </div>

        <h1 className="mt-8 flex items-center gap-2 font-display text-xl font-bold">
          {failed ? t.matchError : t.searching}
          {failed ? null : (
            <span aria-hidden="true" className="flex gap-1 pt-1">
              <span className="animate-dot size-1.5 rounded-full bg-primary" />
              <span className="animate-dot size-1.5 rounded-full bg-primary [animation-delay:0.2s]" />
              <span className="animate-dot size-1.5 rounded-full bg-primary [animation-delay:0.4s]" />
            </span>
          )}
        </h1>

        <p className="mt-3 rounded-full bg-tint px-4 py-1.5 text-xs font-medium text-secondary-foreground empty:hidden">
          {wide && extraNames.length > 0
            ? t.searchIncludes([name, ...extraNames].join(t.listSeparator))
            : name
              ? t.searchingAmong(name)
              : null}
        </p>

        <p
          dir="ltr"
          role="timer"
          aria-label={t.waitingTime}
          className="mt-5 inline-flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground"
        >
          <Clock aria-hidden="true" className="size-4" strokeWidth={1.75} />
          {mm}:{ss}
        </p>
      </main>

      <div className="flex flex-col items-center gap-2 pb-4">
        {extras.length > 0 ? (
          <button type="button" onClick={widen} disabled={wide} className={`${quietButton} w-full`}>
            {t.widen}
          </button>
        ) : (
          <Link to="/pick" className={`${quietButton} w-full`}>
            {t.widen}
          </Link>
        )}
        <p className="text-xs text-muted-foreground">
          {extras.length > 0 ? t.widenWithExtras : t.widenAddExtras}
        </p>
        <Link to="/chats" className="mt-1 py-2 text-sm font-medium text-muted-foreground">
          {t.cancel}
        </Link>
      </div>
    </Screen>
  );
}
