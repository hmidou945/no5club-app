"use client";

import { FormEvent, useMemo, useState } from "react";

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
  location: string | null;
  nationality?: string | null;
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
};

type DashboardData = {
  creators: CreatorApplication[];
  businesses: BusinessRequest[];
};

export function AdminClient() {
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [data, setData] = useState<DashboardData>({ creators: [], businesses: [] });
  const [activeView, setActiveView] = useState<"creators" | "businesses">("creators");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const stats = useMemo(() => {
    const creators = data.creators.length;
    const businesses = data.businesses.length;
    const newCreators = data.creators.filter((item) => (item.status ?? "new") === "new").length;
    return [
      ["Creators", String(creators)],
      ["Businesses", String(businesses)],
      ["New", String(newCreators)],
      ["Total", String(creators + businesses)],
    ];
  }, [data]);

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
    <main className="min-h-screen bg-white text-[#121212]">
      <section className="mx-auto w-full max-w-[1440px] px-8 py-8 max-[720px]:px-4">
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
            <div className="border border-[#e8e3da] bg-[#fbfaf7] p-5" key={label}>
              <p className="text-sm text-[#6f6f6f]">{label}</p>
              <p className="mt-3 text-4xl font-semibold tracking-[-0.04em]">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex gap-2">
          <button
            className={activeView === "creators" ? "admin-tab active" : "admin-tab"}
            onClick={() => setActiveView("creators")}
          >
            Creators
          </button>
          <button
            className={activeView === "businesses" ? "admin-tab active" : "admin-tab"}
            onClick={() => setActiveView("businesses")}
          >
            Businesses
          </button>
        </div>

        <section className="mt-4 border border-[#e8e3da] bg-[#fbfaf7]">
          {activeView === "creators" ? (
            <CreatorTable creators={data.creators} />
          ) : (
            <BusinessTable businesses={data.businesses} />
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

function CreatorTable({ creators }: { creators: CreatorApplication[] }) {
  if (creators.length === 0) {
    return <EmptyState label="No creator applications yet." />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1180px] border-collapse text-sm">
        <thead className="text-left text-[#6f6f6f]">
          <tr>
            <th className="px-5 py-4 font-semibold">Creator</th>
            <th className="px-5 py-4 font-semibold">Contact</th>
            <th className="px-5 py-4 font-semibold">Socials</th>
            <th className="px-5 py-4 font-semibold">Insights</th>
            <th className="px-5 py-4 font-semibold">Preferences</th>
            <th className="px-5 py-4 font-semibold">Files</th>
            <th className="px-5 py-4 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {creators.map((creator) => (
            <tr className="border-t border-[#e8e3da]" key={creator.id}>
              <td className="px-5 py-5 align-top">
                <div className="flex items-start gap-3">
                  {creator.profile_photo_url ? (
                    <a
                      href={creator.profile_photo_url}
                      rel="noreferrer"
                      target="_blank"
                      title="Open profile photo"
                    >
                      <img
                        alt=""
                        className="h-14 w-14 border border-[#e8e3da] object-cover"
                        src={creator.profile_photo_url}
                      />
                    </a>
                  ) : (
                    <div className="grid h-14 w-14 place-items-center border border-[#e8e3da] bg-white text-xs font-bold text-[#6f6f6f]">
                      NO
                    </div>
                  )}
                  <div>
                    <p className="font-semibold">
                      {[creator.first_name, creator.last_name].filter(Boolean).join(" ") || "Unnamed"}
                    </p>
                    <p className="mt-1 text-[#6f6f6f]">{formatList(creator.creator_types)}</p>
                    <p className="mt-2 text-xs text-[#8a8a8a]">{formatDate(creator.created_at)}</p>
                  </div>
                </div>
              </td>
              <td className="px-5 py-5 align-top">
                <p>{creator.email || "-"}</p>
                <p className="mt-1 text-[#6f6f6f]">{creator.phone || "-"}</p>
                <p className="mt-1 text-[#6f6f6f]">{creator.location || "-"}</p>
                <p className="mt-1 text-[#6f6f6f]">{creator.nationality || "-"}</p>
              </td>
              <td className="px-5 py-5 align-top">
                <p>{formatList(creator.platforms)}</p>
                <p className="mt-1 text-[#6f6f6f]">{formatHandles(creator.social_handles)}</p>
              </td>
              <td className="px-5 py-5 align-top">
                <p>Followers: {creator.followers?.instagram || "-"}</p>
                <p className="mt-1 text-[#6f6f6f]">
                  Story: {formatInsightValue(creator.insights, "avg_story_views")}
                </p>
                <p className="mt-1 text-[#6f6f6f]">
                  Reel: {formatInsightValue(creator.insights, "avg_reel_views")}
                </p>
                <p className="mt-1 text-[#6f6f6f]">
                  Engagement: {formatInsightValue(creator.insights, "engagement_rate")}
                </p>
                <p className="mt-1 text-[#6f6f6f]">
                  Audience: {formatInsightValue(creator.insights, "audience_gender")}
                </p>
              </td>
              <td className="px-5 py-5 align-top">
                <p>{formatList(creator.interests)}</p>
                <p className="mt-2 text-[#6f6f6f]">{formatList(creator.collaboration_types)}</p>
              </td>
              <td className="px-5 py-5 align-top">
                <FileLinks
                  insightUrls={creator.insight_file_urls ?? []}
                  rateCardUrl={creator.rate_card_url}
                />
              </td>
              <td className="px-5 py-5 align-top">
                <Status label={creator.status || "new"} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BusinessTable({ businesses }: { businesses: BusinessRequest[] }) {
  if (businesses.length === 0) {
    return <EmptyState label="No business requests yet." />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] border-collapse text-sm">
        <thead className="text-left text-[#6f6f6f]">
          <tr>
            <th className="px-5 py-4 font-semibold">Business</th>
            <th className="px-5 py-4 font-semibold">Contact</th>
            <th className="px-5 py-4 font-semibold">Category</th>
            <th className="px-5 py-4 font-semibold">Needs</th>
            <th className="px-5 py-4 font-semibold">Budget</th>
            <th className="px-5 py-4 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {businesses.map((business) => (
            <tr className="border-t border-[#e8e3da]" key={business.id}>
              <td className="px-5 py-5 align-top">
                <p className="font-semibold">{business.company_name || "Unnamed"}</p>
                <p className="mt-2 text-xs text-[#8a8a8a]">{formatDate(business.created_at)}</p>
              </td>
              <td className="px-5 py-5 align-top">
                <p>{business.contact_name || "-"}</p>
                <p className="mt-1 text-[#6f6f6f]">{business.email || "-"}</p>
                <p className="mt-1 text-[#6f6f6f]">{business.phone || "-"}</p>
              </td>
              <td className="px-5 py-5 align-top">{formatList(business.category)}</td>
              <td className="px-5 py-5 align-top">{formatList(business.needs)}</td>
              <td className="px-5 py-5 align-top">{business.budget || "-"}</td>
              <td className="px-5 py-5 align-top">
                <Status label={business.status || "new"} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return <div className="p-8 text-sm text-[#6f6f6f]">{label}</div>;
}

function Status({ label }: { label: string }) {
  return (
    <span className="inline-flex rounded-full border border-[#d8d2c7] bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.08em] text-[#4b4335]">
      {label}
    </span>
  );
}

function formatList(value: string[] | null) {
  return value?.length ? value.join(", ") : "-";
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

function formatInsightValue(insights: Record<string, unknown> | null, key: string) {
  const value = insights?.[key];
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
