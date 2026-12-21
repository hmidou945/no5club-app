"use client";

import type { Dispatch, FormEvent, ReactNode, SetStateAction } from "react";
import { useMemo, useState } from "react";
import { CreatorApprovals } from "./CreatorApprovals";
import { useDesktopViewport } from "../components/useDesktopViewport";
import "./creator-directory.css";
import { CreatorFilters, matchesCreatorFilters, type CreatorFilterState } from "./CreatorFilters";
import { AdminPrivacyTools, adminAction } from "./AdminPrivacyTools";
import { MfaPanel, type PortalSession } from "../components/MfaPanel";
import { usePortalSession } from "../components/usePortalSession";
import { FOLLOWER_RANGES } from "../lib/follower-ranges";
import { MemberAccessContext, MemberFileButton } from "./MemberFiles";

const SUPABASE_URL = "/api/supabase";

type Session = PortalSession;

type CreatorApplication = {
  [key: string]: unknown;
  id: string;
  created_at: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  date_of_birth?: string | null;
  location: string | null;
  nationality?: string | null;
  cultural_background?: string[] | null;
  languages?: string[] | null;
  creator_types: string[] | null;
  interests: string[] | null;
  platforms: string[] | null;
  social_handles: Record<string, string> | null;
  followers: Record<string, string> | null;
  insights: Record<string, unknown> | null;
  collaboration_types: string[] | null;
  profile_photo_path?: string | null;
  profile_photo_url?: string;
  insight_file_paths?: string[] | null;
  insight_file_urls?: string[];
  rate_card_path?: string | null;
  rate_card_url?: string;
  advertiser_permit_expiry?: string | null;
  status: string | null;
  internal_notes?: string | null;
};

type BusinessRequest = {
  [key: string]: unknown;
  id: string;
  created_at: string;
  company_name: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  category: string[] | null;
  needs: string[] | null;
  budget: string | null;
  notes: string | null;
  status: string | null;
  internal_notes?: string | null;
};

type DashboardData = {
  operator: {email: string; role: "founder_admin" | "operations"} | null;
  tasks: Parameters<typeof AdminPrivacyTools>[0]["tasks"];
  operators: Parameters<typeof AdminPrivacyTools>[0]["operators"];
  audit: Parameters<typeof AdminPrivacyTools>[0]["logs"];
  creators: CreatorApplication[];
  businesses: BusinessRequest[];
};

type ActiveView = "creators" | "businesses";
type SortMode = "newest" | "oldest" | "followers";

const statusOptions = ["new", "reviewed", "shortlisted", "contacted", "accepted", "rejected"] as const;
const statusFilters = ["all", ...statusOptions] as const;
const creatorStatuses = ["new", "reviewed", "accepted", "rejected"] as const;
const creatorStatusTitles: Record<string, string> = {
  new: "New application", accepted: "Accepted", reviewed: "Reviewed",
  shortlisted: "Shortlisted", contacted: "Contacted", rejected: "Rejected",
};

export function AdminClient() {
  const desktop = useDesktopViewport();
  const [groups, setGroups] = useState<CreatorFilterState>({});
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [platformFilter, setPlatformFilter] = useState("");
  const [drawerClosed, setDrawerClosed] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const portal = usePortalSession("admin", completeMfa);
  const [session, setSession] = useState<Session | null>(null);
  const [data, setData] = useState<DashboardData>({ creators: [], businesses: [], operator: null, tasks: [], operators: [], audit: [] });
  const [mfaPending, setMfaPending] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>("creators");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof statusFilters)[number]>("all");
  const [facetFilter, setFacetFilter] = useState("all");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const filteredCreators = useMemo(
    () => sortCreators(filterCreators(data.creators, query, statusFilter, facetFilter).filter(creator =>
      matchesCreatorFilters(creator, groups, from, to) && (!desktop || !platformFilter || creator.platforms?.includes(platformFilter))
    ), sortMode),
    [data.creators, desktop, facetFilter, platformFilter, query, statusFilter, sortMode, groups, from, to],
  );
  const filteredBusinesses = useMemo(
    () => sortBusinesses(filterBusinesses(data.businesses, query, statusFilter, facetFilter), sortMode),
    [data.businesses, facetFilter, query, statusFilter, sortMode],
  );
  const facetOptions = useMemo(
    () =>
      activeView === "creators"
        ? getCreatorFacetOptions(data.creators)
        : getBusinessFacetOptions(data.businesses),
    [activeView, data.businesses, data.creators],
  );
  const selectedCreator = useMemo(
    () => data.creators.find((creator) => creator.id === selectedCreatorId) ?? null,
    [data.creators, selectedCreatorId],
  );
  const selectedBusiness = useMemo(
    () =>
      data.businesses.find((business) => business.id === selectedBusinessId) ??
      null,
    [data.businesses, selectedBusinessId],
  );
  const stats = useMemo(() => {
    const creators = data.creators.length;
    const businesses = data.businesses.length;
    const newCreators = data.creators.filter((item) => (item.status ?? "new") === "new").length;
    const withRateCards = data.creators.filter((item) => Boolean(getRateCardPath(item))).length;
    return [
      ["Creators", String(creators)],
      ["Businesses", String(businesses)],
      ["New", String(newCreators)],
      ["Rate cards", String(withRateCards)],
    ];
  }, [data]);

  const activeCount = activeView === "creators" ? filteredCreators.length : filteredBusinesses.length;

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setError("");
    setNotice("");

    try {
      if (authMode === "signup") {
        await signUp(email, password);
        setNotice(
          "Account created. Check the inbox for a confirmation email, then sign in.",
        );
        setAuthMode("login");
        setPassword("");
        setStatus("idle");
        return;
      }

      const nextSession = await signIn(email, password);
      setPassword("");
      if (nextSession.user.factors?.some(factor => factor.status === "verified")) {
        setSession(nextSession);
        setMfaPending(true);
        setStatus("idle");
        return;
      }
      const nextData = await loadDashboardData(nextSession.access_token);
      setSession(nextSession);
      await portal.save(nextSession);
      setData(nextData);
      setStatus("idle");
    } catch (loginError) {
      console.error(loginError);
      setError(
        authMode === "signup"
          ? "Creation impossible. Verifie l'email, le mot de passe et la configuration Supabase."
          : "Connexion impossible. Verifie l'email, le mot de passe et les droits admin.",
      );
      setStatus("error");
    }
  }

  async function refresh() {
    if (!session) return;
    setStatus("loading");
    setError("");
    try {
      setData(await loadDashboardData(session.access_token));
      setStatus("idle");
    } catch (refreshError) {
      console.error(refreshError);
      setError("Impossible de charger les formulaires soumis.");
      setStatus("error");
    }
  }

  async function updateCreator(id: string, patch: Partial<Pick<CreatorApplication, "status" | "internal_notes">>) {
    if (!session) return;
    const key = `creator-${id}`;
    setSavingKey(key);
    setError("");

    try {
      await updateSupabaseRow("creator_applications", id, session.access_token, patch);
      setData((current) => ({
        ...current,
        creators: current.creators.map((creator) =>
          creator.id === id ? { ...creator, ...patch } : creator,
        ),
      }));
    } catch (updateError) {
      console.error(updateError);
      setError("Impossible de mettre a jour cette candidature.");
    } finally {
      setSavingKey("");
    }
  }

  async function updateBusiness(id: string, patch: Partial<Pick<BusinessRequest, "status" | "internal_notes">>) {
    if (!session) return;
    const key = `business-${id}`;
    setSavingKey(key);
    setError("");

    try {
      await updateSupabaseRow("business_requests", id, session.access_token, patch);
      setData((current) => ({
        ...current,
        businesses: current.businesses.map((business) =>
          business.id === id ? { ...business, ...patch } : business,
        ),
      }));
    } catch (updateError) {
      console.error(updateError);
      setError("Impossible de mettre a jour cette demande business.");
    } finally {
      setSavingKey("");
    }
  }

  async function completeMfa(nextSession: PortalSession) {
    try {
      const nextData = await loadDashboardData(nextSession.access_token);
      await portal.save(nextSession);
      setSession(nextSession);
      setData(nextData);
      setMfaPending(false);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Verification failed."); }
  }

  if (session && mfaPending) return <main className="privacy-page"><h1>Verify admin login</h1><MfaPanel accessToken={session.access_token} onVerified={completeMfa} required /><button type="button" onClick={() => {setSession(null);setMfaPending(false);}}>Cancel</button>{error && <p role="alert">{error}</p>}</main>;

  if (!session) {
    return (
      <main className="panel-login min-h-screen text-[#282522]">
        <section className="mx-auto grid min-h-screen w-full max-w-[1180px] grid-cols-[0.9fr_1fr] items-center gap-16 px-8 py-10 max-[860px]:grid-cols-1 max-[620px]:px-5">
          <div>
            <img alt="Nº5 CLUB" className="h-auto w-[260px] max-w-full" src="/n5club-wordmark.png" />
            <p className="mt-14 text-xs font-bold uppercase tracking-[0.22em] text-[#776b65]">
              Admin portal
            </p>
            <h1 className="mt-5 max-w-[560px] text-6xl font-semibold leading-[0.95] tracking-[-0.05em] max-[620px]:text-4xl">
              Secure access for Nº5 CLUB operators.
            </h1>
            <p className="mt-6 max-w-[470px] text-lg leading-8 text-[#6f6f6f]">
              Create an approved operator account or sign in to review creator applications and business requests.
            </p>
          </div>

          <form
            className="border border-[#dedbd8] bg-[#faf9f8] p-8 max-[620px]:p-5"
            onSubmit={handleLogin}
          >
            <div className="grid grid-cols-2 border border-[#d6d2cf] bg-white p-1">
              <button
                className={authMode === "login" ? "auth-tab active" : "auth-tab"}
                onClick={() => {
                  setAuthMode("login");
                  setError("");
                  setNotice("");
                }}
                type="button"
              >
                Sign in
              </button>
              <button
                className={authMode === "signup" ? "auth-tab active" : "auth-tab"}
                onClick={() => {
                  setAuthMode("signup");
                  setError("");
                  setNotice("");
                }}
                type="button"
              >
                Create account
              </button>
            </div>
            <h2 className="mt-7 text-2xl font-semibold tracking-[-0.03em]">
              {authMode === "login" ? "Admin login" : "Create admin account"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#6f6f6f]">
              Only approved admin emails can access submitted forms after authentication.
            </p>
            <label className="mt-7 grid gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-[#6f6f6f]">
              Email
              <input
                className="field-control rounded-none bg-white"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@n5club.ae"
                name="email"
                autoComplete="username"
                type="email"
                value={email}
              />
            </label>
            {authMode === "signup" && (
              <p className="mt-3 text-xs leading-5 text-[#6f6f6f]">
                Use the professional Nº5 CLUB email address created for the admin account.
              </p>
            )}
            <label className="mt-5 grid gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-[#6f6f6f]">
              Password
              <input
                className="field-control rounded-none bg-white"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password"
                name="password"
                autoComplete={authMode === "signup" ? "new-password" : "current-password"}
                type="password"
                value={password}
              />
            </label>
            {authMode === "login" && <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={portal.remember} onChange={event => portal.setRemember(event.target.checked)} /> Remember me</label>}
            {notice && <p className="mt-4 text-sm font-semibold text-[#3f7a4e]">{notice}</p>}
            {error && <p className="mt-4 text-sm font-semibold text-[#9b372b]">{error}</p>}
            <button
              className="mt-7 h-14 w-full rounded-none bg-[#756963] px-5 text-sm font-bold uppercase tracking-[0.16em] text-white disabled:opacity-60"
              disabled={status === "loading"}
              type="submit"
            >
              {status === "loading"
                ? "Loading..."
                : authMode === "login"
                  ? "Sign in"
                  : "Create account"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  if (desktop) {
    const displayedCreator = drawerClosed ? null : selectedCreator;
    return (
      <MemberAccessContext.Provider value={session.access_token}>
        <main className="creator-directory">
          <aside className="creator-rail">
            <div className="creator-brand"><img alt="Nº5 CLUB" src="/n5club-wordmark.png" /><span>Admin panel</span></div>
            <nav aria-label="Administration">
              <button type="button" aria-current={activeView === "creators" ? "page" : undefined} onClick={() => {setActiveView("creators"); setFacetFilter("all"); setStatusFilter("all"); setQuery("");}}><DirectoryIcon name="people" />Creators</button>
              <button type="button" aria-current={activeView === "businesses" ? "page" : undefined} onClick={() => { setActiveView("businesses"); setFacetFilter("all"); setStatusFilter("all"); setQuery(""); setSortMode("newest"); }}>
                <DirectoryIcon name="business" />Businesses
              </button>
              <button type="button" onClick={() => document.getElementById("member-privacy-tools")?.scrollIntoView({behavior: "smooth"})}><DirectoryIcon name="privacy" />Export &amp; privacy</button>
              <a href="/sales"><DirectoryIcon name="sales" />Sales panel</a>
            </nav>
            <div className="creator-account">
              <span>{data.operator?.role === "founder_admin" ? "Founder / Admin" : "Operations"}</span>
              <small title={session.user.email}>{session.user.email}</small>
              <button type="button" onClick={async () => { await portal.clear(); setSession(null); }}>Sign out</button>
            </div>
          </aside>
          <section className="creator-workarea">
            {data.operator?.role==="founder_admin" && process.env.NEXT_PUBLIC_CREATOR_APPROVALS==="true" && <CreatorApprovals token={session.access_token} />}
            {error && <p role="alert" className="creator-error">{error}</p>}
            {activeView === "businesses" ? <section className="creator-list">
              <header className="creator-titlebar"><h1>Businesses <small>{data.businesses.length}</small></h1><button onClick={refresh}>Refresh</button></header>
              <div className="creator-filters"><input className="creator-search" type="search" aria-label="Search business requests" placeholder="Search submitted forms…" value={query} onChange={event => setQuery(event.target.value)} />
                <select aria-label="Business category" value={facetFilter} onChange={event => setFacetFilter(event.target.value)}><option value="all">All categories</option>{facetOptions.map(value => <option key={value}>{value}</option>)}</select>
                <select aria-label="Business status" value={statusFilter} onChange={event => setStatusFilter(event.target.value as typeof statusFilter)}>{statusFilters.map(value => <option key={value} value={value}>{creatorStatusTitles[value] || "All statuses"}</option>)}</select>
                <select aria-label="Sort requests" value={sortMode} onChange={event => setSortMode(event.target.value as SortMode)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>
              </div>
              <BusinessWorkspace businesses={filteredBusinesses} selectedBusiness={selectedBusiness} onSelectBusiness={setSelectedBusinessId} onUpdateBusiness={updateBusiness} savingKey={savingKey} noteDrafts={noteDrafts} setNoteDrafts={setNoteDrafts} />
            </section> : <div className={displayedCreator ? "creator-columns has-detail" : "creator-columns"}>
              <section className="creator-list" aria-label="Creator applications">
                <header className="creator-titlebar"><h1>Creators <small>{data.creators.length}</small></h1>
                  <button type="button" onClick={refresh} disabled={status === "loading"}><DirectoryIcon name="refresh" />{status === "loading" ? "Refreshing…" : "Refresh"}</button>
                </header>
                <div className="creator-statuses" aria-label="Filter by application status">
                  {(["all", "new", "accepted", "rejected"] as const).map(item => <button type="button" key={item} aria-pressed={statusFilter === item} onClick={() => setStatusFilter(item)}>
                    {item === "all" ? "All creators" : item === "new" ? "New applications" : creatorStatusTitles[item]}
                    <span>{item === "all" ? data.creators.length : data.creators.filter(c => (c.status || "new") === item).length}</span>
                  </button>)}
                </div>
                <div className="creator-filters">
                  <label className="creator-search"><DirectoryIcon name="search" /><input aria-label="Search creators" placeholder="Search name, handle or email…" value={query} type="search" onChange={e => setQuery(e.target.value)} /></label>
                  <select aria-label="Platform" value={platformFilter} onChange={e => setPlatformFilter(e.target.value)}>
                    <option value="">Platform</option>
                    {Array.from(new Set(data.creators.flatMap(c => c.platforms || []))).sort().map(item => <option key={item}>{item}</option>)}
                  </select>
                  <select aria-label="Filter status" value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)}>
                    <option value="all">Status</option>
                    {creatorStatuses.map(item => <option key={item} value={item}>{creatorStatusTitles[item]}</option>)}
                  </select>
                </div>
                <div className="creator-table-scroll">
                  <CreatorFilters profiles={data.creators} sensitive={data.operator?.role === "founder_admin"} filters={groups} onChange={setGroups} from={from} to={to} onFrom={setFrom} onTo={setTo} />
                  <table className="creator-table"><thead><tr>{["Creator","Category","IG followers","Location","Status","Applied"].map(title => <th scope="col" key={title}>{title}</th>)}</tr></thead>
                    <tbody>{filteredCreators.map(c => (
                      <tr key={c.id} data-active={displayedCreator?.id === c.id}>
                        <td><button type="button" className="creator-row-name" aria-pressed={displayedCreator?.id === c.id} onClick={() => {setSelectedCreatorId(c.id); setDrawerClosed(false);}}>
                          <CreatorDirectoryAvatar creator={c} />
                          <span><b>{getCreatorName(c)}</b><small>{creatorHandle(c)}</small></span>
                        </button></td>
                        <td>{c.creator_types?.length ? <span className="creator-category" title={c.creator_types.join(", ")}>{c.creator_types[0]}{c.creator_types.length > 1 && ` +${c.creator_types.length-1}`}</span> : "—"}</td>
                        <td>{c.followers?.instagram || "—"}</td><td>{c.location || "—"}</td>
                        <td><CreatorStatus value={c.status} /></td>
                        <td><time dateTime={c.created_at} title={formatDate(c.created_at)}>{new Date(c.created_at).toLocaleDateString("en-GB",{day:"numeric",month:"short"})}</time></td>
                      </tr>
                    ))}</tbody>
                  </table>
                  {!filteredCreators.length && <EmptyState label="No creators match this view." />}
                </div>
                <div className="creator-listfoot"><span>{activeCount} {activeCount === 1 ? "creator" : "creators"}</span>
                  <select aria-label="Sort creators" value={sortMode} onChange={e => setSortMode(e.target.value as SortMode)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="followers">Highest followers</option></select>
                </div>
              </section>
              {displayedCreator && <DesktopCreatorDetail key={displayedCreator.id} creator={displayedCreator} onClose={() => setDrawerClosed(true)}
                saving={savingKey === `creator-${displayedCreator.id}`} note={noteDrafts[displayedCreator.id] ?? displayedCreator.internal_notes ?? ""}
                onNote={text => setNoteDrafts(current => ({...current, [displayedCreator.id]: text}))} onUpdate={patch => updateCreator(displayedCreator.id, patch)} />}
            </div>
            }
            <AdminPrivacyTools token={session.access_token} role={data.operator?.role || "operations"} form={activeView === "creators" ? "creator" : "business"} member={activeView === "creators" ? displayedCreator : selectedBusiness} rows={activeView === "creators" ? filteredCreators : filteredBusinesses} tasks={data.tasks} operators={data.operators} logs={data.audit} onRefresh={refresh} onVerified={completeMfa} />
          </section>
        </main>
      </MemberAccessContext.Provider>
    );
  }

  return (
    <MemberAccessContext.Provider value={session.access_token}><main className="min-h-screen bg-[#f6f5f4] text-[#121212]">
      <section className="mx-auto w-full max-w-[1540px] px-8 py-8 max-[720px]:px-4">
        <header className="flex items-start justify-between gap-6 border-b border-[#dedbd8] pb-7 max-[760px]:block">
          <div>
            <img alt="Nº5 CLUB" className="h-auto w-[180px]" src="/n5club-wordmark.png" />
            <p className="mt-7 text-xs font-bold uppercase tracking-[0.22em] text-[#776b65]">
              Dashboard
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] max-[620px]:text-3xl">
              Submitted forms
            </h1>
            <p className="mt-3 text-sm text-[#6f6f6f]">Signed in as {session.user.email} · {data.operator?.role === "founder_admin" ? "Founder / Admin" : "Operations"}</p>
          </div>
          <div className="flex gap-3 max-[760px]:mt-6">
            <a
              className="inline-flex h-11 items-center border border-[#d6d2cf] px-5 text-sm font-semibold"
              href="/sales"
            >
              Sales panel
            </a>
            <button className="h-11 border border-[#d6d2cf] px-5 text-sm font-semibold" onClick={refresh}>
              Refresh
            </button>
            <button
              className="h-11 bg-[#756963] px-5 text-sm font-semibold text-white"
              onClick={async () => { await portal.clear(); setSession(null); }}
            >
              Sign out
            </button>
          </div>
        </header>

        {data.operator?.role==="founder_admin" && process.env.NEXT_PUBLIC_CREATOR_APPROVALS==="true" && <CreatorApprovals token={session.access_token} />}
        {error && <p className="mt-5 text-sm font-semibold text-[#9b372b]">{error}</p>}

        <div className="mt-7 grid grid-cols-4 gap-3 max-[840px]:grid-cols-2 max-[520px]:grid-cols-1">
          {stats.map(([label, value]) => (
            <div className="border border-[#dedbd8] bg-white p-5" key={label}>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">{label}</p>
              <p className="mt-3 text-4xl font-semibold tracking-[-0.04em]">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              className={activeView === "creators" ? "admin-tab active" : "admin-tab"}
              onClick={() => {
                setActiveView("creators");
                setSelectedCreatorId(null);
                setFacetFilter("all");
              }}
            >
              Creators
            </button>
            <button
              className={activeView === "businesses" ? "admin-tab active" : "admin-tab"}
              onClick={() => {
                setActiveView("businesses");
                setSortMode((current) => (current === "followers" ? "newest" : current));
                setFacetFilter("all");
              }}
            >
              Businesses
            </button>
          </div>
          <button
            className="h-11 border border-[#d6d2cf] bg-white px-5 text-sm font-semibold"
            onClick={() => document.getElementById("member-privacy-tools")?.scrollIntoView({behavior:"smooth"})}
            type="button"
          >
            Export and privacy
          </button>
        </div>

        <section className="mt-4 border border-[#dedbd8] bg-white p-4">
          <div className="grid grid-cols-[minmax(260px,1fr)_200px_220px_220px] gap-3 max-[1100px]:grid-cols-2 max-[700px]:grid-cols-1">
            <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
              Search
              <input
                className="field-control rounded-none bg-white"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name, email, city, platform..."
                type="search"
                value={query}
              />
            </label>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
              Status
              <select
                className="field-control rounded-none bg-white"
                onChange={(event) =>
                  setStatusFilter(event.target.value as (typeof statusFilters)[number])
                }
                value={statusFilter}
              >
                {statusFilters.map((item) => (
                  <option key={item} value={item}>
                    {item === "all" ? "All statuses" : item}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
              Segment
              <select
                className="field-control rounded-none bg-white"
                onChange={(event) => setFacetFilter(event.target.value)}
                value={facetFilter}
              >
                <option value="all">All segments</option>
                {facetOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
              Sort
              <select
                className="field-control rounded-none bg-white"
                onChange={(event) => setSortMode(event.target.value as SortMode)}
                value={sortMode}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                {activeView === "creators" && <option value="followers">Highest followers</option>}
              </select>
            </label>
          </div>
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
            {activeCount} result{activeCount === 1 ? "" : "s"}
          </p>
        </section>

        <section className="mt-4">
          {activeView === "creators" && <CreatorFilters profiles={data.creators} sensitive={data.operator?.role === "founder_admin"} filters={groups} onChange={setGroups} from={from} to={to} onFrom={setFrom} onTo={setTo} />}
          {activeView === "creators" && selectedCreator && <button onClick={() => setSelectedCreatorId(null)}>Close creator profile</button>}
          <AdminPrivacyTools token={session.access_token} role={data.operator?.role || "operations"} form={activeView === "creators" ? "creator" : "business"} member={activeView === "creators" ? selectedCreator : selectedBusiness} rows={activeView === "creators" ? filteredCreators : filteredBusinesses} tasks={data.tasks} operators={data.operators} logs={data.audit} onRefresh={refresh} onVerified={completeMfa} />
          {activeView === "creators" ? (
            <CreatorWorkspace
              creators={filteredCreators}
              noteDrafts={noteDrafts}
              onSelectCreator={setSelectedCreatorId}
              onUpdateCreator={updateCreator}
              savingKey={savingKey}
              selectedCreator={selectedCreator}
              setNoteDrafts={setNoteDrafts}
            />
          ) : (
            <BusinessWorkspace
              businesses={filteredBusinesses}
              noteDrafts={noteDrafts}
              onSelectBusiness={setSelectedBusinessId}
              onUpdateBusiness={updateBusiness}
              savingKey={savingKey}
              selectedBusiness={selectedBusiness}
              setNoteDrafts={setNoteDrafts}
            />
          )}
        </section>
      </section>
    </main></MemberAccessContext.Provider>
  );
}

async function signIn(email: string, password: string): Promise<Session> {
  const response = await fetch(`${SUPABASE_URL}/auth/token?grant_type=password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    throw new Error(`Login failed: ${response.status}`);
  }

  return response.json();
}

async function signUp(email: string, password: string) {
  const response = await fetch(`${SUPABASE_URL}/auth/signup`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      options: {
        emailRedirectTo:
          typeof window === "undefined" ? undefined : `${window.location.origin}/admin`,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Signup failed: ${response.status}`);
  }

  return response.json();
}

async function loadDashboardData(accessToken: string): Promise<DashboardData> {
  const response = await fetch("/api/member-admin/dashboard", { headers: { Authorization: `Bearer ${accessToken}` } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not load member data.");
  return result;
}

async function updateSupabaseRow(table: "creator_applications" | "business_requests", accessId: string, accessToken: string, payload: Record<string, unknown>) {
  await adminAction(accessToken, { action: "update", form: table === "creator_applications" ? "creator" : "business", id: accessId, patch: payload });
}

function filterCreators(
  creators: CreatorApplication[],
  query: string,
  statusFilter: (typeof statusFilters)[number],
  facetFilter: string,
) {
  const normalizedQuery = query.trim().toLowerCase();

  return creators.filter((creator) => {
    const status = creator.status ?? "new";
    if (statusFilter !== "all" && status !== statusFilter) return false;
    if (facetFilter !== "all" && !getCreatorFacetTokens(creator).includes(facetFilter)) return false;
    if (!normalizedQuery) return true;

    return [
      getCreatorName(creator),
      creator.email,
      creator.phone,
      creator.location,
      creator.nationality,
      ...(creator.cultural_background ?? []),
      ...(creator.languages ?? []),
      creator.internal_notes,
      ...(creator.creator_types ?? []),
      ...(creator.interests ?? []),
      ...(creator.collaboration_types ?? []),
      ...Object.values(creator.followers ?? {}),
      ...(creator.platforms ?? []),
      ...Object.values(creator.social_handles ?? {}),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery);
  });
}

function filterBusinesses(
  businesses: BusinessRequest[],
  query: string,
  statusFilter: (typeof statusFilters)[number],
  facetFilter: string,
) {
  const normalizedQuery = query.trim().toLowerCase();

  return businesses.filter((business) => {
    const status = business.status ?? "new";
    if (statusFilter !== "all" && status !== statusFilter) return false;
    if (facetFilter !== "all" && !getBusinessFacetTokens(business).includes(facetFilter)) return false;
    if (!normalizedQuery) return true;

    return [
      business.company_name,
      business.contact_name,
      business.email,
      business.phone,
      business.budget,
      business.notes,
      business.internal_notes,
      ...(business.category ?? []),
      ...(business.needs ?? []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery);
  });
}

function getCreatorFacetOptions(creators: CreatorApplication[]) {
  return Array.from(new Set(creators.flatMap(getCreatorFacetTokens))).sort();
}

function getBusinessFacetOptions(businesses: BusinessRequest[]) {
  return Array.from(new Set(businesses.flatMap(getBusinessFacetTokens))).sort();
}

function getCreatorFacetTokens(creator: CreatorApplication) {
  return [
    creator.location ? `Location: ${creator.location}` : "",
    creator.nationality ? `Nationality: ${creator.nationality}` : "",
    ...(creator.cultural_background ?? []).map((value) => `Cultural Background: ${value}`),
    ...(creator.languages ?? []).map((value) => `Language: ${value}`),
    ...(creator.creator_types ?? []).map((value) => `Type: ${value}`),
    ...(creator.interests ?? []).map((value) => `Interest: ${value}`),
    ...(creator.collaboration_types ?? []).map((value) => `Collab: ${value}`),
  ].filter(Boolean);
}

function getBusinessFacetTokens(business: BusinessRequest) {
  return [
    ...(business.category ?? []).map((value) => `Category: ${value}`),
    ...(business.needs ?? []).map((value) => `Need: ${value}`),
  ].filter(Boolean);
}

function sortCreators(creators: CreatorApplication[], sortMode: SortMode) {
  return [...creators].sort((first, second) => {
    if (sortMode === "oldest") {
      return new Date(first.created_at).getTime() - new Date(second.created_at).getTime();
    }
    if (sortMode === "followers") {
      return parseAudienceNumber(second.followers?.instagram) - parseAudienceNumber(first.followers?.instagram);
    }
    return new Date(second.created_at).getTime() - new Date(first.created_at).getTime();
  });
}

function sortBusinesses(businesses: BusinessRequest[], sortMode: SortMode) {
  return [...businesses].sort((first, second) => {
    if (sortMode === "oldest") {
      return new Date(first.created_at).getTime() - new Date(second.created_at).getTime();
    }
    return new Date(second.created_at).getTime() - new Date(first.created_at).getTime();
  });
}

function DirectoryIcon({ name }: { name: "people" | "business" | "privacy" | "sales" | "search" | "refresh" }) {
  const paths = {
    people: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 7 M21 21v-2a4 4 0 0 0-3-3.9",
    business: "M4 8h16v13H4z M8 8V4h8v4 M4 13h16 M10 13v2h4v-2",
    privacy: "M12 3l8 3v6c0 4-3 7-8 10-5-3-8-6-8-10V6z M9 12l2 2 4-5",
    sales: "M4 19V5 M4 19h16 M8 15l4-5 3 2 5-7",
    search: "M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    refresh: "M20 9a8 8 0 1 0 0 6 M20 3v6h-6",
  };
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

function creatorHandle(creator: CreatorApplication) {
  const handles = creator.social_handles ?? {};
  const platform = (creator.platforms ?? []).find(name => handles[name]);
  const handle = platform ? handles[platform] : Object.values(handles).find(Boolean);
  return handle ? `@${handle.replace(/^@/, "")}` : "";
}

function CreatorStatus({value}: {value: string | null}) {
  const status = value || "new";
  return <span className="creator-status" data-status={status}>{creatorStatusTitles[status] || status}</span>;
}

function CreatorDirectoryAvatar({ creator }: { creator: CreatorApplication }) {
  const initials = [creator.first_name, creator.last_name].map(name => name?.trim().charAt(0)).join("");
  return <span className="creator-avatar" aria-hidden="true">{creator.profile_photo_url
    ? <img src={creator.profile_photo_url} alt="" />
    : <span>{initials || "·"}</span>}</span>;
}

function DesktopCreatorDetail({creator, note, onNote, onUpdate, saving, onClose}: {
  creator: CreatorApplication;
  note: string;
  onNote: (value: string) => void;
  onUpdate: (patch: Partial<Pick<CreatorApplication, "status" | "internal_notes">>) => Promise<void>;
  saving: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"Overview" | "Documents" | "Notes">("Overview");
  return (
    <aside className="creator-inspector" aria-label="Creator profile">
      <header className="creator-inspector-head">
        <CreatorDirectoryAvatar creator={creator} />
        <div><h2>{getCreatorName(creator)}</h2><small>{creatorHandle(creator)}</small><CreatorStatus value={creator.status} /></div>
        <button type="button" aria-label="Close creator profile" onClick={onClose}>×</button>
      </header>
      <div className="creator-detail-tabs">{(["Overview","Documents","Notes"] as const).map(item => <button type="button" key={item} aria-pressed={item === tab} onClick={() => setTab(item)}>{item}</button>)}</div>
      <div className="creator-detail-body">
        {tab === "Overview" && <>
          <div className="creator-metrics"><div><strong>{creator.followers?.instagram || "—"}</strong><span>IG followers</span></div>
            <div><strong>{formatInsightValue(creator.insights, "engagement_rate")}</strong><span>Engagement</span></div></div>
          <dl className="creator-facts">
            <div><dt>Category</dt><dd>{formatList(creator.creator_types)}</dd></div>
            <div><dt>Location</dt><dd>{creator.location || "—"}</dd></div>
            <div><dt>Audience</dt><dd>{formatInsightValue(creator.insights, "audience_gender")}</dd></div>
            <div><dt>Languages</dt><dd>{formatList(creator.languages ?? null)}</dd></div>
            {creator.advertiser_permit_expiry && <div><dt>Permit expiry</dt><dd><time dateTime={creator.advertiser_permit_expiry}>{creator.advertiser_permit_expiry}</time></dd></div>}
            <div><dt>Applied</dt><dd>{formatDate(creator.created_at)}</dd></div>
          </dl>
          <details><summary>Contact &amp; profile</summary><dl className="creator-facts">
            <div><dt>Email</dt><dd>{creator.email || "—"}</dd></div>
            <div><dt>Phone</dt><dd>{creator.phone || "—"}</dd></div>
            {"date_of_birth" in creator && <div><dt>Date of birth</dt><dd>{creator.date_of_birth || "—"}</dd></div>}
            {"nationality" in creator && <div><dt>Nationality</dt><dd>{creator.nationality || "—"}</dd></div>}
            {"cultural_background" in creator && <div><dt>Cultural background</dt><dd>{formatList(creator.cultural_background ?? null)}</dd></div>}
          </dl></details>
          <details><summary>Socials &amp; insights</summary><CreatorSocials platforms={creator.platforms} handles={creator.social_handles} /><InsightRows creator={creator} /></details>
          <details><summary>Interests &amp; collaborations</summary><h3>Interests</h3><TagList values={creator.interests} /><h3>Collaboration preferences</h3><TagList values={creator.collaboration_types} /></details>
          <label className="creator-update">Application status<select disabled={saving} value={creator.status || "new"} onChange={e => onUpdate({status: e.target.value})}>
            {creator.status && !creatorStatuses.some(status => status === creator.status) && <option value={creator.status} disabled>{creatorStatusTitles[creator.status] || creator.status}</option>}
            {creatorStatuses.map(item => <option key={item} value={item}>{creatorStatusTitles[item]}</option>)}
          </select></label>
        </>}
        {tab === "Documents" && <>
          <h3>Uploaded files</h3>
          {creator.profile_photo_path && <MemberFileButton preview memberId={creator.id} path={creator.profile_photo_path}>Preview profile photo</MemberFileButton>}
          {getRateCardPath(creator) || getInsightFilePaths(creator).length ? <FileLinks creator={creator} /> : !creator.profile_photo_path && <p>No uploaded files.</p>}
          <h3>Indexed rates</h3><RateCardRows creator={creator} />
        </>}
        {tab === "Notes" && <><label className="creator-notes">Internal notes<textarea rows={6} value={note} placeholder="Add private notes for the team…" onChange={e => onNote(e.target.value)} /></label>
          <button type="button" className="creator-save" disabled={saving} onClick={() => onUpdate({internal_notes: note})}>{saving ? "Saving…" : "Save notes"}</button></>}
      </div>
    </aside>
  );
}

function CreatorWorkspace({
  creators,
  noteDrafts,
  onSelectCreator,
  onUpdateCreator,
  savingKey,
  selectedCreator,
  setNoteDrafts,
}: {
  creators: CreatorApplication[];
  noteDrafts: Record<string, string>;
  onSelectCreator: (id: string) => void;
  onUpdateCreator: (
    id: string,
    patch: Partial<Pick<CreatorApplication, "status" | "internal_notes">>,
  ) => Promise<void>;
  savingKey: string;
  selectedCreator: CreatorApplication | null;
  setNoteDrafts: Dispatch<SetStateAction<Record<string, string>>>;
}) {
  if (creators.length === 0 && !selectedCreator) {
    return <EmptyState label="No creator applications yet." />;
  }

  return (
    <div className="grid grid-cols-[420px_minmax(0,1fr)] gap-4 max-[1080px]:grid-cols-1">
      <div className="grid content-start gap-3">
        {creators.map((creator) => {
          const isSelected = selectedCreator?.id === creator.id;

          return (
            <article
              className={[
                "border bg-white p-4 text-left transition",
                isSelected ? "border-[#121212]" : "border-[#dedbd8] hover:border-[#776b65]",
              ].join(" ")}
              key={creator.id}
            >
              <div className="flex items-start gap-3">
                <CreatorAvatar creator={creator} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <button type="button" className="truncate text-left font-semibold" aria-pressed={isSelected} onClick={() => onSelectCreator(creator.id)}>{getCreatorName(creator)}</button>
                    <Status label={creator.status || "new"} />
                  </div>
                  <p className="mt-1 truncate text-sm text-[#6f6f6f]">
                    {formatList(creator.creator_types)}
                  </p>
                  <p className="mt-2 text-xs text-[#8a8a8a]">{formatDate(creator.created_at)}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <MiniMetric label="Followers" value={creator.followers?.instagram || "-"} />
                <MiniMetric label="Story" value={formatInsightValue(creator.insights, "avg_story_views")} />
                <MiniMetric label="Eng." value={formatInsightValue(creator.insights, "engagement_rate")} />
              </div>
            </article>
          );
        })}
      </div>

      {selectedCreator && (
        <CreatorDetail
          creator={selectedCreator}
          noteDrafts={noteDrafts}
          onUpdateCreator={onUpdateCreator}
          savingKey={savingKey}
          setNoteDrafts={setNoteDrafts}
        />
      )}
    </div>
  );
}

function CreatorDetail({
  creator,
  noteDrafts,
  onUpdateCreator,
  savingKey,
  setNoteDrafts,
}: {
  creator: CreatorApplication;
  noteDrafts: Record<string, string>;
  onUpdateCreator: (
    id: string,
    patch: Partial<Pick<CreatorApplication, "status" | "internal_notes">>,
  ) => Promise<void>;
  savingKey: string;
  setNoteDrafts: Dispatch<SetStateAction<Record<string, string>>>;
}) {
  const noteValue = noteDrafts[creator.id] ?? creator.internal_notes ?? "";
  const isSaving = savingKey === `creator-${creator.id}`;

  return (
    <article className="border border-[#dedbd8] bg-white">
      <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-6 border-b border-[#dedbd8] p-6 max-[760px]:grid-cols-1">
        <div>
          {creator.profile_photo_url ? (
            <MemberFileButton memberId={creator.id} path={creator.profile_photo_path || ""}>
              <img
                alt=""
                className="aspect-square w-full border border-[#dedbd8] object-cover"
                src={creator.profile_photo_url}
              />
            </MemberFileButton>
          ) : (
            <div className="grid aspect-square w-full place-items-center border border-[#dedbd8] bg-[#faf9f8] text-sm font-bold text-[#6f6f6f]">
              NO PHOTO
            </div>
          )}
          <div className="mt-4">
            <Status label={creator.status || "new"} />
          </div>
          <label className="mt-4 grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
            Status
            <select
              className="field-control rounded-none bg-white"
              disabled={isSaving}
              onChange={(event) => onUpdateCreator(creator.id, { status: event.target.value })}
              value={creator.status ?? "new"}
            >
              {creator.status && !creatorStatuses.some(status => status === creator.status) && <option disabled value={creator.status}>{creatorStatusTitles[creator.status] || creator.status}</option>}
              {creatorStatuses.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#776b65]">
            Creator profile
          </p>
          <h2 className="mt-3 text-4xl font-semibold tracking-[-0.04em] max-[620px]:text-3xl">
            {getCreatorName(creator)}
          </h2>
          <p className="mt-3 text-sm text-[#6f6f6f]">Submitted {formatDate(creator.created_at)}</p>
          <div className="mt-6 grid grid-cols-2 gap-3 text-sm max-[620px]:grid-cols-1">
            <DetailField label="Email" value={creator.email || "-"} />
            <DetailField label="Phone" value={creator.phone || "-"} />
            {"date_of_birth" in creator && <DetailField label="Date of birth" value={creator.date_of_birth || "-"} />}
            <DetailField label="Location" value={creator.location || "-"} />
            {"nationality" in creator && <DetailField label="Nationality" value={creator.nationality || "-"} />}
            {"cultural_background" in creator && <DetailField label="Cultural Background" value={formatList(creator.cultural_background ?? null)} />}
            <DetailField label="Languages" value={formatList(creator.languages ?? null)} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-0 border-b border-[#dedbd8] max-[980px]:grid-cols-1">
        <DetailSection title="Socials">
          <CreatorSocials platforms={creator.platforms} handles={creator.social_handles} />
        </DetailSection>
        <DetailSection title="Insights">
          <InsightRows creator={creator} />
        </DetailSection>
        <DetailSection title="Files">
          <FileLinks creator={creator} />
          <div className="mt-5">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
              Indexed rates
            </p>
            <RateCardRows creator={creator} />
          </div>
        </DetailSection>
      </div>

      <div className="grid grid-cols-2 gap-0 max-[980px]:grid-cols-1">
        <DetailSection title="Interests">
          <TagList values={creator.interests} />
        </DetailSection>
        <DetailSection title="Collaboration preferences">
          <TagList values={creator.collaboration_types} />
        </DetailSection>
      </div>
      <div className="border-t border-[#dedbd8] p-6">
        <label className="grid gap-3 text-xs font-bold uppercase tracking-[0.18em] text-[#716b67]">
          Internal notes
          <textarea
            className="min-h-32 border border-[#d6d2cf] bg-white p-4 text-sm font-normal normal-case tracking-normal text-[#121212] outline-none"
            onChange={(event) =>
              setNoteDrafts((current) => ({ ...current, [creator.id]: event.target.value }))
            }
            placeholder="Add private notes for the team..."
            value={noteValue}
          />
        </label>
        <button
          className="mt-4 h-11 bg-[#756963] px-5 text-sm font-semibold text-white disabled:opacity-50"
          disabled={isSaving}
          onClick={() => onUpdateCreator(creator.id, { internal_notes: noteValue })}
          type="button"
        >
          {isSaving ? "Saving..." : "Save notes"}
        </button>
      </div>
    </article>
  );
}

function CreatorAvatar({ creator }: { creator: CreatorApplication }) {
  if (creator.profile_photo_url) {
    return (
      <img
        alt=""
        className="h-16 w-16 shrink-0 border border-[#dedbd8] object-cover"
        src={creator.profile_photo_url}
      />
    );
  }

  return (
    <div className="grid h-16 w-16 shrink-0 place-items-center border border-[#dedbd8] bg-[#faf9f8] text-xs font-bold text-[#6f6f6f]">
      NO
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-[#eee9df] bg-[#faf9f8] p-2">
      <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#716b67]">{label}</p>
      <p className="mt-1 truncate font-semibold">{value}</p>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-[#eee9df] bg-[#faf9f8] p-4">
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#716b67]">{label}</p>
      <p className="mt-2 break-words font-semibold">{value}</p>
    </div>
  );
}

function DetailSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="border-r border-[#dedbd8] p-6 last:border-r-0 max-[980px]:border-r-0 max-[980px]:border-b">
      <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[#716b67]">{title}</h3>
      <div className="mt-4 text-sm leading-6">{children}</div>
    </section>
  );
}

function InsightRows({ creator }: { creator: CreatorApplication }) {
  const rows = [
    ["Followers", creator.followers?.instagram || "-"],
    ["Avg. story views", formatInsightValue(creator.insights, "avg_story_views")],
    ["Avg. reel views", formatInsightValue(creator.insights, "avg_reel_views")],
    ["Engagement", formatInsightValue(creator.insights, "engagement_rate")],
    ["Audience", formatInsightValue(creator.insights, "audience_gender")],
  ];

  return (
    <div className="grid gap-2">
      {rows.map(([label, value]) => (
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 border-b border-[#dedbd8] pb-2 last:border-b-0" key={label}>
          <span className="text-[#6f6f6f]">{label}</span>
          <strong className="text-right">{value}</strong>
        </div>
      ))}
    </div>
  );
}

function RateCardRows({ creator }: { creator: CreatorApplication }) {
  const rateCard = getRateCardDetails(creator);
  if (!rateCard) return <p className="text-[#6f6f6f]">No indexed rates yet.</p>;

  const currency = rateCard.currency || "";
  const rows = [
    ["Story", rateCard.instagram_story],
    ["Reel", rateCard.instagram_reel],
    ["Post", rateCard.instagram_post],
    ["Package", rateCard.package_rate],
    ["Notes", rateCard.notes],
  ].filter(([, value]) => Boolean(value));

  if (rows.length === 0) return <p className="text-[#6f6f6f]">No indexed rates yet.</p>;

  return (
    <div className="grid gap-2">
      {rows.map(([label, value]) => (
        <div className="flex justify-between gap-4 border-b border-[#eee9df] pb-2 last:border-b-0" key={label}>
          <span className="text-[#6f6f6f]">{label}</span>
          <strong className="min-w-0 whitespace-pre-wrap break-words text-right">
            {label === "Notes" || !currency ? value : `${currency} ${value}`}
          </strong>
        </div>
      ))}
    </div>
  );
}

function TagList({ values }: { values: string[] | null }) {
  if (!values?.length) return <>-</>;

  return (
    <div className="flex flex-wrap gap-2">
      {values.map((value) => (
        <span className="rounded-full border border-[#d6d2cf] px-3 py-1 text-xs font-semibold" key={value}>
          {value}
        </span>
      ))}
    </div>
  );
}

function BusinessWorkspace({
  businesses,
  noteDrafts,
  onSelectBusiness,
  onUpdateBusiness,
  savingKey,
  selectedBusiness,
  setNoteDrafts,
}: {
  businesses: BusinessRequest[];
  noteDrafts: Record<string, string>;
  onSelectBusiness: (id: string) => void;
  onUpdateBusiness: (
    id: string,
    patch: Partial<Pick<BusinessRequest, "status" | "internal_notes">>,
  ) => Promise<void>;
  savingKey: string;
  selectedBusiness: BusinessRequest | null;
  setNoteDrafts: Dispatch<SetStateAction<Record<string, string>>>;
}) {
  if (businesses.length === 0) {
    return <EmptyState label="No business requests yet." />;
  }

  return (
    <div className="grid grid-cols-[420px_minmax(0,1fr)] gap-4 max-[1080px]:grid-cols-1">
      <div className="grid content-start gap-3">
        {businesses.map((business) => {
          const isSelected = selectedBusiness?.id === business.id;

          return (
            <button
              className={[
                "border bg-white p-4 text-left transition",
                isSelected ? "border-[#121212]" : "border-[#dedbd8] hover:border-[#776b65]",
              ].join(" ")}
              key={business.id}
              onClick={() => onSelectBusiness(business.id)}
              type="button"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{business.company_name || "Unnamed"}</p>
                  <p className="mt-1 truncate text-sm text-[#6f6f6f]">
                    {business.contact_name || business.email || "-"}
                  </p>
                  <p className="mt-2 text-xs text-[#8a8a8a]">{formatDate(business.created_at)}</p>
                </div>
                <Status label={business.status || "new"} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <MiniMetric label="Category" value={formatList(business.category)} />
                <MiniMetric label="Needs" value={formatList(business.needs)} />
                <MiniMetric label="Budget" value={business.budget || "-"} />
              </div>
            </button>
          );
        })}
      </div>

      {selectedBusiness && (
        <BusinessDetail
          business={selectedBusiness}
          noteDrafts={noteDrafts}
          onUpdateBusiness={onUpdateBusiness}
          savingKey={savingKey}
          setNoteDrafts={setNoteDrafts}
        />
      )}
    </div>
  );
}

function BusinessDetail({
  business,
  noteDrafts,
  onUpdateBusiness,
  savingKey,
  setNoteDrafts,
}: {
  business: BusinessRequest;
  noteDrafts: Record<string, string>;
  onUpdateBusiness: (
    id: string,
    patch: Partial<Pick<BusinessRequest, "status" | "internal_notes">>,
  ) => Promise<void>;
  savingKey: string;
  setNoteDrafts: Dispatch<SetStateAction<Record<string, string>>>;
}) {
  const noteValue = noteDrafts[business.id] ?? business.internal_notes ?? "";
  const isSaving = savingKey === `business-${business.id}`;

  return (
    <article className="border border-[#dedbd8] bg-white">
      <div className="border-b border-[#dedbd8] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#776b65]">
              Business request
            </p>
            <h2 className="mt-3 text-4xl font-semibold tracking-[-0.04em] max-[620px]:text-3xl">
              {business.company_name || "Unnamed"}
            </h2>
            <p className="mt-3 text-sm text-[#6f6f6f]">Submitted {formatDate(business.created_at)}</p>
          </div>
          <div className="min-w-[190px]">
            <Status label={business.status || "new"} />
            <label className="mt-4 grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
              Status
              <select
                className="field-control rounded-none bg-white"
                disabled={isSaving}
                onChange={(event) => onUpdateBusiness(business.id, { status: event.target.value })}
                value={business.status ?? "new"}
              >
                {statusOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3 text-sm max-[900px]:grid-cols-1">
          <DetailField label="Contact" value={business.contact_name || "-"} />
          <DetailField label="Email" value={business.email || "-"} />
          <DetailField label="Phone" value={business.phone || "-"} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-0 border-b border-[#dedbd8] max-[980px]:grid-cols-1">
        <DetailSection title="Category">
          <TagList values={business.category} />
        </DetailSection>
        <DetailSection title="Needs">
          <TagList values={business.needs} />
        </DetailSection>
        <DetailSection title="Budget">
          <p>{business.budget || "-"}</p>
        </DetailSection>
      </div>

      <DetailSection title="Campaign notes">
        <p className="whitespace-pre-wrap text-[#6f6f6f]">{business.notes || "-"}</p>
      </DetailSection>

      <div className="border-t border-[#dedbd8] p-6">
        <label className="grid gap-3 text-xs font-bold uppercase tracking-[0.18em] text-[#716b67]">
          Internal notes
          <textarea
            className="min-h-32 border border-[#d6d2cf] bg-white p-4 text-sm font-normal normal-case tracking-normal text-[#121212] outline-none"
            onChange={(event) =>
              setNoteDrafts((current) => ({ ...current, [business.id]: event.target.value }))
            }
            placeholder="Add private notes for the team..."
            value={noteValue}
          />
        </label>
        <button
          className="mt-4 h-11 bg-[#756963] px-5 text-sm font-semibold text-white disabled:opacity-50"
          disabled={isSaving}
          onClick={() => onUpdateBusiness(business.id, { internal_notes: noteValue })}
          type="button"
        >
          {isSaving ? "Saving..." : "Save notes"}
        </button>
      </div>
    </article>
  );
}

function EmptyState({ label }: { label: string }) {
  return <div className="p-8 text-sm text-[#6f6f6f]">{label}</div>;
}

function Status({ label }: { label: string }) {
  return (
    <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.08em] ${getStatusClass(label)}`}>
      {label}
    </span>
  );
}

function getStatusClass(label: string) {
  const normalized = label.toLowerCase();
  if (normalized === "shortlisted") return "border-[#121212] bg-[#121212] text-white";
  if (normalized === "contacted") return "border-[#776b65] bg-[#f7f0dc] text-[#5d4a17]";
  if (normalized === "reviewed") return "border-[#d6d2cf] bg-[#faf9f8] text-[#4b4335]";
  return "border-[#d6d2cf] bg-white text-[#4b4335]";
}

function formatList(value: string[] | null) {
  return value?.length ? value.join(", ") : "-";
}

function formatListForCsv(value: string[] | null) {
  return value?.length ? value.join(" / ") : "";
}

function escapeCsvCell(value: string) {
  const escaped = value.replaceAll('"', '""');
  return /[",\n]/.test(escaped) ? `"${escaped}"` : escaped;
}

function getCreatorName(creator: CreatorApplication) {
  return [creator.first_name, creator.last_name].filter(Boolean).join(" ") || "Unnamed";
}

function parseAudienceNumber(value?: string) {
  if (!value) return 0;
  const rangeStart = FOLLOWER_RANGES.get(value);
  if (rangeStart !== undefined) return rangeStart;
  if (value === "Under 1,000") return 0;
  const previousRangeStart = value.match(/^([0-9,]+)(?:–[0-9,]+|\+)$/)?.[1];
  if (previousRangeStart) return Number(previousRangeStart.replaceAll(",", ""));
  const normalized = value.trim().toLowerCase().replace(/,/g, ".");
  const number = parseFloat(normalized.replace(/[^0-9.]/g, ""));
  if (Number.isNaN(number)) return 0;
  if (normalized.includes("m")) return number * 1_000_000;
  if (normalized.includes("k")) return number * 1_000;
  return number;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function CreatorSocials({
  platforms,
  handles,
}: {
  platforms: string[] | null;
  handles: Record<string, string> | null;
}) {
  const socialPlatforms = new Set([
    ...(platforms ?? []),
    ...Object.keys(handles ?? {}).filter((platform) => handles?.[platform]),
  ]);
  if (!socialPlatforms.size) return <p>-</p>;

  return (
    <dl className="grid gap-2">
      {Array.from(socialPlatforms, (platform) => (
        <div key={platform}>
          <dt className="inline font-semibold">{platform}:</dt>{" "}
          <dd className="inline break-words text-[#6f6f6f]">{handles?.[platform] || "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

function getInsightFilePaths(creator: CreatorApplication) {
  if (creator.insight_file_paths?.length) return creator.insight_file_paths;
  const fallback = creator.insights?.insight_file_paths;
  return Array.isArray(fallback) ? fallback.filter((path): path is string => typeof path === "string") : [];
}

function getRateCardPath(creator: CreatorApplication) {
  if (creator.rate_card_path) return creator.rate_card_path;
  const fallback = creator.insights?.rate_card_path;
  return typeof fallback === "string" ? fallback : undefined;
}

function getRateCardDetails(creator: CreatorApplication) {
  const value = creator.insights?.rate_card;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, string>;
}

function formatRateCardDetails(creator: CreatorApplication) {
  const rateCard = getRateCardDetails(creator);
  if (!rateCard) return "";
  const currency = rateCard.currency || "";
  return [
    rateCard.instagram_story ? `Story ${currency} ${rateCard.instagram_story}`.trim() : "",
    rateCard.instagram_reel ? `Reel ${currency} ${rateCard.instagram_reel}`.trim() : "",
    rateCard.instagram_post ? `Post ${currency} ${rateCard.instagram_post}`.trim() : "",
    rateCard.package_rate ? `Package ${currency} ${rateCard.package_rate}`.trim() : "",
    rateCard.notes ? `Notes: ${rateCard.notes}` : "",
  ].filter(Boolean).join(" / ");
}

function formatInsightValue(insights: Record<string, unknown> | null, key: string) {
  const value = insights?.[key];
  if (key === "audience_gender" && value && typeof value === "object" && !Array.isArray(value)) {
    const audience = value as Record<string, unknown>;
    const female = typeof audience.female === "string" ? audience.female : "";
    const male = typeof audience.male === "string" ? audience.male : "";
    return [
      female ? `Female ${female}%` : "",
      male ? `Male ${male}%` : "",
    ].filter(Boolean).join(", ") || "-";
  }
  if (typeof value !== "string" || !value.trim()) return "-";
  if (key === "engagement_rate") return `${value.trim().replace(/\s*%$/, "")}%`;
  if (key === "avg_reel_views") return value.trim().replace(/\s*k$/i, "K");
  return value;
}

function FileLinks({ creator }: { creator: CreatorApplication }) {
  const insights = getInsightFilePaths(creator);
  const rateCard = getRateCardPath(creator);
  if (!rateCard && insights.length === 0) return <>-</>;
  return <div className="grid gap-2">
    {rateCard && <MemberFileButton preview memberId={creator.id} path={rateCard}>Preview rate card</MemberFileButton>}
    {insights.map((path,index) => <MemberFileButton preview key={path} memberId={creator.id} path={path}>Preview insight {index+1}</MemberFileButton>)}
  </div>;
}
