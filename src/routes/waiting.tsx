import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Clock, Plus } from "lucide-react";
import { Monogram } from "@/components/Monogram";
import { Screen, quietButton } from "@/components/Screen";
import type { Artist } from "@/lib/artists";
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

/** The fans circling the artists: each ring has its own speed, size and colour. */
const ORBITS = [
  { inset: "inset-2", time: "[--orbit-time:16s]", dot: "size-3.5 bg-sky" },
  { inset: "inset-2", time: "[--orbit-time:16s] [animation-delay:-8s]", dot: "size-2.5 bg-gold" },
  { inset: "inset-10", time: "[--orbit-time:11s] [animation-direction:reverse]", dot: "size-3 bg-rose" },
  { inset: "inset-10", time: "[--orbit-time:11s] [animation-direction:reverse] [animation-delay:-4s]", dot: "size-2 bg-mint" },
] as const;

/** Waves spreading out from the middle, one after the other. */
const WAVES = ["", "[animation-delay:1.05s]", "[animation-delay:2.1s]"] as const;

/** How often we ask whether another fan has arrived. */
const ASK_EVERY_MS = 2500;

function Waiting() {
  const { ready, favorite, extras } = useFanly();
  const { lang, t } = useT();
  const navigate = useNavigate();
  const [elapsed, setElapsed] = useState(0);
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
    const pool = [favorite, ...extras];
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function ask() {
      try {
        const chatId = await findMatch(pool);
        // A match found by a search that was restarted (e.g. after the choice changed) still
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
  }, [ready, favorite, extras, navigate]);

  const artists = [favorite, ...extras].flatMap((id): Artist[] => {
    const found = getArtist(id);
    return found ? [found] : [];
  });
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <Screen className="px-6 pt-safe pb-safe">
      <main className="flex flex-1 flex-col items-center justify-center text-center">
        {/* The chosen artists in the middle, waves going out, fans circling them. */}
        <div aria-hidden="true" className="relative flex size-72 items-center justify-center">
          <span className="absolute inset-6 rounded-full bg-radial from-halo/35 to-transparent to-70%" />
          {WAVES.map((delay) => (
            <span
              key={delay}
              className={`animate-ripple absolute inset-0 rounded-full border border-primary/30 bg-primary/5 ${delay}`}
            />
          ))}
          <span className="absolute inset-2 rounded-full border border-dashed border-primary/15" />
          <span className="absolute inset-10 rounded-full border border-primary/10" />
          {ORBITS.map((orbit) => (
            <span key={orbit.time} className={`animate-orbit absolute ${orbit.inset} ${orbit.time}`}>
              <span
                className={`absolute start-1/2 top-0 -translate-y-1/2 rounded-full ring-4 ring-background ${orbit.dot}`}
              />
            </span>
          ))}
          <span className="animate-float relative flex items-center rounded-full bg-card p-1.5 shadow-soft">
            {artists.map((artist, index) => (
              <Monogram
                key={artist.id}
                artist={artist}
                priority={index === 0}
                className={
                  artists.length === 1
                    ? "size-24 text-4xl"
                    : "size-[4.25rem] text-2xl ring-[3px] ring-card not-first:-ms-5"
                }
              />
            ))}
          </span>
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

        {artists.length > 0 ? (
          <>
            <p className="mt-3 text-xs text-muted-foreground">{t.searchingAmong}</p>
            <ul className="mt-2 flex flex-wrap justify-center gap-1.5">
              {artists.map((artist) => (
                <li
                  key={artist.id}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border bg-card ps-1 pe-3 text-xs font-medium"
                >
                  <Monogram artist={artist} className="size-6 text-[0.625rem]" />
                  {artistName(artist, lang)}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <p
          dir="ltr"
          role="timer"
          aria-label={t.waitingTime}
          className="mt-6 inline-flex h-8 items-center gap-1.5 rounded-full bg-tint px-3.5 text-sm font-medium tabular-nums text-secondary-foreground"
        >
          <Clock aria-hidden="true" className="size-4" strokeWidth={1.75} />
          {mm}:{ss}
        </p>
      </main>

      <div className="flex flex-col items-center gap-1 pb-4">
        {extras.length === 0 ? (
          <Link to="/pick" className={`${quietButton} w-full gap-2`}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={1.75} />
            {t.addMore}
          </Link>
        ) : null}
        <Link to="/chats" className="py-2.5 text-sm font-medium text-muted-foreground">
          {t.cancel}
        </Link>
      </div>
    </Screen>
  );
}
