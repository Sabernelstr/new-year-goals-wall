"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CommitmentCard from "./CommitmentCard";
import { CATEGORIES, MONTHS, type Category, type Goal, type ListResult } from "../../lib/types";

const ANON_KEY = "goals-wall-anon-key";
const OWNER_KEY_STORAGE = "goals-wall-owner-key";
const LOW_COUNT_THRESHOLD = 12;

function getAnonKey(): string {
  let key = window.localStorage.getItem(ANON_KEY);
  if (!key) {
    key = crypto.randomUUID();
    window.localStorage.setItem(ANON_KEY, key);
  }
  return key;
}

function useCountdown() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return null;
  const target = new Date(2027, 0, 1, 0, 0, 0).getTime(); // viewer-local
  const diff = target - now;
  if (diff <= 0) return { arrived: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  return {
    arrived: false,
    days: Math.floor(diff / 86400000),
    hours: Math.floor(diff / 3600000) % 24,
    minutes: Math.floor(diff / 60000) % 60,
    seconds: Math.floor(diff / 1000) % 60,
  };
}

function pinnedLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  if (sameDay) return "Pinned today";
  return `Pinned ${d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
}

export default function Wall() {
  const [data, setData] = useState<ListResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [setupError, setSetupError] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [sort, setSort] = useState<"newest" | "mostCheered">("newest");
  const [cardGoal, setCardGoal] = useState<Goal | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [ownerKey, setOwnerKey] = useState<string | null>(null);
  const [ownerMode, setOwnerMode] = useState(false);
  const [stickyVisible, setStickyVisible] = useState(false);
  const anonKeyRef = useRef<string>("");
  const formRef = useRef<HTMLElement>(null);
  const countdown = useCountdown();

  useEffect(() => {
    anonKeyRef.current = getAnonKey();
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    const storedOwnerKey = window.localStorage.getItem(OWNER_KEY_STORAGE);
    setOwnerKey(storedOwnerKey);
    // Owner controls stay hidden from visitors. They only appear with the
    // discreet ?owner=1 route or in a browser that already holds the key.
    const ownerParam = new URLSearchParams(window.location.search).get("owner");
    setOwnerMode(ownerParam === "1" || Boolean(storedOwnerKey));
  }, []);

  const load = useCallback(async () => {
    if (!anonKeyRef.current) anonKeyRef.current = getAnonKey();
    const params = new URLSearchParams({ sort });
    if (category) params.set("category", category);
    if (search.trim()) params.set("search", search.trim());
    try {
      const res = await fetch(`/api/goals?${params}`, {
        headers: { "x-anon-key": anonKeyRef.current },
      });
      const json = await res.json();
      if (!res.ok) {
        setSetupError(Boolean(json.setup));
        setLoadError(json.error ?? "The wall could not load.");
        return;
      }
      setLoadError(null);
      setSetupError(false);
      setData(json as ListResult);
    } catch {
      setLoadError("The wall could not load. Check your connection and try again.");
    }
  }, [category, search, sort]);

  useEffect(() => {
    const t = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  useEffect(() => {
    const el = formRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setStickyVisible(!entry.isIntersecting && window.scrollY > 300),
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem("goals-wall-theme", next);
    } catch {
      /* private mode */
    }
  }

  function scrollToForm() {
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    const first = formRef.current?.querySelector<HTMLElement>("input, textarea, button");
    setTimeout(() => first?.focus({ preventScroll: true }), 450);
  }

  async function cheer(goal: Goal) {
    const res = await fetch(`/api/goals/${goal.id}/cheer`, {
      method: "POST",
      headers: { "x-anon-key": anonKeyRef.current },
    });
    if (res.ok) load();
    else {
      const json = await res.json().catch(() => ({}));
      if (json.error) window.alert(json.error);
    }
  }

  async function remove(goal: Goal) {
    if (!window.confirm(`Remove "${goal.goal}" from the wall? Cheers on it go too.`)) return;
    const res = await fetch(`/api/goals/${goal.id}`, {
      method: "DELETE",
      headers: {
        "x-anon-key": anonKeyRef.current,
        ...(ownerKey ? { "x-owner-key": ownerKey } : {}),
      },
    });
    if (res.ok) load();
    else {
      const json = await res.json().catch(() => ({}));
      window.alert(json.error ?? "That pin could not be removed.");
    }
  }

  async function claim(goal: Goal) {
    const key = window.prompt("Enter the owner key to claim this pin as yours:");
    if (!key) return;
    const res = await fetch(`/api/goals/${goal.id}/claim`, {
      method: "POST",
      headers: { "x-anon-key": anonKeyRef.current, "x-owner-key": key },
    });
    if (res.ok) {
      window.localStorage.setItem(OWNER_KEY_STORAGE, key);
      setOwnerKey(key);
      load();
    } else {
      const json = await res.json().catch(() => ({}));
      window.alert(json.error ?? "Claim failed.");
    }
  }

  function ownerSignIn() {
    const key = window.prompt("Owner key (for moderation and claiming the founder pin):");
    if (key) {
      window.localStorage.setItem(OWNER_KEY_STORAGE, key);
      setOwnerKey(key);
      load();
    }
  }

  const lowCount = (data?.total ?? 0) < LOW_COUNT_THRESHOLD;
  const shownCount = data?.goals.length ?? 0;
  const filtering = Boolean(search.trim() || category);

  return (
    <div className="wrap">
      <header className="site-header">
        <span className="wordmark">
          <span className="pin-dot" aria-hidden="true" />
          New Year Goals Wall
        </span>
        <button className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}>
          {theme === "light" ? "Dark" : "Light"}
        </button>
      </header>

      <section className="hero">
        <p className="hero-eyebrow">The 2027 wall is open</p>
        <h1>
          One goal for <em>2027</em>. Said out loud.
        </h1>
        <p className="hero-sub">
          Pin the one thing you are actually going to do next year, where everyone can see it.
          No hiding, no twelve resolutions by February. Cheer other people on, then keep the promise.
        </p>

        <div
          className="countdown"
          role="timer"
          aria-label={
            countdown
              ? countdown.arrived
                ? "2027 is here"
                : `${countdown.days} days, ${countdown.hours} hours and ${countdown.minutes} minutes until 1 January 2027`
              : "Countdown to 1 January 2027"
          }
        >
          <span className="countdown-label">Until 1 January 2027</span>
          {countdown === null ? (
            <span className="countdown-units" aria-hidden="true">
              <span className="countdown-num">--</span>
            </span>
          ) : countdown.arrived ? (
            <span className="countdown-arrived">2027 is here. Time to keep the promise.</span>
          ) : (
            <span className="countdown-units" aria-hidden="true">
              {(
                [
                  [countdown.days, "days"],
                  [countdown.hours, "hrs"],
                  [countdown.minutes, "min"],
                  [countdown.seconds, "sec"],
                ] as const
              ).map(([n, word]) => (
                <span className="countdown-unit" key={word}>
                  <span className="countdown-num">{String(n).padStart(2, "0")}</span>
                  <span className="countdown-word">{word}</span>
                </span>
              ))}
            </span>
          )}
        </div>

        <div className="hero-actions">
          <button className="btn-primary" onClick={scrollToForm}>
            <span className="pin-dot" aria-hidden="true" />
            Pin your goal
          </button>
          {data && data.total > 0 && (
            <span className="hero-stats">
              {data.total} {data.total === 1 ? "goal" : "goals"} pinned
              {data.totalCheers > 0 && ` · ${data.totalCheers} ${data.totalCheers === 1 ? "cheer" : "cheers"} given`}
            </span>
          )}
        </div>

        {data?.devMode && (
          <p className="dev-banner">
            Dev mode: no database is connected, so pins live in memory and reset when the server
            restarts. Set DATABASE_URL for durable storage. See the README.
          </p>
        )}
        {setupError && loadError && <p className="setup-banner">{loadError}</p>}
      </section>

      <main className="main-grid">
        <section className="pin-panel" ref={formRef} aria-label="Pin your goal">
          {data?.myGoal ? (
            <MyPin
              goal={data.myGoal}
              onViewCard={() => setCardGoal(data.myGoal)}
              onRemove={() => remove(data.myGoal!)}
            />
          ) : (
            <PinForm
              anonKeyRef={anonKeyRef}
              ownerKey={ownerKey}
              onPinned={(goal) => {
                load();
                setCardGoal(goal);
              }}
            />
          )}
        </section>

        <section aria-label="The wall">
          <div className="wall-head">
            <h2>The wall</h2>
            {data && (
              <span className="wall-count" role="status" aria-live="polite">
                {filtering
                  ? `${shownCount} of ${data.total} shown`
                  : `${data.total} ${data.total === 1 ? "pin" : "pins"}`}
              </span>
            )}
          </div>

          {data && !lowCount && (
            <div className="wall-controls">
              <div className="search-row">
                <div className="search-box">
                  <label className="sr-only" htmlFor="wall-search">
                    Search goals or names
                  </label>
                  <input
                    id="wall-search"
                    type="text"
                    placeholder="Search goals or names"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {search && (
                    <button className="search-clear" onClick={() => setSearch("")} aria-label="Clear search">
                      ×
                    </button>
                  )}
                </div>
                <div className="sort-group" role="group" aria-label="Sort goals">
                  <button aria-pressed={sort === "newest"} onClick={() => setSort("newest")}>
                    Newest
                  </button>
                  <button aria-pressed={sort === "mostCheered"} onClick={() => setSort("mostCheered")}>
                    Most cheered
                  </button>
                </div>
              </div>
              <div className="filter-chips" role="group" aria-label="Filter by category">
                <button className="filter-chip" aria-pressed={category === null} onClick={() => setCategory(null)}>
                  All · {data.total}
                </button>
                {data.categoryCounts
                  .filter((c) => c.count > 0)
                  .map((c) => (
                    <button
                      key={c.category}
                      className="filter-chip"
                      aria-pressed={category === c.category}
                      onClick={() => setCategory(category === c.category ? null : c.category)}
                    >
                      {c.category} · {c.count}
                    </button>
                  ))}
              </div>
            </div>
          )}

          {!data && !loadError && (
            <div className="skeleton-grid" aria-label="Loading goals">
              {[0, 1, 2, 3].map((i) => (
                <div className="skeleton" key={i} />
              ))}
            </div>
          )}

          {loadError && !setupError && (
            <div className="state-box">
              <h3>The wall did not load</h3>
              <p>{loadError}</p>
              <button className="btn-ghost" onClick={load}>
                Try again
              </button>
            </div>
          )}

          {data && data.total === 0 && (
            <div className="state-box">
              <h3>The wall is bare. For now.</h3>
              <p>Somebody has to go first. Pin the one goal you are willing to say out loud.</p>
              <button className="btn-primary" onClick={scrollToForm}>
                Pin the first goal
              </button>
            </div>
          )}

          {data && data.total > 0 && shownCount === 0 && (
            <div className="state-box">
              <h3>Nothing matches that</h3>
              <p>No pin on the wall fits your search and filters yet.</p>
              <button
                className="btn-ghost"
                onClick={() => {
                  setSearch("");
                  setCategory(null);
                }}
              >
                Clear search and filters
              </button>
            </div>
          )}

          {data && shownCount > 0 && (
            <div className="goal-grid">
              {data.goals.map((goal) => (
                <article className="goal-card" key={goal.id}>
                  <span className="pin-dot" aria-hidden="true" />
                  <p className="goal-category">{goal.category}</p>
                  <p className="goal-text">{goal.goal}</p>
                  <p className="goal-by">
                    <span className="goal-name">{goal.name}</span>
                    {goal.isFounder && <span className="founder-tag">Founder</span>}
                  </p>
                  <p className="goal-meta">
                    {pinnedLabel(goal.createdAt)}
                    {goal.deadlineMonth && ` · By ${MONTHS[goal.deadlineMonth - 1]} 2027`}
                  </p>
                  <div className="goal-actions">
                    <button
                      className="cheer-btn"
                      aria-pressed={goal.cheeredByMe}
                      aria-label={
                        goal.mine
                          ? `Your pin has ${goal.cheerCount} cheers`
                          : `${goal.cheeredByMe ? "Take back your cheer for" : "Cheer"} ${goal.name} on`
                      }
                      disabled={goal.mine}
                      onClick={() => cheer(goal)}
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                      </svg>
                      {goal.cheerCount} {goal.cheeredByMe ? "Cheered" : "Cheer"}
                    </button>
                    {ownerMode && goal.isFounder && !goal.claimed && !goal.mine && (
                      <button className="small-btn" onClick={() => claim(goal)}>
                        Claim as mine
                      </button>
                    )}
                    {(goal.mine || (ownerMode && ownerKey)) && (
                      <button
                        className="small-btn danger"
                        onClick={() => remove(goal)}
                        aria-label={`Remove ${goal.name}'s goal`}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {lowCount && !filtering && (
                <div className="invite-card">
                  <span className="pin-dot" aria-hidden="true" />
                  <h3>
                    {data.total === 1
                      ? "One pin so far. Yours makes it a wall."
                      : "The wall is filling up. Add yours."}
                  </h3>
                  <p>One goal. Said out loud. That is the whole deal.</p>
                  <button className="btn-ghost" onClick={scrollToForm}>
                    Pin your goal
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      <footer className="site-footer">
        <span>Built by Daniel Fuster</span>
        <span>One goal each. No hiding.</span>
        {ownerMode &&
          (ownerKey ? (
            <span>Owner mode on</span>
          ) : (
            <button className="footer-owner" onClick={ownerSignIn}>
              Owner sign in
            </button>
          ))}
      </footer>

      <div className={`sticky-cta${stickyVisible && !data?.myGoal ? " visible" : ""}`}>
        <button className="btn-primary" onClick={scrollToForm}>
          <span className="pin-dot" aria-hidden="true" />
          Pin your goal
        </button>
      </div>

      {cardGoal && <CommitmentCard goal={cardGoal} onClose={() => setCardGoal(null)} />}
    </div>
  );
}

function MyPin({
  goal,
  onViewCard,
  onRemove,
}: {
  goal: Goal;
  onViewCard: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="my-pin">
      <span className="pin-dot" aria-hidden="true" style={{ display: "block" }} />
      <h2>Your pin is on the wall</h2>
      <p className="panel-sub">Said out loud. Now it counts.</p>
      <p className="my-pin-goal">{goal.goal}</p>
      <p className="my-pin-meta">
        {goal.name} · {goal.category}
        {goal.deadlineMonth && ` · By ${MONTHS[goal.deadlineMonth - 1]} 2027`} ·{" "}
        {goal.cheerCount} {goal.cheerCount === 1 ? "cheer" : "cheers"} so far
      </p>
      <div className="my-pin-actions">
        <button className="btn-primary" onClick={onViewCard}>
          View my card
        </button>
        <button className="btn-danger-ghost" onClick={onRemove}>
          Remove pin
        </button>
      </div>
      <p className="panel-sub" style={{ marginTop: 16 }}>
        Want a different goal? Remove this pin and pin again. Cheers reset, so choose well.
      </p>
    </div>
  );
}

function PinForm({
  anonKeyRef,
  ownerKey,
  onPinned,
}: {
  anonKeyRef: React.RefObject<string>;
  ownerKey: string | null;
  onPinned: (goal: Goal) => void;
}) {
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [deadline, setDeadline] = useState<string>("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const goalRef = useRef<HTMLTextAreaElement>(null);
  const categoryRef = useRef<HTMLFieldSetElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = "Add your name or handle.";
    if (goal.trim().length < 3) next.goal = "Say the goal plainly, at least 3 characters.";
    if (goal.trim().length > 160) next.goal = "Keep it to one goal, 160 characters max.";
    if (!category) next.category = "Pick the category it belongs to.";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      if (next.name) nameRef.current?.focus();
      else if (next.goal) goalRef.current?.focus();
      else categoryRef.current?.querySelector<HTMLElement>("button")?.focus();
      return;
    }
    setPending(true);
    setNotice(null);
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-anon-key": anonKeyRef.current,
          ...(ownerKey ? { "x-owner-key": ownerKey } : {}),
        },
        body: JSON.stringify({
          name: name.trim(),
          goal: goal.trim(),
          category,
          deadlineMonth: deadline ? Number(deadline) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice(json.error ?? "Your pin did not stick. Try again.");
        return;
      }
      onPinned(json.goal as Goal);
    } catch {
      setNotice("Your pin did not stick. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <h2>Pin your goal</h2>
      <p className="panel-sub">One goal for 2027. Your name on it, in public.</p>
      {notice && (
        <p className="form-notice" role="alert">
          {notice}
        </p>
      )}
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="pin-name">Your name or handle</label>
          <input
            id="pin-name"
            type="text"
            ref={nameRef}
            value={name}
            maxLength={40}
            placeholder="e.g. Adaeze"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "pin-name-error" : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {errors.name && (
            <p className="field-error" id="pin-name-error">
              {errors.name}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="pin-goal">
            Your one goal
            <span className="char-count">{goal.length}/160</span>
          </label>
          <textarea
            id="pin-goal"
            ref={goalRef}
            value={goal}
            maxLength={160}
            placeholder="e.g. Ship my first paid product and earn from it every month"
            aria-invalid={Boolean(errors.goal)}
            aria-describedby={errors.goal ? "pin-goal-error" : undefined}
            onChange={(e) => setGoal(e.target.value)}
          />
          {errors.goal && (
            <p className="field-error" id="pin-goal-error">
              {errors.goal}
            </p>
          )}
        </div>

        <fieldset
          className="field"
          ref={categoryRef}
          aria-describedby={errors.category ? "pin-category-error" : undefined}
        >
          <legend>Category</legend>
          <div className="category-grid">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className="category-chip"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
          {errors.category && (
            <p className="field-error" id="pin-category-error">
              {errors.category}
            </p>
          )}
        </fieldset>

        <div className="field">
          <label htmlFor="pin-deadline">Done by (optional)</label>
          <select id="pin-deadline" value={deadline} onChange={(e) => setDeadline(e.target.value)}>
            <option value="">Any time in 2027</option>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
                {m} 2027
              </option>
            ))}
          </select>
        </div>

        <button className="btn-primary pin-submit" type="submit" disabled={pending}>
          {pending ? "Pinning..." : "Pin it to the wall"}
        </button>
      </form>
    </>
  );
}
