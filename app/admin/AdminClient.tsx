"use client";

import type { Dispatch, FormEvent, ReactNode, SetStateAction } from "react";
import { useMemo, useState } from "react";

const SUPABASE_URL = "https://fotjydzlbfmyqkviywjo.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_OxbF0TcwrFz4eyHqueyPPQ_lgpgBxud";

type Session = {
  access_token: string;
  user: {
    email?: string;
  };
};

type CreatorApplication = {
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
  status: string | null;
  internal_notes?: string | null;
};

type BusinessRequest = {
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
  creators: CreatorApplication[];
  businesses: BusinessRequest[];
};

type ActiveView = "creators" | "businesses";
type SortMode = "newest" | "oldest" | "followers";

const statusOptions = ["new", "reviewed", "shortlisted", "contacted", "accepted", "rejected"] as const;
const statusFilters = ["all", ...statusOptions] as const;

export function AdminClient() {
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [data, setData] = useState<DashboardData>({ creators: [], businesses: [] });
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
    () => sortCreators(filterCreators(data.creators, query, statusFilter, facetFilter), sortMode),
    [data.creators, facetFilter, query, statusFilter, sortMode],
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
    () => filteredCreators.find((creator) => creator.id === selectedCreatorId) ?? filteredCreators[0] ?? null,
    [filteredCreators, selectedCreatorId],
  );
  const selectedBusiness = useMemo(
    () =>
      filteredBusinesses.find((business) => business.id === selectedBusinessId) ??
      filteredBusinesses[0] ??
      null,
    [filteredBusinesses, selectedBusinessId],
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
      const nextData = await loadDashboardData(nextSession.access_token);
      setSession(nextSession);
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

  if (!session) {
    return (
      <main className="min-h-screen bg-white text-[#121212]">
        <section className="mx-auto grid min-h-screen w-full max-w-[1180px] grid-cols-[0.9fr_1fr] items-center gap-16 px-8 py-10 max-[860px]:grid-cols-1 max-[620px]:px-5">
          <div>
            <img alt="Nº5 CLUB" className="h-auto w-[260px] max-w-full" src="/n5club-wordmark.png" />
            <p className="mt-14 text-xs font-bold uppercase tracking-[0.22em] text-[#b9a66d]">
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
            className="border border-[#e8e3da] bg-[#fbfaf7] p-8 max-[620px]:p-5"
            onSubmit={handleLogin}
          >
            <div className="grid grid-cols-2 border border-[#d8d2c7] bg-white p-1">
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
                type="password"
                value={password}
              />
            </label>
            {notice && <p className="mt-4 text-sm font-semibold text-[#3f7a4e]">{notice}</p>}
            {error && <p className="mt-4 text-sm font-semibold text-[#9b372b]">{error}</p>}
            <button
              className="mt-7 h-14 w-full rounded-none bg-[#121212] px-5 text-sm font-bold uppercase tracking-[0.16em] text-white disabled:opacity-60"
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

  return (
    <main className="min-h-screen bg-[#f7f5f0] text-[#121212]">
      <section className="mx-auto w-full max-w-[1540px] px-8 py-8 max-[720px]:px-4">
        <header className="flex items-start justify-between gap-6 border-b border-[#e8e3da] pb-7 max-[760px]:block">
          <div>
            <img alt="Nº5 CLUB" className="h-auto w-[180px]" src="/n5club-wordmark.png" />
            <p className="mt-7 text-xs font-bold uppercase tracking-[0.22em] text-[#b9a66d]">
              Dashboard
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] max-[620px]:text-3xl">
              Submitted forms
            </h1>
            <p className="mt-3 text-sm text-[#6f6f6f]">Signed in as {session.user.email}</p>
          </div>
          <div className="flex gap-3 max-[760px]:mt-6">
            <a
              className="inline-flex h-11 items-center border border-[#d8d2c7] px-5 text-sm font-semibold"
              href="/sales"
            >
              Sales panel
            </a>
            <button className="h-11 border border-[#d8d2c7] px-5 text-sm font-semibold" onClick={refresh}>
              Refresh
            </button>
            <button
              className="h-11 bg-[#121212] px-5 text-sm font-semibold text-white"
              onClick={() => setSession(null)}
            >
              Sign out
            </button>
          </div>
        </header>

        {error && <p className="mt-5 text-sm font-semibold text-[#9b372b]">{error}</p>}

        <div className="mt-7 grid grid-cols-4 gap-3 max-[840px]:grid-cols-2 max-[520px]:grid-cols-1">
          {stats.map(([label, value]) => (
            <div className="border border-[#e8e3da] bg-white p-5" key={label}>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#8a8171]">{label}</p>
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
            className="h-11 border border-[#d8d2c7] bg-white px-5 text-sm font-semibold"
            onClick={() =>
              exportCsv(
                activeView,
                activeView === "creators" ? filteredCreators : filteredBusinesses,
              )
            }
            type="button"
          >
            Export CSV
          </button>
        </div>

        <section className="mt-4 border border-[#e8e3da] bg-white p-4">
          <div className="grid grid-cols-[minmax(260px,1fr)_200px_220px_220px] gap-3 max-[1100px]:grid-cols-2 max-[700px]:grid-cols-1">
            <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#8a8171]">
              Search
              <input
                className="field-control rounded-none bg-white"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name, email, city, platform..."
                type="search"
                value={query}
              />
            </label>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#8a8171]">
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
            <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#8a8171]">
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
            <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#8a8171]">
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
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#8a8171]">
            {activeCount} result{activeCount === 1 ? "" : "s"}
          </p>
        </section>

        <section className="mt-4">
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
    </main>
  );
}

async function signIn(email: string, password: string): Promise<Session> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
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
  const response = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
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
  const [creators, businesses] = await Promise.all([
    fetchSupabase<CreatorApplication>("creator_applications", accessToken),
    fetchSupabase<BusinessRequest>("business_requests", accessToken),
  ]);
  const creatorsWithPhotos = await Promise.all(
    creators.map(async (creator) => {
      const insightPaths = getInsightFilePaths(creator);
      const rateCardPath = getRateCardPath(creator);

      return {
        ...creator,
        profile_photo_url: creator.profile_photo_path
          ? await createSignedStorageUrl("creator-uploads", creator.profile_photo_path, accessToken)
          : undefined,
        insight_file_urls: await Promise.all(
          insightPaths.map((path) => createSignedStorageUrl("creator-uploads", path, accessToken)),
        ).then((urls) => urls.filter(Boolean) as string[]),
        rate_card_url: rateCardPath
          ? await createSignedStorageUrl("creator-uploads", rateCardPath, accessToken)
          : undefined,
      };
    }),
  );

  return { creators: creatorsWithPhotos, businesses };
}

async function fetchSupabase<T>(table: string, accessToken: string): Promise<T[]> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/${table}?select=*&order=created_at.desc`,
    {
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Read failed: ${response.status} ${message}`);
  }

  return response.json();
}

async function updateSupabaseRow(
  table: "creator_applications" | "business_requests",
  id: string,
  accessToken: string,
  payload: Record<string, unknown>,
) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Update failed: ${response.status} ${message}`);
  }
}

async function createSignedStorageUrl(bucket: string, path: string, accessToken: string) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${bucket}/${encodedPath}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ expiresIn: 3600 }),
  });

  if (!response.ok) {
    return undefined;
  }

  const result = await response.json();
  const signedUrl = result.signedURL ?? result.signedUrl;
  if (!signedUrl) return undefined;

  if (signedUrl.startsWith("http")) return signedUrl;
  if (signedUrl.startsWith("/storage/v1/")) return `${SUPABASE_URL}${signedUrl}`;
  if (signedUrl.startsWith("/")) return `${SUPABASE_URL}/storage/v1${signedUrl}`;

  return `${SUPABASE_URL}/storage/v1/${signedUrl}`;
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

function exportCsv(view: ActiveView, rows: CreatorApplication[] | BusinessRequest[]) {
  const headers =
    view === "creators"
      ? [
          "Name",
          "Email",
          "Phone",
          "Date of birth",
          "Location",
          "Nationality",
          "Cultural Background",
          "Languages",
          "Types",
          "Interests",
          "Platforms",
          "Followers",
          "Audience",
          "Rates",
          "Status",
          "Internal notes",
          "Submitted",
        ]
      : [
          "Company",
          "Contact",
          "Email",
          "Phone",
          "Category",
          "Needs",
          "Budget",
          "Status",
          "Internal notes",
          "Submitted",
        ];
  const body =
    view === "creators"
      ? (rows as CreatorApplication[]).map((creator) => [
          getCreatorName(creator),
          creator.email ?? "",
          creator.phone ?? "",
          creator.date_of_birth ?? "",
          creator.location ?? "",
          creator.nationality ?? "",
          formatListForCsv(creator.cultural_background ?? null),
          formatListForCsv(creator.languages ?? null),
          formatListForCsv(creator.creator_types),
          formatListForCsv(creator.interests),
          formatListForCsv(creator.platforms),
          creator.followers?.instagram ?? "",
          formatInsightValue(creator.insights, "audience_gender"),
          formatRateCardDetails(creator),
          creator.status ?? "new",
          creator.internal_notes ?? "",
          creator.created_at,
        ])
      : (rows as BusinessRequest[]).map((business) => [
          business.company_name ?? "",
          business.contact_name ?? "",
          business.email ?? "",
          business.phone ?? "",
          formatListForCsv(business.category),
          formatListForCsv(business.needs),
          business.budget ?? "",
          business.status ?? "new",
          business.internal_notes ?? "",
          business.created_at,
        ]);
  const csv = [headers, ...body].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `n5club-${view}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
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
  if (creators.length === 0) {
    return <EmptyState label="No creator applications yet." />;
  }

  return (
    <div className="grid grid-cols-[420px_minmax(0,1fr)] gap-4 max-[1080px]:grid-cols-1">
      <div className="grid content-start gap-3">
        {creators.map((creator) => {
          const isSelected = selectedCreator?.id === creator.id;

          return (
            <button
              className={[
                "border bg-white p-4 text-left transition",
                isSelected ? "border-[#121212]" : "border-[#e8e3da] hover:border-[#b9a66d]",
              ].join(" ")}
              key={creator.id}
              onClick={() => onSelectCreator(creator.id)}
              type="button"
            >
              <div className="flex items-start gap-3">
                <CreatorAvatar creator={creator} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="truncate font-semibold">{getCreatorName(creator)}</p>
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
            </button>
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
    <article className="border border-[#e8e3da] bg-white">
      <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-6 border-b border-[#e8e3da] p-6 max-[760px]:grid-cols-1">
        <div>
          {creator.profile_photo_url ? (
            <a href={creator.profile_photo_url} rel="noreferrer" target="_blank">
              <img
                alt=""
                className="aspect-square w-full border border-[#e8e3da] object-cover"
                src={creator.profile_photo_url}
              />
            </a>
          ) : (
            <div className="grid aspect-square w-full place-items-center border border-[#e8e3da] bg-[#fbfaf7] text-sm font-bold text-[#6f6f6f]">
              NO PHOTO
            </div>
          )}
          <div className="mt-4">
            <Status label={creator.status || "new"} />
          </div>
          <label className="mt-4 grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#8a8171]">
            Status
            <select
              className="field-control rounded-none bg-white"
              disabled={isSaving}
              onChange={(event) => onUpdateCreator(creator.id, { status: event.target.value })}
              value={creator.status ?? "new"}
            >
              {statusOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#b9a66d]">
            Creator profile
          </p>
          <h2 className="mt-3 text-4xl font-semibold tracking-[-0.04em] max-[620px]:text-3xl">
            {getCreatorName(creator)}
          </h2>
          <p className="mt-3 text-sm text-[#6f6f6f]">Submitted {formatDate(creator.created_at)}</p>
          <div className="mt-6 grid grid-cols-2 gap-3 text-sm max-[620px]:grid-cols-1">
            <DetailField label="Email" value={creator.email || "-"} />
            <DetailField label="Phone" value={creator.phone || "-"} />
            <DetailField label="Date of birth" value={creator.date_of_birth || "-"} />
            <DetailField label="Location" value={creator.location || "-"} />
            <DetailField label="Nationality" value={creator.nationality || "-"} />
            <DetailField label="Cultural Background" value={formatList(creator.cultural_background ?? null)} />
            <DetailField label="Languages" value={formatList(creator.languages ?? null)} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-0 border-b border-[#e8e3da] max-[980px]:grid-cols-1">
        <DetailSection title="Socials">
          <p>{formatList(creator.platforms)}</p>
          <p className="mt-2 text-[#6f6f6f]">{formatHandles(creator.social_handles)}</p>
        </DetailSection>
        <DetailSection title="Insights">
          <InsightRows creator={creator} />
        </DetailSection>
        <DetailSection title="Files">
          <FileLinks
            insightUrls={creator.insight_file_urls ?? []}
            rateCardUrl={creator.rate_card_url}
          />
          <div className="mt-5">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-[#8a8171]">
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
      <div className="border-t border-[#e8e3da] p-6">
        <label className="grid gap-3 text-xs font-bold uppercase tracking-[0.18em] text-[#8a8171]">
          Internal notes
          <textarea
            className="min-h-32 border border-[#d8d2c7] bg-white p-4 text-sm font-normal normal-case tracking-normal text-[#121212] outline-none"
            onChange={(event) =>
              setNoteDrafts((current) => ({ ...current, [creator.id]: event.target.value }))
            }
            placeholder="Add private notes for the team..."
            value={noteValue}
          />
        </label>
        <button
          className="mt-4 h-11 bg-[#121212] px-5 text-sm font-semibold text-white disabled:opacity-50"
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
        className="h-16 w-16 shrink-0 border border-[#e8e3da] object-cover"
        src={creator.profile_photo_url}
      />
    );
  }

  return (
    <div className="grid h-16 w-16 shrink-0 place-items-center border border-[#e8e3da] bg-[#fbfaf7] text-xs font-bold text-[#6f6f6f]">
      NO
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-[#eee9df] bg-[#fbfaf7] p-2">
      <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#8a8171]">{label}</p>
      <p className="mt-1 truncate font-semibold">{value}</p>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-[#eee9df] bg-[#fbfaf7] p-4">
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a8171]">{label}</p>
      <p className="mt-2 break-words font-semibold">{value}</p>
    </div>
  );
}

function DetailSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="border-r border-[#e8e3da] p-6 last:border-r-0 max-[980px]:border-r-0 max-[980px]:border-b">
      <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[#8a8171]">{title}</h3>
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
        <div className="flex justify-between gap-4 border-b border-[#eee9df] pb-2 last:border-b-0" key={label}>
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
          <strong className="text-right">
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
        <span className="rounded-full border border-[#d8d2c7] px-3 py-1 text-xs font-semibold" key={value}>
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
                isSelected ? "border-[#121212]" : "border-[#e8e3da] hover:border-[#b9a66d]",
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
    <article className="border border-[#e8e3da] bg-white">
      <div className="border-b border-[#e8e3da] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#b9a66d]">
              Business request
            </p>
            <h2 className="mt-3 text-4xl font-semibold tracking-[-0.04em] max-[620px]:text-3xl">
              {business.company_name || "Unnamed"}
            </h2>
            <p className="mt-3 text-sm text-[#6f6f6f]">Submitted {formatDate(business.created_at)}</p>
          </div>
          <div className="min-w-[190px]">
            <Status label={business.status || "new"} />
            <label className="mt-4 grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#8a8171]">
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

      <div className="grid grid-cols-3 gap-0 border-b border-[#e8e3da] max-[980px]:grid-cols-1">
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

      <div className="border-t border-[#e8e3da] p-6">
        <label className="grid gap-3 text-xs font-bold uppercase tracking-[0.18em] text-[#8a8171]">
          Internal notes
          <textarea
            className="min-h-32 border border-[#d8d2c7] bg-white p-4 text-sm font-normal normal-case tracking-normal text-[#121212] outline-none"
            onChange={(event) =>
              setNoteDrafts((current) => ({ ...current, [business.id]: event.target.value }))
            }
            placeholder="Add private notes for the team..."
            value={noteValue}
          />
        </label>
        <button
          className="mt-4 h-11 bg-[#121212] px-5 text-sm font-semibold text-white disabled:opacity-50"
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
  if (normalized === "contacted") return "border-[#b9a66d] bg-[#f7f0dc] text-[#5d4a17]";
  if (normalized === "reviewed") return "border-[#d8d2c7] bg-[#fbfaf7] text-[#4b4335]";
  return "border-[#d8d2c7] bg-white text-[#4b4335]";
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
  const normalized = value.trim().toLowerCase().replace(/,/g, ".");
  const number = parseFloat(normalized.replace(/[^0-9.]/g, ""));
  if (Number.isNaN(number)) return 0;
  if (normalized.includes("m")) return number * 1_000_000;
  if (normalized.includes("k")) return number * 1_000;
  return number;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatHandles(handles: Record<string, string> | null) {
  if (!handles) return "-";
  const values = Object.values(handles).filter(Boolean);
  return values.length ? values.join(", ") : "-";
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
  return typeof value === "string" && value ? value : "-";
}

function FileLinks({
  insightUrls,
  rateCardUrl,
}: {
  insightUrls: string[];
  rateCardUrl?: string;
}) {
  if (!rateCardUrl && insightUrls.length === 0) return <>-</>;

  return (
    <div className="grid gap-1">
      {rateCardUrl && (
        <a className="font-semibold underline" href={rateCardUrl} rel="noreferrer" target="_blank">
          Rate card
        </a>
      )}
      {insightUrls.map((url, index) => (
        <a className="text-[#6f6f6f] underline" href={url} key={url} rel="noreferrer" target="_blank">
          Insight {index + 1}
        </a>
      ))}
    </div>
  );
}
