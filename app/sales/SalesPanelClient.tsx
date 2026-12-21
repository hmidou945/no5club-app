"use client";

import type { FormEvent, ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { MfaPanel, type PortalSession } from "../components/MfaPanel";
import { usePortalSession } from "../components/usePortalSession";
import { useDesktopViewport } from "../components/useDesktopViewport";
import "./leads.css";

const SUPABASE_URL = "/api/supabase";

type Session = PortalSession;

type SalesRole = "founder_admin" | "sales_manager" | "sales_representative";
type ReminderStatus = "open" | "completed" | "cancelled";

type SalesProfile = {
  id: string;
  auth_user_id: string | null;
  email: string;
  full_name: string;
  initials: string | null;
  avatar_url: string | null;
  role: SalesRole;
  can_reassign_leads: boolean;
  active: boolean;
  created_at: string;
  updated_at: string;
};

type SalesLead = {
  id: string;
  business_name: string;
  category: LeadCategory;
  status: LeadStatus;
  priority: LeadPriority;
  location: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  contact_name: string | null;
  contact_role: string | null;
  instagram_handle?: string | null;
  source?: string | null;
  package_interest?: string | null;
  deal_value?: string | null;
  assigned_to: string | null;
  protected_at: string | null;
  next_follow_up_at: string | null;
  meeting_at: string | null;
  meeting_details: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

type SalesActivity = {
  id: string;
  lead_id: string;
  employee_id: string | null;
  activity_type: ActivityType;
  outcome: ActivityOutcome;
  note: string | null;
  next_follow_up_at: string | null;
  follow_up_status: string;
  created_at: string;
};

type SalesReminder = {
  id: string;
  lead_id: string;
  assigned_to: string | null;
  source_activity_id: string | null;
  due_at: string;
  status: ReminderStatus;
  note: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  rescheduled_from: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

type SalesAssignmentHistory = {
  id: string;
  lead_id: string;
  changed_by: string | null;
  old_owner: string | null;
  new_owner: string | null;
  reason: string | null;
  changed_at: string;
};

type SalesAuditLog = {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

type SalesData = {
  activities: SalesActivity[];
  audit: SalesAuditLog[];
  assignmentHistory: SalesAssignmentHistory[];
  leads: SalesLead[];
  profiles: SalesProfile[];
  reminders: SalesReminder[];
};

type ActiveSection = "dashboard" | "leads" | "activities" | "admin";
const sectionTitles: Record<ActiveSection, string> = {
  dashboard: "Dashboard", leads: "Leads", activities: "Activities", admin: "Sales admin",
};

const leadCategories = [
  "Clinics & Aesthetics",
  "Beauty",
  "Wellness & Spa",
  "Pilates, Yoga & Fitness",
  "Dining & Hospitality",
  "Beach Clubs",
  "Current Clients / Existing Accounts",
  "Other",
] as const;

const leadStatuses = [
  "New",
  "Not Contacted",
  "Contacted",
  "Follow-up Needed",
  "Meeting Scheduled",
  "Meeting Completed",
  "Proposal Sent",
  "Negotiation",
  "Won",
  "Lost",
  "Not Interested",
  "Replied",
  "Call booked",
  "Interested",
  "Do not contact",
] as const;

const leadPriorities = ["Low", "Medium", "High", "Urgent"] as const;

const activityTypes = [
  "Call Completed",
  "WhatsApp Sent",
  "Email Sent",
  "Meeting Scheduled",
  "Meeting Completed",
  "Proposal Sent",
  "Other",
] as const;

const activityOutcomes = [
  "Interested",
  "No Response",
  "Not Now",
  "Meeting Needed",
  "Not Interested",
  "Other",
] as const;

type LeadCategory = (typeof leadCategories)[number];
type LeadStatus = (typeof leadStatuses)[number];
type LeadPriority = (typeof leadPriorities)[number];
type ActivityType = (typeof activityTypes)[number];
type ActivityOutcome = (typeof activityOutcomes)[number];

const quickActivityActions: Array<{
  followUpChoice: string;
  followUpStatus: string;
  label: string;
  outcome: ActivityOutcome;
  type: ActivityType;
}> = [
  {
    followUpChoice: "5",
    followUpStatus: "Follow-up Needed",
    label: "Log Call",
    outcome: "Interested",
    type: "Call Completed",
  },
  {
    followUpChoice: "5",
    followUpStatus: "Follow-up Needed",
    label: "Log WhatsApp",
    outcome: "Interested",
    type: "WhatsApp Sent",
  },
  {
    followUpChoice: "5",
    followUpStatus: "Follow-up Needed",
    label: "Log Email",
    outcome: "No Response",
    type: "Email Sent",
  },
  {
    followUpChoice: "7",
    followUpStatus: "Meeting Scheduled",
    label: "Add Meeting",
    outcome: "Meeting Needed",
    type: "Meeting Scheduled",
  },
  {
    followUpChoice: "none",
    followUpStatus: "Note",
    label: "Add Note",
    outcome: "Other",
    type: "Other",
  },
  {
    followUpChoice: "7",
    followUpStatus: "Proposal Sent",
    label: "Mark Proposal Sent",
    outcome: "Interested",
    type: "Proposal Sent",
  },
];

const roleLabels: Record<SalesRole, string> = {
  founder_admin: "Founder / Admin",
  sales_manager: "Sales Manager",
  sales_representative: "Sales Representative",
};

const emptyData: SalesData = {
  activities: [],
  audit: [],
  assignmentHistory: [],
  leads: [],
  profiles: [],
  reminders: [],
};

const initialLeadDraft = {
  business_name: "",
  category: "Beauty" as LeadCategory,
  status: "New" as LeadStatus,
  priority: "Medium" as LeadPriority,
  location: "",
  website: "",
  email: "",
  phone: "",
  contact_name: "",
  contact_role: "",
  meeting_at: "",
  meeting_details: "",
};

export function SalesPanelClient() {
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const portal = usePortalSession("sales", completeMfa);
  const [session, setSession] = useState<Session | null>(null);
  const [mfaPending,setMfaPending] = useState(false);
  const [profile, setProfile] = useState<SalesProfile | null>(null);
  const [data, setData] = useState<SalesData>(emptyData);
  const [activeSection, setActiveSection] = useState<ActiveSection>("leads");
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const desktop = useDesktopViewport();
  const desktopLeads = desktop && activeSection === "leads";
  const [creatingLead, setCreatingLead] = useState(false);
  const [leadGroup, setLeadGroup] = useState("All Leads");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [locationFilter, setLocationFilter] = useState("");
  const [followUpFilter, setFollowUpFilter] = useState("all");
  const [leadDraft, setLeadDraft] = useState(initialLeadDraft);
  const [saving, setSaving] = useState("");
  const [loadState, setLoadState] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const canReassign = Boolean(
    profile?.role === "founder_admin" ||
      (profile?.role === "sales_manager" && profile.can_reassign_leads),
  );
  const canManageUsers = profile?.role === "founder_admin";
  const canSeeTeam = Boolean(profile && profile.role !== "sales_representative");

  const selectedLead = useMemo(
    () => data.leads.find((lead) => lead.id === selectedLeadId) ?? null,
    [data.leads, selectedLeadId],
  );

  const filteredLeads = useMemo(
    () =>
      filterLeads(data.leads, {
        category: categoryFilter,
        followUp: followUpFilter,
        location: locationFilter,
        owner: ownerFilter,
        priority: priorityFilter,
        query,
        status: statusFilter,
      }),
    [
      categoryFilter,
      data.leads,
      followUpFilter,
      locationFilter,
      ownerFilter,
      priorityFilter,
      query,
      statusFilter,
    ],
  );

  const dashboard = useMemo(
    () => buildDashboard(data, profile, canSeeTeam),
    [canSeeTeam, data, profile],
  );

  useEffect(() => {
    if (activeSection !== "dashboard" || !session || !profile || mfaPending) return;
    let cancelled = false;
    async function refreshReminders() {
      if (document.hidden) return;
      try {
        const reminders = await fetchSupabase<SalesReminder>("sales_reminders", session!.access_token, "select=*&order=due_at.asc");
        if (!cancelled) setData(current => ({ ...current, reminders }));
      } catch {
        // Keep the last successful dashboard snapshot on a temporary network failure.
      }
    }
    void refreshReminders();
    const timer = window.setInterval(refreshReminders, 60000);
    window.addEventListener("focus", refreshReminders);
    return () => { cancelled = true; window.clearInterval(timer); window.removeEventListener("focus", refreshReminders); };
  }, [activeSection, session, profile, mfaPending]);

  function openLead(id: string) {
    if (desktop) {
      setLeadGroup("All Leads");
      setCategoryFilter("all");
      setStatusFilter("all");
      setOwnerFilter("all");
      setPriorityFilter("all");
      setFollowUpFilter("all");
      setLocationFilter("");
      setQuery("");
    }
    setSelectedLeadId(id);
    setActiveSection("leads");
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoadState("loading");
    setError("");
    setNotice("");

    try {
      if (authMode === "signup") {
        await signUp(email, password, "/sales");
        setAuthMode("login");
        setPassword("");
        setNotice(
          "Account created. Ask a Founder/Admin to activate this email in the Sales Panel, then sign in.",
        );
        setLoadState("idle");
        return;
      }

      const nextSession = await signIn(email, password);
      setPassword("");
      if(nextSession.user.factors?.some(factor=>factor.status==="verified")){
        setSession(nextSession);setMfaPending(true);setLoadState("idle");return;
      }
      const nextProfile = await bindCurrentSalesProfile(nextSession.access_token);
      const nextData = await loadSalesData(nextSession.access_token);
      setSession(nextSession);
      setProfile(nextProfile);
      await portal.save(nextSession);
      setData(nextData);
      setSelectedLeadId(null);
      setLoadState("idle");
    } catch (loginError) {
      console.error(loginError);
      setError(
        "Connexion impossible. Verifie que l'email a bien un profil Sales actif et que le script SQL a ete execute dans Supabase.",
      );
      setLoadState("error");
    }
  }

  async function refresh() {
    if (!session) return;
    setSaving("refresh");
    setError("");
    try {
      const [nextProfile, nextData] = await Promise.all([
        bindCurrentSalesProfile(session.access_token),
        loadSalesData(session.access_token),
      ]);
      setProfile(nextProfile);
      setData(nextData);

    } catch (refreshError) {
      console.error(refreshError);
      setError("Impossible de charger les donnees Sales. Verifie les tables et les permissions Supabase.");
    } finally {
      setSaving("");
    }
  }

  async function createLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setSaving("create-lead");
    setError("");

    try {
      const payload = normalizeLeadPayload(leadDraft);
      const duplicate = findLeadDuplicate(data.leads, payload);

      if (duplicate) {
        setError(
          `Potential duplicate detected by ${duplicate.reason}: "${duplicate.lead.business_name}" already exists in the Sales Panel.`,
        );
        return;
      }

      const [created] = await insertSupabase<SalesLead>("sales_leads", session.access_token, {
        ...payload,
        assigned_to: null,
      });
      setLeadDraft(initialLeadDraft);
      setCreatingLead(false);
      await refresh();
      if (created) openLead(created.id);
      setNotice("Lead created.");
    } catch (createError) {
      console.error(createError);
      setError("Creation impossible. Verifie les doublons business name, website, phone ou email.");
    } finally {
      setSaving("");
    }
  }

  async function updateLead(id: string, patch: Partial<SalesLead>) {
    if (!session) return;
    setSaving(`lead-${id}`);
    setError("");

    try {
      await updateSupabase<SalesLead>("sales_leads", id, session.access_token, patch);
      await refresh();
      setNotice("Lead updated.");
    } catch (updateError) {
      console.error(updateError);
      setError("Mise a jour impossible. Ce lead est peut-etre protege ou assigne a un autre owner.");
    } finally {
      setSaving("");
    }
  }

  async function claimLead(id: string) {
    if (!session) return;
    setSaving(`claim-${id}`);
    setError("");

    try {
      await rpc<SalesLead>("sales_claim_lead", session.access_token, { p_lead_id: id });
      await refresh();
      setNotice("Lead claimed and protected.");
    } catch (claimError) {
      console.error(claimError);
      setError("Claim impossible. Ce lead est deja assigne.");
    } finally {
      setSaving("");
    }
  }

  async function reassignLead(id: string, newOwner: string, reason: string) {
    if (!session || !newOwner) return;
    const confirmed = window.confirm("Confirm lead reassignment? This changes the protected owner.");
    if (!confirmed) return;

    setSaving(`reassign-${id}`);
    setError("");

    try {
      await rpc<SalesLead>("sales_reassign_lead", session.access_token, {
        p_lead_id: id,
        p_new_owner: newOwner,
        p_reason: reason || "Manual reassignment",
      });
      await refresh();
      setNotice("Lead reassigned.");
    } catch (reassignError) {
      console.error(reassignError);
      setError("Reassignation refusee. Seul un Admin ou Sales Manager autorise peut le faire.");
    } finally {
      setSaving("");
    }
  }

  async function logActivity(input: {
    activityType: ActivityType;
    followUpAt: string | null;
    followUpStatus: string;
    leadId: string;
    note: string;
    outcome: ActivityOutcome;
  }) {
    if (!session) return false;
    setSaving(`activity-${input.leadId}`);
    setError("");

    try {
      await rpc<SalesActivity>("sales_log_activity", session.access_token, {
        p_activity_type: input.activityType,
        p_follow_up_status: input.followUpStatus,
        p_lead_id: input.leadId,
        p_next_follow_up_at: input.followUpAt,
        p_note: input.note,
        p_outcome: input.outcome,
      });
      await refresh();
      setNotice("Activity logged and follow-up updated.");
      return true;
    } catch (activityError) {
      console.error(activityError);
      setError("Activity could not be saved. Check the lead assignment and try again.");
      return false;
    } finally {
      setSaving("");
    }
  }

  async function completeReminder(reminderId: string) {
    if (!session) return;
    setSaving(`reminder-${reminderId}`);
    try {
      await rpc<SalesReminder>("sales_complete_reminder", session.access_token, {
        p_reminder_id: reminderId,
      });
      await refresh();
    } catch (reminderError) {
      console.error(reminderError);
      setError("Impossible de completer cette relance.");
    } finally {
      setSaving("");
    }
  }

  async function cancelReminder(reminderId: string) {
    if (!session) return;
    setSaving(`reminder-${reminderId}`);
    try {
      await rpc<SalesReminder>("sales_cancel_reminder", session.access_token, {
        p_reminder_id: reminderId,
      });
      await refresh();
    } catch (reminderError) {
      console.error(reminderError);
      setError("Impossible d'annuler cette relance.");
    } finally {
      setSaving("");
    }
  }

  async function rescheduleReminder(reminderId: string, dueAt: string) {
    if (!session || !dueAt) return;
    setSaving(`reminder-${reminderId}`);
    try {
      await rpc<SalesReminder>("sales_reschedule_reminder", session.access_token, {
        p_due_at: fromDateOnly(dueAt),
        p_reminder_id: reminderId,
      });
      await refresh();
    } catch (reminderError) {
      console.error(reminderError);
      setError("Impossible de reprogrammer cette relance.");
    } finally {
      setSaving("");
    }
  }

  async function createEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !canManageUsers) return;
    const form = new FormData(event.currentTarget);
    const fullName = String(form.get("full_name") ?? "").trim();
    const employeeEmail = String(form.get("email") ?? "").trim().toLowerCase();
    const role = String(form.get("role") ?? "sales_representative") as SalesRole;
    const canReassignLeads = form.get("can_reassign_leads") === "on";

    setSaving("employee");
    setError("");
    try {
      await insertSupabase<SalesProfile>("sales_profiles", session.access_token, {
        active: true,
        can_reassign_leads: canReassignLeads,
        email: employeeEmail,
        full_name: fullName,
        initials: makeInitials(fullName || employeeEmail),
        role,
      });
      event.currentTarget.reset();
      await refresh();
      setNotice("Employee profile created. They can sign up with the same email.");
    } catch (employeeError) {
      console.error(employeeError);
      setError("Impossible de creer cet employe. Verifie que l'email n'existe pas deja.");
    } finally {
      setSaving("");
    }
  }

  async function updateEmployee(id: string, patch: Partial<SalesProfile>) {
    if (!session || !canManageUsers) return;
    setSaving(`employee-${id}`);
    setError("");
    try {
      await updateSupabase<SalesProfile>("sales_profiles", id, session.access_token, patch);
      await refresh();
    } catch (employeeError) {
      console.error(employeeError);
      setError("Impossible de modifier cet employe.");
    } finally {
      setSaving("");
    }
  }

  async function completeMfa(nextSession:PortalSession){
    try {
      const nextProfile = await bindCurrentSalesProfile(nextSession.access_token);
      const nextData = await loadSalesData(nextSession.access_token);
      await portal.save(nextSession);
      setSession(nextSession);
      setProfile(nextProfile);
      setData(nextData);
      setSelectedLeadId(null);
      setMfaPending(false);
      setLoadState("idle");
    }
    catch(failure){setError(failure instanceof Error?failure.message:"Could not verify sign-in.");}
  }
  if(session&&mfaPending)return <main className="privacy-page"><h1>Verify sales login</h1><MfaPanel accessToken={session.access_token} onVerified={completeMfa} required/><button type="button" onClick={()=>{setSession(null);setMfaPending(false);}}>Cancel</button>{error&&<p role="alert">{error}</p>}</main>;

  if (!session || !profile) {
    return (
      <main className="panel-login min-h-screen text-[#282522]">
        <section className="mx-auto grid min-h-screen w-full max-w-[1180px] grid-cols-[0.85fr_1fr] items-center gap-16 px-8 py-10 max-[860px]:grid-cols-1 max-[620px]:px-5">
          <div>
            <img alt="Nº5 CLUB" className="h-auto w-[260px] max-w-full" src="/n5club-wordmark.png" />
            <p className="mt-14 text-xs font-bold uppercase tracking-[0.22em] text-[#776b65]">
              Sales panel
            </p>
            <h1 className="mt-5 max-w-[600px] text-6xl font-semibold leading-[0.95] tracking-[-0.05em] max-[620px]:text-4xl">
              Internal pipeline for prospects, meetings and follow-ups.
            </h1>
            <p className="mt-6 max-w-[510px] text-lg leading-8 text-[#6f6f6f]">
              Each salesperson signs in with their own account. Leads stay visible to the team while ownership and history are protected.
            </p>
          </div>

          <form className="border border-[#dedbd8] bg-[#faf9f8] p-8 max-[620px]:p-5" onSubmit={handleLogin}>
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
              {authMode === "login" ? "Sales login" : "Create sales account"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#6f6f6f]">
              Your email must match an active employee profile created by a Founder/Admin.
            </p>
            <label className="mt-7 grid gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-[#6f6f6f]">
              Email
              <input
                className="field-control rounded-none bg-white"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="sales@n5club.ae"
                name="email"
                autoComplete="username"
                type="email"
                value={email}
              />
            </label>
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
              disabled={loadState === "loading"}
              type="submit"
            >
              {loadState === "loading"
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

  const matchingLeads = filteredLeads.filter(lead => matchesLeadGroup(lead, leadGroup));
  const detailLead = selectedLead;
  const detailProps = {
    activities: data.activities.filter(activity => activity.lead_id === detailLead?.id),
    assignmentHistory: data.assignmentHistory.filter(entry => entry.lead_id === detailLead?.id),
    reminders: data.reminders.filter(reminder => reminder.lead_id === detailLead?.id),
    canReassign, lead: detailLead, onClaim: claimLead, onLogActivity: logActivity,
    onReassign: reassignLead, onUpdateLead: updateLead, profile, profiles: data.profiles, saving,
  };

  return (
    <main className={desktop ? "leads-shell" : "min-h-screen bg-[#f6f5f4] text-[#121212]"} data-sales-section={activeSection}>
      {desktop && <aside className="leads-rail">
        <div className="leads-brand"><img alt="Nº5 CLUB" src="/n5club-wordmark.png" /><span>Sales Panel</span></div>
        <nav aria-label="Sales sections">
          {(["dashboard", "leads", "activities", "admin"] as const).map((id, index) =>
            <button key={id} type="button" aria-current={id === activeSection ? "page" : undefined} onClick={() => setActiveSection(id)}>
              <LeadIcon name={["dashboard", "people", "calendar", "settings"][index]} />{sectionTitles[id]}
            </button>)}
        </nav>
        <div className="leads-rail-foot">
          <a href="/admin">Forms admin</a>
          <button type="button" onClick={refresh} disabled={saving === "refresh"}>Refresh</button>
          <div className="leads-account"><span>{profile.initials || makeInitials(profile.full_name)}</span><div><strong>{profile.full_name}</strong><small>{roleLabels[profile.role]}</small></div></div>
          <button type="button" onClick={async () => { await portal.clear(); setSession(null); setProfile(null); setData(emptyData); }}>Sign out</button>
        </div>
      </aside>}
      <section className="mx-auto w-full max-w-[1580px] px-8 py-8 max-[760px]:px-4">
        {desktop && !desktopLeads && <header className="leads-heading sales-section-heading"><h1>{sectionTitles[activeSection]}</h1></header>}
        {!desktop && <><header className="flex items-start justify-between gap-6 border-b border-[#dedbd8] pb-7 max-[800px]:block">
          <div>
            <img alt="Nº5 CLUB" className="h-auto w-[178px]" src="/n5club-wordmark.png" />
            <p className="mt-7 text-xs font-bold uppercase tracking-[0.22em] text-[#776b65]">
              Sales panel
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] max-[620px]:text-3xl">
              Pipeline management
            </h1>
            <p className="mt-3 text-sm text-[#6f6f6f]">
              Signed in as {profile.full_name} · {roleLabels[profile.role]}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 max-[800px]:mt-6">
            <button
              className="h-11 border border-[#d6d2cf] bg-white px-5 text-sm font-semibold disabled:opacity-50"
              disabled={saving === "refresh"}
              onClick={refresh}
              type="button"
            >
              Refresh
            </button>
            <a
              className="inline-flex h-11 items-center border border-[#d6d2cf] bg-white px-5 text-sm font-semibold"
              href="/admin"
            >
              Forms admin
            </a>
            <button
              className="h-11 bg-[#756963] px-5 text-sm font-semibold text-white"
              onClick={async () => {
                await portal.clear();
                setSession(null);
                setProfile(null);
                setData(emptyData);
              }}
              type="button"
            >
              Sign out
            </button>
          </div>
        </header>

        <nav className="mt-6 flex flex-wrap gap-2">
          {[
            ["dashboard", "Sales Dashboard"],
            ["leads", "Leads & Prospects"],
            ["activities", "Follow-ups & Activities"],
            ["admin", "Admin Panel"],
          ].map(([id, label]) => (
            <button
              className={activeSection === id ? "admin-tab active" : "admin-tab"}
              key={id}
              onClick={() => setActiveSection(id as ActiveSection)}
              type="button"
            >
              {label}
            </button>
          ))}
        </nav></>}

        {notice && <p className="mt-5 text-sm font-semibold text-[#3f7a4e]">{notice}</p>}
        {error && <p className="mt-5 text-sm font-semibold text-[#9b372b]">{error}</p>}

        {activeSection === "dashboard" && (
          <DashboardView
            canSeeTeam={canSeeTeam}
            data={data}
            dashboard={dashboard}
            onSelectLead={openLead}
            profile={profile}
          />
        )}

        {activeSection === "leads" && (
          <section className={desktopLeads ? "leads-workspace" : "mt-6 grid grid-cols-[minmax(320px,0.85fr)_minmax(420px,1.15fr)] gap-5 max-[1120px]:grid-cols-1"}>
            <div className={desktopLeads ? "leads-center" : "grid gap-5"}>
              {desktopLeads && <>
                <header className="leads-heading"><h1>Leads</h1>
                  <button className="leads-primary" type="button" aria-expanded={creatingLead} onClick={() => setCreatingLead(!creatingLead)}>{creatingLead ? "Close form" : "+  Add Lead"}</button>
                </header>
                <div className="leads-tabs" aria-label="Lead groups">{leadGroups.map(group =>
                  <button key={group} type="button" aria-pressed={leadGroup === group} onClick={() => setLeadGroup(group)}>
                    {group}<span>{filteredLeads.filter(lead => matchesLeadGroup(lead, group)).length}</span>
                  </button>)}</div>
              </>}
              <LeadFilters
                compact={desktopLeads}
                categoryFilter={categoryFilter}
                locationFilter={locationFilter}
                ownerFilter={ownerFilter}
                priorityFilter={priorityFilter}
                profiles={data.profiles}
                query={query}
                setCategoryFilter={setCategoryFilter}
                setFollowUpFilter={setFollowUpFilter}
                setLocationFilter={setLocationFilter}
                setOwnerFilter={setOwnerFilter}
                setPriorityFilter={setPriorityFilter}
                setQuery={setQuery}
                setStatusFilter={setStatusFilter}
                statusFilter={statusFilter}
                followUpFilter={followUpFilter}
              />
              {(!desktopLeads || creatingLead) && <CreateLeadForm
                draft={leadDraft}
                onChange={setLeadDraft}
                onSubmit={createLead}
                saving={saving === "create-lead"}
              />}
              {desktopLeads ? <DesktopLeadTable leads={matchingLeads} profiles={data.profiles} selectedId={detailLead?.id} onSelect={setSelectedLeadId} /> : <LeadList
                leads={filteredLeads}
                onSelect={setSelectedLeadId}
                profiles={data.profiles}
                selectedLeadId={selectedLead?.id ?? null}
              />}
            </div>

            {detailLead && <DesktopLeadDetail key={detailLead.id} {...detailProps} lead={detailLead} onClose={() => setSelectedLeadId(null)} />}
          </section>
        )}

        {activeSection === "activities" && (
          <ActivitiesView
            activities={data.activities}
            leads={data.leads}
            onCancel={cancelReminder}
            onComplete={completeReminder}
            onReschedule={rescheduleReminder}
            onSelectLead={openLead}
            profiles={data.profiles}
            reminders={data.reminders}
            saving={saving}
          />
        )}

        {activeSection === "admin" && (
          <AdminSalesView
            activities={data.activities}
            audit={data.audit}
            canManageUsers={canManageUsers}
            canSeeTeam={canSeeTeam}
            leads={data.leads}
            onCreateEmployee={createEmployee}
            onUpdateEmployee={updateEmployee}
            profiles={data.profiles}
            saving={saving}
          />
        )}
      </section>
    </main>
  );
}

function DashboardView({
  canSeeTeam,
  dashboard,
  data,
  onSelectLead,
  profile,
}: {
  canSeeTeam: boolean;
  dashboard: ReturnType<typeof buildDashboard>;
  data: SalesData;
  onSelectLead: (id: string) => void;
  profile: SalesProfile;
}) {
  return (
    <section className="mt-6 grid gap-5">
      <div className="grid grid-cols-5 gap-3 max-[1120px]:grid-cols-3 max-[760px]:grid-cols-2 max-[560px]:grid-cols-1">
        <StatCard label="Due today" value={dashboard.dueToday.length} />
        <StatCard label="Overdue" value={dashboard.overdue.length} tone={dashboard.overdue.length ? "red" : "default"} />
        <StatCard label="Meetings" value={dashboard.upcomingMeetings.length} />
        <StatCard label="New / unassigned" value={dashboard.unassigned.length} />
        <StatCard label="Current clients" value={dashboard.currentClients.length} />
      </div>

      <div className="grid grid-cols-[1.05fr_0.95fr] gap-5 max-[1050px]:grid-cols-1">
        <Panel title="Follow-up schedule">
          <div className="grid gap-3">
            {dashboard.schedule.map((reminder) => {
              const lead = data.leads.find((item) => item.id === reminder.lead_id);
              return (
                <button
                  className="grid gap-1 border border-[#dedbd8] bg-white p-4 text-left"
                  key={reminder.id}
                  onClick={() => lead && onSelectLead(lead.id)}
                  type="button"
                >
                  <span className="text-sm font-bold">{lead?.business_name ?? "Unknown lead"}</span>
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
                    {isOverdue(reminder.due_at) ? "Overdue" : isSameDay(reminder.due_at, new Date()) ? "Due today" : "Upcoming"} · {formatDate(reminder.due_at)}
                  </span>
                  {reminder.note && <span className="text-sm text-[#6f6f6f]">{reminder.note}</span>}
                </button>
              );
            })}
            {dashboard.schedule.length === 0 && (
              <EmptyState text="No open follow-ups." />
            )}
          </div>
        </Panel>

        <Panel title="Upcoming meetings">
          <div className="grid gap-3">
            {dashboard.upcomingMeetings.slice(0, 8).map((lead) => (
              <button
                className="grid gap-1 border border-[#dedbd8] bg-white p-4 text-left"
                key={lead.id}
                onClick={() => onSelectLead(lead.id)}
                type="button"
              >
                <span className="text-sm font-bold">{lead.business_name}</span>
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
                  {formatDateTime(lead.meeting_at)} · {lead.location || "No location"}
                </span>
                {lead.meeting_details && <span className="text-sm text-[#6f6f6f]">{lead.meeting_details}</span>}
              </button>
            ))}
            {dashboard.upcomingMeetings.length === 0 && <EmptyState text="No upcoming meetings." />}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-[0.9fr_1.1fr] gap-5 max-[1050px]:grid-cols-1">
        <Panel title="Personal pipeline">
          <PipelineGrid leads={dashboard.personalLeads} />
          <p className="mt-4 text-xs uppercase tracking-[0.12em] text-[#716b67]">
            Owner: {profile.initials || makeInitials(profile.full_name)}
          </p>
        </Panel>

        <Panel title="Current clients / Existing accounts">
          <div className="grid gap-3">
            {dashboard.currentClients.slice(0, 8).map((lead) => (
              <button
                className="grid gap-1 border border-[#dedbd8] bg-white p-4 text-left"
                key={lead.id}
                onClick={() => onSelectLead(lead.id)}
                type="button"
              >
                <span className="text-sm font-bold">{lead.business_name}</span>
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
                  {lead.status} · {lead.location || "No location"} · {ownerName(lead.assigned_to, data.profiles)}
                </span>
              </button>
            ))}
            {dashboard.currentClients.length === 0 && <EmptyState text="No current clients listed yet." />}
          </div>
        </Panel>
      </div>

      <div className="grid gap-5">
        <Panel title={canSeeTeam ? "Team activity" : "Recently contacted"}>
          <div className="grid gap-3">
            {dashboard.recentActivities.slice(0, 10).map((activity) => {
              const lead = data.leads.find((item) => item.id === activity.lead_id);
              const employee = data.profiles.find((item) => item.id === activity.employee_id);
              return (
                <button
                  className="grid gap-1 border border-[#dedbd8] bg-white p-4 text-left"
                  key={activity.id}
                  onClick={() => lead && onSelectLead(lead.id)}
                  type="button"
                >
                  <span className="text-sm font-bold">{activity.activity_type} · {lead?.business_name ?? "Unknown lead"}</span>
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
                    {formatDateTime(activity.created_at)} · {employee?.initials ?? "Team"} · Outcome: {activity.outcome}
                  </span>
                  {activity.note && <span className="text-sm text-[#6f6f6f]">{activity.note}</span>}
                </button>
              );
            })}
            {dashboard.recentActivities.length === 0 && <EmptyState text="No activity logged yet." />}
          </div>
        </Panel>
      </div>
    </section>
  );
}

function LeadFilters({
  compact,
  categoryFilter,
  followUpFilter,
  locationFilter,
  ownerFilter,
  priorityFilter,
  profiles,
  query,
  setCategoryFilter,
  setFollowUpFilter,
  setLocationFilter,
  setOwnerFilter,
  setPriorityFilter,
  setQuery,
  setStatusFilter,
  statusFilter,
}: {
  compact: boolean;
  categoryFilter: string;
  followUpFilter: string;
  locationFilter: string;
  ownerFilter: string;
  priorityFilter: string;
  profiles: SalesProfile[];
  query: string;
  setCategoryFilter: (value: string) => void;
  setFollowUpFilter: (value: string) => void;
  setLocationFilter: (value: string) => void;
  setOwnerFilter: (value: string) => void;
  setPriorityFilter: (value: string) => void;
  setQuery: (value: string) => void;
  setStatusFilter: (value: string) => void;
  statusFilter: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const extraFilterCount = Number(priorityFilter !== "all") + Number(followUpFilter !== "all") + Number(Boolean(locationFilter));
  return (
    <section className={compact ? "leads-filters" : "border border-[#dedbd8] bg-white p-4"} data-expanded={expanded}>
      <div className="grid grid-cols-2 gap-3 max-[700px]:grid-cols-1">
        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
          Search
          <input
            className="field-control rounded-none bg-white"
            onChange={(event) => setQuery(event.target.value)}
            placeholder={compact ? "Search business, contact or category…" : "Business, website, phone, contact..."}
            type="search"
            value={query}
          />
        </label>
        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
          Category
          <select className="field-control rounded-none bg-white" onChange={(event) => setCategoryFilter(event.target.value)} value={categoryFilter}>
            <option value="all">All categories</option>
            {leadCategories.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
          Status
          <select className="field-control rounded-none bg-white" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
            <option value="all">All statuses</option>
            {leadStatuses.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
          Owner
          <select className="field-control rounded-none bg-white" onChange={(event) => setOwnerFilter(event.target.value)} value={ownerFilter}>
            <option value="all">All owners</option>
            <option value="unassigned">Unassigned</option>
            {profiles.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
          Priority
          <select className="field-control rounded-none bg-white" onChange={(event) => setPriorityFilter(event.target.value)} value={priorityFilter}>
            <option value="all">All priorities</option>
            {leadPriorities.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
          Follow-up
          <select className="field-control rounded-none bg-white" onChange={(event) => setFollowUpFilter(event.target.value)} value={followUpFilter}>
            <option value="all">All follow-ups</option>
            <option value="due">Due or overdue</option>
            <option value="none">No follow-up</option>
          </select>
        </label>
        <label className="col-span-2 grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67] max-[700px]:col-span-1">
          Location
          <input
            className="field-control rounded-none bg-white"
            onChange={(event) => setLocationFilter(event.target.value)}
            placeholder="Dubai, Abu Dhabi..."
            value={locationFilter}
          />
        </label>
        {compact && <button className="leads-filter-toggle" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Fewer filters" : "More filters"}{extraFilterCount ? ` (${extraFilterCount})` : ""}</button>}
      </div>
    </section>
  );
}

function CreateLeadForm({
  draft,
  onChange,
  onSubmit,
  saving,
}: {
  draft: typeof initialLeadDraft;
  onChange: (draft: typeof initialLeadDraft) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
}) {
  return (
    <form className="border border-[#dedbd8] bg-white p-4" onSubmit={onSubmit}>
      <h2 className="text-lg font-semibold tracking-[-0.03em]">Add prospect</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 max-[700px]:grid-cols-1">
        <TextField label="Business name" required value={draft.business_name} onChange={(value) => onChange({ ...draft, business_name: value })} />
        <SelectField label="Category" value={draft.category} onChange={(value) => onChange({ ...draft, category: value as LeadCategory })} options={leadCategories} />
        <TextField label="Location" value={draft.location} onChange={(value) => onChange({ ...draft, location: value })} />
        <SelectField label="Priority" value={draft.priority} onChange={(value) => onChange({ ...draft, priority: value as LeadPriority })} options={leadPriorities} />
        <TextField label="Website" value={draft.website} onChange={(value) => onChange({ ...draft, website: value })} />
        <TextField label="Email" type="email" value={draft.email} onChange={(value) => onChange({ ...draft, email: value })} />
        <TextField label="Phone" value={draft.phone} onChange={(value) => onChange({ ...draft, phone: value })} />
        <TextField label="Contact person" value={draft.contact_name} onChange={(value) => onChange({ ...draft, contact_name: value })} />
        <TextField label="Contact role" value={draft.contact_role} onChange={(value) => onChange({ ...draft, contact_role: value })} />
      </div>
      <button
        className="sales-lead-submit mt-4 h-11 w-full bg-[#756963] px-5 text-sm font-bold uppercase tracking-[0.14em] text-white disabled:opacity-50"
        disabled={saving || !draft.business_name.trim()}
        type="submit"
      >
        {saving ? "Saving..." : "Create lead"}
      </button>
    </form>
  );
}

const leadGroups = ["All Leads", "To Contact", "In Progress", "Proposal Sent", "Clients"];

function matchesLeadGroup(lead: SalesLead, group: string) {
  switch (group) {
    case "To Contact": return lead.status === "New" || lead.status === "Not Contacted";
    case "In Progress": return ["Contacted", "Follow-up Needed", "Meeting Scheduled", "Meeting Completed", "Negotiation"].includes(lead.status);
    case "Proposal Sent": return lead.status === "Proposal Sent";
    case "Clients": return lead.status === "Won" || lead.category === "Current Clients / Existing Accounts";
    default: return true;
  }
}

function LeadIcon({name}: {name: string}) {
  const paths: Record<string, ReactNode> = {
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    people: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2zM16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/></>,
    settings: <><path d="m12 3 8 4v5c0 5-4 8-8 10-4-2-8-5-8-10V7z"/><path d="m8 12 3 3 5-6"/></>,
    phone: <path d="m6 3 4 4-2 3a15 15 0 0 0 6 6l3-2 4 4-2 3C12 23 1 12 3 5z"/>,
    email: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></>,
    tag: <><path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="8" cy="8" r="1"/></>,
    globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>,
  };
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function LeadStatusBadge({status}: {status: LeadStatus}) {
  return <span className="leads-status" data-status={status}>{status}</span>;
}

function DesktopLeadTable({leads, profiles, selectedId, onSelect}: {
  leads: SalesLead[]; profiles: SalesProfile[]; selectedId?: string; onSelect: (id: string) => void;
}) {
  if (!leads.length) return <EmptyState text="No prospects match these filters." />;
  return <div className="leads-table-scroll"><table className="leads-table">
    <thead><tr>{["Business name", "Category", "Contact", "Status", "Next follow-up", "Sales person"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{leads.map(lead => {
      const owner = profiles.find(item => item.id === lead.assigned_to);
      return <tr key={lead.id} className={selectedId === lead.id ? "is-selected" : undefined}>
        <th scope="row"><button type="button" aria-pressed={selectedId === lead.id} onClick={event => {event.stopPropagation();onSelect(lead.id);}}>{lead.business_name}</button></th>
        <td><span className="leads-category">{lead.category}</span></td><td>{lead.contact_name || "—"}</td>
        <td><LeadStatusBadge status={lead.status}/></td><td>{lead.next_follow_up_at ? formatDate(lead.next_follow_up_at) : "—"}</td>
        <td><span className="leads-person">{owner && <i aria-hidden="true">{owner.initials || makeInitials(owner.full_name)}</i>}{owner?.full_name || "Unassigned"}</span></td>
      </tr>;
    })}</tbody>
  </table></div>;
}

function DesktopLeadDetail(props: Parameters<typeof LeadDetail>[0] & {lead: SalesLead; onClose: () => void}) {
  const {lead, profile, profiles, activities, saving} = props;
  const [tab, setTab] = useState("Details");
  const [logAction, setLogAction] = useState("");
  const canEdit = Boolean(lead.assigned_to && (props.canReassign || lead.assigned_to === profile.id));
  const notes = activities.filter(activity => activity.note?.trim());
  const record = [
    ["people", "Contact person", lead.contact_name], ["phone", "Phone", lead.phone], ["email", "Email", lead.email],
    ["tag", "Category", lead.category], ["globe", "Website", lead.website], ["people", "Sales person", ownerName(lead.assigned_to, profiles)],
    ["globe", "Instagram", lead.instagram_handle ?? null], ["tag", "Source", lead.source ?? null],
    ["tag", "Package", lead.package_interest ?? null], ["tag", "Deal value", lead.deal_value ?? null],
    ["calendar", "Next follow-up", lead.next_follow_up_at && formatDateTime(lead.next_follow_up_at)],
  ];
  return <aside className="leads-detail" aria-label="Selected lead">
    <header><button className="leads-close" type="button" aria-label="Close lead details" onClick={props.onClose}>×</button>
      <h2>{lead.business_name}</h2><LeadStatusBadge status={lead.status}/>
      <p>{[lead.category, lead.location].filter(Boolean).join("  ·  ")}</p>
    </header>
    <div className="leads-detail-tabs">{["Details", "Activity", "Notes"].map(name => <button key={name} aria-pressed={tab === name} type="button" onClick={() => {setTab(name);setLogAction(name === "Activity" && canEdit ? "Log Call" : "");}}>{name}</button>)}</div>
    {tab === "Details" && <>
      <dl className="leads-facts">{record.map(([icon,label,value]) => <div key={label}><LeadIcon name={icon!}/><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>
      {!lead.assigned_to && <button className="leads-primary" type="button" disabled={saving === `claim-${lead.id}`} onClick={() => props.onClaim(lead.id)}>Claim lead to log activity</button>}
      {lead.assigned_to && !canEdit && <p className="sales-owner-hint">Assigned to {ownerName(lead.assigned_to, profiles)}. Ask your manager to reassign this lead to you to log activity.</p>}
      <div className="leads-detail-actions">
        <button className="leads-primary" disabled={!canEdit} type="button" onClick={() => {setLogAction("Log Call");setTab("Activity");}}>Log call</button>
        <button type="button" disabled={!canEdit} onClick={() => {setLogAction("Add Note");setTab("Notes");}}>Add note</button>
        <button type="button" onClick={() => setTab("Edit")}>Manage</button>
      </div>
    </>}
    {tab === "Edit" && <><button className="sales-schedule-action" type="button" disabled={!canEdit} onClick={() => {setLogAction("Schedule follow-up");setTab("Activity");}}>Schedule next follow-up</button><LeadDetail {...props} editOnly /></>}
    {(tab === "Activity" || tab === "Notes") && <div className="leads-detail-body">
      {logAction ? <ActivityLogger key={logAction} canEdit={canEdit} lead={lead} onLogActivity={props.onLogActivity} saving={saving === `activity-${lead.id}`} initialAction={logAction} />
        : <button type="button" disabled={!canEdit} className="leads-primary" onClick={() => setLogAction(tab === "Notes" ? "Add Note" : "Log Call")}>{tab === "Notes" ? "Add note" : "Log activity"}</button>}
      <h3 className="mt-4 font-semibold">Notes</h3>
      {notes.map(activity => <ActivityCard key={activity.id} activity={activity} profiles={profiles}/>)}
      {tab === "Activity" && activities.filter(activity => !activity.note?.trim()).map(activity => <ActivityCard key={activity.id} activity={activity} profiles={profiles}/>)}
      {!(tab === "Notes" ? notes : activities).length && <EmptyState text={tab === "Notes" ? "No notes yet." : "No activity yet."}/>}
    </div>}
  </aside>;
}

function LeadList({
  leads,
  onSelect,
  profiles,
  selectedLeadId,
}: {
  leads: SalesLead[];
  onSelect: (id: string) => void;
  profiles: SalesProfile[];
  selectedLeadId: string | null;
}) {
  return (
    <section className="border border-[#dedbd8] bg-white">
      <div className="flex items-center justify-between border-b border-[#dedbd8] p-4">
        <h2 className="text-lg font-semibold tracking-[-0.03em]">Leads & Prospects</h2>
        <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">{leads.length} records</span>
      </div>
      <div className="max-h-[720px] overflow-auto">
        {leads.map((lead) => {
          const owner = profiles.find((item) => item.id === lead.assigned_to);
          return (
            <article
              className={`grid w-full gap-2 border-b border-[#dedbd8] p-4 text-left hover:bg-[#faf9f8] ${
                selectedLeadId === lead.id ? "bg-[#faf9f8]" : "bg-white"
              }`}
              key={lead.id}
            >
              <div className="flex items-start justify-between gap-3">
                <button type="button" className="text-left text-base font-bold" aria-pressed={selectedLeadId === lead.id} onClick={() => onSelect(lead.id)}>{lead.business_name}</button>
                <span className={priorityClass(lead.priority)}>{lead.priority}</span>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#716b67]">
                <span>{lead.category}</span>
                <span>·</span>
                <span>{lead.status}</span>
                {lead.location && (
                  <>
                    <span>·</span>
                    <span>{lead.location}</span>
                  </>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <OwnerBadge owner={owner} />
                <span className="text-xs text-[#716b67]">
                  Follow-up: {lead.next_follow_up_at ? formatDate(lead.next_follow_up_at) : "None"}
                </span>
              </div>
            </article>
          );
        })}
        {leads.length === 0 && <EmptyState text="No prospects match these filters." />}
      </div>
    </section>
  );
}

function LeadDetail({
  editOnly = false,
  activities,
  assignmentHistory,
  canReassign,
  lead,
  onClaim,
  onLogActivity,
  onReassign,
  onUpdateLead,
  profile,
  profiles,
  reminders,
  saving,
}: {
  editOnly?: boolean;
  activities: SalesActivity[];
  assignmentHistory: SalesAssignmentHistory[];
  canReassign: boolean;
  lead: SalesLead | null;
  onClaim: (id: string) => void;
  onLogActivity: (input: {
    activityType: ActivityType;
    followUpAt: string | null;
    followUpStatus: string;
    leadId: string;
    note: string;
    outcome: ActivityOutcome;
  }) => Promise<boolean>;
  onReassign: (id: string, newOwner: string, reason: string) => void;
  onUpdateLead: (id: string, patch: Partial<SalesLead>) => void;
  profile: SalesProfile;
  profiles: SalesProfile[];
  reminders: SalesReminder[];
  saving: string;
}) {
  const [draft, setDraft] = useState(initialLeadDraft);
  const [reassignTo, setReassignTo] = useState("");
  const [reassignReason, setReassignReason] = useState("");
  const owner = profiles.find((item) => item.id === lead?.assigned_to);
  const canEdit = Boolean(lead && (canReassign || lead.assigned_to === profile.id));

  useEffect(() => {
    if (!lead) return;
    setDraft({
      business_name: lead.business_name ?? "",
      category: lead.category,
      status: lead.status,
      priority: lead.priority,
      location: lead.location ?? "",
      website: lead.website ?? "",
      email: lead.email ?? "",
      phone: lead.phone ?? "",
      contact_name: lead.contact_name ?? "",
      contact_role: lead.contact_role ?? "",
      meeting_at: toDatetimeLocal(lead.meeting_at),
      meeting_details: lead.meeting_details ?? "",
    });
    setReassignTo(lead.assigned_to ?? "");
    setReassignReason("");
  }, [lead]);

  if (!lead) {
    return (
      <section className="border border-[#dedbd8] bg-white p-6">
        <EmptyState text="Select or create a lead." />
      </section>
    );
  }

  function saveLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onUpdateLead(lead!.id, normalizeLeadPayload(draft));
  }

  return (
    <section className="grid gap-5">
      <div className="border border-[#dedbd8] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#776b65]">Lead detail</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em]">{lead.business_name}</h2>
            <p className="mt-2 text-sm text-[#6f6f6f]">
              {lead.category} · {lead.location || "No location"} · {lead.status}
            </p>
          </div>
          <div className="grid justify-items-end gap-2 text-right">
            <OwnerBadge owner={owner} />
            {lead.protected_at && (
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
                Protected since {formatDate(lead.protected_at)}
              </span>
            )}
            {!lead.assigned_to && (
              <button
                className="h-10 bg-[#756963] px-4 text-sm font-bold text-white disabled:opacity-50"
                disabled={saving === `claim-${lead.id}`}
                onClick={() => onClaim(lead.id)}
                type="button"
              >
                Claim lead
              </button>
            )}
          </div>
        </div>

        {canReassign && (
          <div className="mt-5 grid grid-cols-[1fr_1fr_auto] gap-3 border-t border-[#dedbd8] pt-5 max-[780px]:grid-cols-1">
            <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
              Reassign owner
              <select className="field-control rounded-none bg-white" onChange={(event) => setReassignTo(event.target.value)} value={reassignTo}>
                <option value="">Unassigned</option>
                {profiles.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}
              </select>
            </label>
            <TextField label="Reason" value={reassignReason} onChange={setReassignReason} />
            <button
              className="self-end h-[46px] bg-[#756963] px-5 text-sm font-bold text-white disabled:opacity-50"
              disabled={!reassignTo || reassignTo === lead.assigned_to || saving === `reassign-${lead.id}`}
              onClick={() => onReassign(lead.id, reassignTo, reassignReason)}
              type="button"
            >
              Reassign
            </button>
          </div>
        )}
      </div>

      <form className="border border-[#dedbd8] bg-white p-5" onSubmit={saveLead}>
        <h3 className="text-lg font-semibold tracking-[-0.03em]">Business information</h3>
        <fieldset className="mt-4 grid grid-cols-2 gap-3 max-[780px]:grid-cols-1" disabled={!canEdit}>
          <TextField label="Business name" required value={draft.business_name} onChange={(value) => setDraft({ ...draft, business_name: value })} />
          <SelectField label="Category" value={draft.category} onChange={(value) => setDraft({ ...draft, category: value as LeadCategory })} options={leadCategories} />
          <SelectField label="Status" value={draft.status} onChange={(value) => setDraft({ ...draft, status: value as LeadStatus })} options={leadStatuses} />
          <SelectField label="Priority" value={draft.priority} onChange={(value) => setDraft({ ...draft, priority: value as LeadPriority })} options={leadPriorities} />
          <TextField label="Location" value={draft.location} onChange={(value) => setDraft({ ...draft, location: value })} />
          <TextField label="Website" value={draft.website} onChange={(value) => setDraft({ ...draft, website: value })} />
          <TextField label="Email" type="email" value={draft.email} onChange={(value) => setDraft({ ...draft, email: value })} />
          <TextField label="Phone" value={draft.phone} onChange={(value) => setDraft({ ...draft, phone: value })} />
          <TextField label="Contact person" value={draft.contact_name} onChange={(value) => setDraft({ ...draft, contact_name: value })} />
          <TextField label="Contact role" value={draft.contact_role} onChange={(value) => setDraft({ ...draft, contact_role: value })} />
          <TextField label="Meeting date" type="datetime-local" value={draft.meeting_at} onChange={(value) => setDraft({ ...draft, meeting_at: value })} />
          <TextField label="Meeting details" value={draft.meeting_details} onChange={(value) => setDraft({ ...draft, meeting_details: value })} />
        </fieldset>
        <button
          className="sales-lead-submit mt-4 h-11 bg-[#756963] px-5 text-sm font-bold uppercase tracking-[0.14em] text-white disabled:opacity-50"
          disabled={!canEdit || saving === `lead-${lead.id}`}
          type="submit"
        >
          Save lead
        </button>
        {!canEdit && (
          <p className="mt-3 text-sm text-[#716b67]">
            Only the assigned owner, Founder/Admin or approved Sales Manager can edit this lead.
          </p>
        )}
      </form>

      {!editOnly && <ActivityLogger
        canEdit={canEdit}
        lead={lead}
        onLogActivity={onLogActivity}
        saving={saving === `activity-${lead.id}`}
      />}

      <div className="grid grid-cols-[1fr_0.85fr] gap-5 max-[1050px]:grid-cols-1">
        <Panel title="Activity History">
          <div className="grid gap-3">
            {activities.map((activity) => (
              <ActivityCard activity={activity} key={activity.id} profiles={profiles} />
            ))}
            {activities.length === 0 && <EmptyState text="No activity yet. Log the first call, WhatsApp, email or meeting." />}
          </div>
        </Panel>

        <Panel title="Reminders & Assignment History">
          <div className="grid gap-3">
            {reminders.slice(0, 4).map((reminder) => (
              <div className="border border-[#dedbd8] bg-white p-4" key={reminder.id}>
                <p className="text-sm font-bold">{reminder.status === "open" ? "Open reminder" : reminder.status}</p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
                  Due {formatDate(reminder.due_at)}
                </p>
                {reminder.note && <p className="mt-2 text-sm text-[#6f6f6f]">{reminder.note}</p>}
              </div>
            ))}
            {assignmentHistory.slice(0, 5).map((entry) => (
              <div className="border border-[#dedbd8] bg-[#faf9f8] p-4" key={entry.id}>
                <p className="text-sm font-bold">Owner change</p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
                  {ownerName(entry.old_owner, profiles)} → {ownerName(entry.new_owner, profiles)} · {formatDateTime(entry.changed_at)}
                </p>
                {entry.reason && <p className="mt-2 text-sm text-[#6f6f6f]">{entry.reason}</p>}
              </div>
            ))}
            {reminders.length === 0 && assignmentHistory.length === 0 && <EmptyState text="No reminders or assignment changes yet." />}
          </div>
        </Panel>
      </div>
    </section>
  );
}

function ActivityLogger({
  initialAction,
  canEdit,
  lead,
  onLogActivity,
  saving,
}: {
  initialAction?: string;
  canEdit: boolean;
  lead: SalesLead;
  onLogActivity: (input: {
    activityType: ActivityType;
    followUpAt: string | null;
    followUpStatus: string;
    leadId: string;
    note: string;
    outcome: ActivityOutcome;
  }) => Promise<boolean>;
  saving: boolean;
}) {
  const preset = quickActivityActions.find(action => action.label === initialAction);
  const scheduling = initialAction === "Schedule follow-up";
  const [activityType, setActivityType] = useState<ActivityType>(preset?.type ?? (scheduling ? "Other" : "WhatsApp Sent"));
  const [outcome, setOutcome] = useState<ActivityOutcome>(preset?.outcome ?? (scheduling ? "Other" : "Interested"));
  const [followUpChoice, setFollowUpChoice] = useState(initialAction === "Schedule follow-up" ? "custom" : preset?.followUpChoice ?? "5");
  const [customFollowUp, setCustomFollowUp] = useState("");
  const [followUpStatus, setFollowUpStatus] = useState(preset?.followUpStatus ?? "Follow-up Needed");
  const [note, setNote] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = await onLogActivity({
      activityType,
      followUpAt: resolveFollowUp(followUpChoice, customFollowUp),
      followUpStatus: followUpChoice === "none" ? "No follow-up" : followUpStatus,
      leadId: lead.id,
      note,
      outcome,
    });
    if (saved) setNote("");
  }

  if (initialAction === "Add Note") return <form onSubmit={submit} className="grid gap-2">
    <label className="grid gap-2">Note<textarea required value={note} onChange={event => setNote(event.target.value)} rows={3} /></label>
    <button type="submit" className="leads-primary" disabled={!canEdit || saving || !note.trim()}>{saving ? "Saving…" : "Save note"}</button>
  </form>;

  return (
    <form className="border border-[#dedbd8] bg-white p-5" onSubmit={submit}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold tracking-[-0.03em]">Log Activity</h3>
          <p className="mt-2 text-sm text-[#6f6f6f]">
            Record each contact using structured fields and a short note. History is appended, not overwritten.
          </p>
        </div>
        <div className="flex max-w-[520px] flex-wrap justify-end gap-2">
          {quickActivityActions.map((action) => (
            <button
              className="h-10 border border-[#d6d2cf] px-3 text-xs font-bold uppercase tracking-[0.1em] disabled:opacity-50"
              disabled={!canEdit || saving}
              key={action.label}
              onClick={() => {
                setActivityType(action.type);
                setOutcome(action.outcome);
                setFollowUpChoice(action.followUpChoice);
                setFollowUpStatus(action.followUpStatus);
              }}
              type="button"
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      <fieldset className="mt-5 grid grid-cols-2 gap-3 max-[780px]:grid-cols-1" disabled={!canEdit}>
        <SelectField label="Activity type" value={activityType} onChange={(value) => setActivityType(value as ActivityType)} options={activityTypes} />
        <SelectField label="Contact outcome" value={outcome} onChange={(value) => setOutcome(value as ActivityOutcome)} options={activityOutcomes} />
        <SelectField
          label="Next follow-up"
          value={followUpChoice}
          onChange={setFollowUpChoice}
          options={["tomorrow", "3", "5", "7", "custom", "none"]}
          optionLabels={{
            "3": "In 3 days",
            "5": "In 5 days",
            "7": "In 7 days",
            custom: "Custom date",
            none: "No follow-up",
            tomorrow: "Tomorrow",
          }}
        />
        {followUpChoice === "custom" ? (
          <TextField label="Next follow-up date" required type="date" value={customFollowUp} onChange={setCustomFollowUp} />
        ) : (
          <TextField label="Follow-up status" value={followUpStatus} onChange={setFollowUpStatus} />
        )}
        <label className="col-span-2 grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67] max-[780px]:col-span-1">
          Notes
          <textarea
            className="min-h-[110px] border border-[#d6d2cf] bg-white p-3 text-sm outline-none focus:border-[#776b65]"
            onChange={(event) => setNote(event.target.value)}
            placeholder="Spoke with the manager. They are interested in learning more..."
            value={note}
          />
        </label>
      </fieldset>
      <button
        className="mt-4 h-11 bg-[#756963] px-5 text-sm font-bold uppercase tracking-[0.14em] text-white disabled:opacity-50"
        disabled={!canEdit || saving}
        type="submit"
      >
        {saving ? "Saving..." : "Save Activity"}
      </button>
    </form>
  );
}

function ActivitiesView({
  activities,
  leads,
  onCancel,
  onComplete,
  onReschedule,
  onSelectLead,
  profiles,
  reminders,
  saving,
}: {
  activities: SalesActivity[];
  leads: SalesLead[];
  onCancel: (reminderId: string) => void;
  onComplete: (reminderId: string) => void;
  onReschedule: (reminderId: string, dueAt: string) => void;
  onSelectLead: (id: string) => void;
  profiles: SalesProfile[];
  reminders: SalesReminder[];
  saving: string;
}) {
  const openReminders = reminders.filter((reminder) => reminder.status === "open");
  return (
    <section className="mt-6 grid grid-cols-[0.95fr_1.05fr] gap-5 max-[1050px]:grid-cols-1">
      <Panel title="Follow-ups & reminders">
        <div className="grid gap-3">
          {openReminders.map((reminder) => {
            const lead = leads.find((item) => item.id === reminder.lead_id);
            return (
              <ReminderCard
                key={reminder.id}
                lead={lead}
                onCancel={onCancel}
                onComplete={onComplete}
                onReschedule={onReschedule}
                onSelectLead={onSelectLead}
                profiles={profiles}
                reminder={reminder}
                saving={saving === `reminder-${reminder.id}`}
              />
            );
          })}
          {openReminders.length === 0 && <EmptyState text="No open reminders." />}
        </div>
      </Panel>

      <Panel title="Activity feed">
        <div className="grid gap-3">
          {activities.map((activity) => (
            <button
              className="text-left"
              key={activity.id}
              onClick={() => onSelectLead(activity.lead_id)}
              type="button"
            >
              <ActivityCard activity={activity} lead={leads.find((item) => item.id === activity.lead_id)} profiles={profiles} />
            </button>
          ))}
          {activities.length === 0 && <EmptyState text="No activity logged yet." />}
        </div>
      </Panel>
    </section>
  );
}

function AdminSalesView({
  activities,
  audit,
  canManageUsers,
  canSeeTeam,
  leads,
  onCreateEmployee,
  onUpdateEmployee,
  profiles,
  saving,
}: {
  activities: SalesActivity[];
  audit: SalesAuditLog[];
  canManageUsers: boolean;
  canSeeTeam: boolean;
  leads: SalesLead[];
  onCreateEmployee: (event: FormEvent<HTMLFormElement>) => void;
  onUpdateEmployee: (id: string, patch: Partial<SalesProfile>) => void;
  profiles: SalesProfile[];
  saving: string;
}) {
  const duplicates = findDuplicateWarnings(leads);
  const outcomeRows = countByActivityOutcome(activities);

  if (!canSeeTeam) {
    return (
      <section className="mt-6 border border-[#dedbd8] bg-white p-6">
        <EmptyState text="Admin Panel is available to Founders/Admins and Sales Managers." />
      </section>
    );
  }

  return (
    <section className="mt-6 grid gap-5">
      <div className="grid grid-cols-[1fr_1fr] gap-5 max-[1100px]:grid-cols-1">
        <Panel title="Employee accounts">
          {canManageUsers ? (
            <form className="grid gap-3 border border-[#dedbd8] bg-[#faf9f8] p-4" onSubmit={onCreateEmployee}>
              <div className="grid grid-cols-2 gap-3 max-[760px]:grid-cols-1">
                <TextField label="Full name" name="full_name" required />
                <TextField label="Email" name="email" required type="email" />
                <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
                  Role
                  <select className="field-control rounded-none bg-white" name="role">
                    {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-3 self-end text-sm font-semibold">
                  <input className="h-4 w-4" name="can_reassign_leads" type="checkbox" />
                  Can reassign leads
                </label>
              </div>
              <button
                className="h-11 bg-[#756963] px-5 text-sm font-bold uppercase tracking-[0.14em] text-white disabled:opacity-50"
                disabled={saving === "employee"}
                type="submit"
              >
                Create employee profile
              </button>
            </form>
          ) : (
            <p className="text-sm text-[#6f6f6f]">Only Founder/Admin can create, deactivate or reactivate employees.</p>
          )}

          <div className="mt-4 grid gap-3">
            {profiles.map((employee) => (
              <EmployeeAccountRow
                canManageUsers={canManageUsers}
                employee={employee}
                key={employee.id}
                onUpdateEmployee={onUpdateEmployee}
                saving={saving === `employee-${employee.id}`}
              />
            ))}
          </div>
        </Panel>

        <Panel title="Reporting">
          <div className="grid grid-cols-2 gap-3 max-[620px]:grid-cols-1">
            <ReportBlock title="By employee" rows={countByOwner(leads, profiles)} />
            <ReportBlock title="By category" rows={countBy(leads, "category")} />
            <ReportBlock title="By status" rows={countBy(leads, "status")} />
            <ReportBlock title="By outcome" rows={outcomeRows} empty="No activity outcomes logged yet." />
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-[0.9fr_1.1fr] gap-5 max-[1100px]:grid-cols-1">
        <Panel title="Duplicate checks">
          <div className="grid gap-3">
            {duplicates.map((warning) => (
              <div className="border border-[#dedbd8] bg-[#faf9f8] p-4" key={warning.key}>
                <p className="text-sm font-bold">{warning.label}</p>
                <p className="mt-1 text-sm text-[#6f6f6f]">{warning.value}</p>
                <p className="mt-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
                  {warning.leads.map((lead) => lead.business_name).join(" · ")}
                </p>
              </div>
            ))}
            {duplicates.length === 0 && <EmptyState text="No obvious duplicates by website, email, phone or business name." />}
          </div>
        </Panel>

        <Panel title="Audit log">
          <div className="grid gap-3">
            {audit.slice(0, 12).map((entry) => (
              <div className="border border-[#dedbd8] bg-white p-4" key={entry.id}>
                <p className="text-sm font-bold">{entry.action}</p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
                  {entry.entity_type} · {formatDateTime(entry.created_at)} · {ownerName(entry.actor_id, profiles)}
                </p>
              </div>
            ))}
            {audit.length === 0 && <EmptyState text="No audit events yet." />}
          </div>
        </Panel>
      </div>
    </section>
  );
}

function EmployeeAccountRow({
  canManageUsers,
  employee,
  onUpdateEmployee,
  saving,
}: {
  canManageUsers: boolean;
  employee: SalesProfile;
  onUpdateEmployee: (id: string, patch: Partial<SalesProfile>) => void;
  saving: boolean;
}) {
  const [canReassignLeads, setCanReassignLeads] = useState(employee.can_reassign_leads);
  const [fullName, setFullName] = useState(employee.full_name);
  const [role, setRole] = useState<SalesRole>(employee.role);

  useEffect(() => {
    setCanReassignLeads(employee.can_reassign_leads);
    setFullName(employee.full_name);
    setRole(employee.role);
  }, [employee]);

  const normalizedName = fullName.trim();
  const hasProfileChanges =
    normalizedName !== employee.full_name ||
    role !== employee.role ||
    canReassignLeads !== employee.can_reassign_leads;

  if (!canManageUsers) {
    return (
      <div className="grid grid-cols-[auto_1fr] items-center gap-3 border border-[#dedbd8] bg-white p-4 max-[680px]:grid-cols-1">
        <InitialsBadge initials={employee.initials || makeInitials(employee.full_name)} />
        <div>
          <p className="font-bold">{employee.full_name}</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
            {employee.email} · {roleLabels[employee.role]} · {employee.active ? "Active" : "Inactive"}
          </p>
          {employee.can_reassign_leads && <p className="mt-1 text-xs text-[#6f6f6f]">Reassignment rights enabled</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[auto_1fr_auto] gap-3 border border-[#dedbd8] bg-white p-4 max-[900px]:grid-cols-1">
      <InitialsBadge initials={employee.initials || makeInitials(employee.full_name)} />
      <div className="grid gap-3">
        <div>
          <p className="font-bold">{employee.email}</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
            {employee.active ? "Active" : "Inactive"} · Identity email is kept read-only
          </p>
        </div>
        <div className="grid grid-cols-[1fr_0.9fr] gap-3 max-[720px]:grid-cols-1">
          <TextField label="Full name" value={fullName} onChange={setFullName} />
          <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
            Role
            <select className="field-control rounded-none bg-white" onChange={(event) => setRole(event.target.value as SalesRole)} value={role}>
              {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <label className="flex items-center gap-3 text-sm font-semibold">
          <input
            checked={canReassignLeads}
            className="h-4 w-4"
            onChange={(event) => setCanReassignLeads(event.target.checked)}
            type="checkbox"
          />
          Can reassign leads
        </label>
      </div>
      <div className="flex flex-col gap-2 max-[900px]:flex-row max-[900px]:flex-wrap">
        <button
          className="h-9 bg-[#756963] px-3 text-xs font-bold text-white disabled:opacity-50"
          disabled={!hasProfileChanges || !normalizedName || saving}
          onClick={() => onUpdateEmployee(employee.id, {
            can_reassign_leads: canReassignLeads,
            full_name: normalizedName,
            initials: makeInitials(normalizedName),
            role,
          })}
          type="button"
        >
          Save profile
        </button>
        <button
          className="h-9 border border-[#d6d2cf] px-3 text-xs font-bold disabled:opacity-50"
          disabled={saving}
          onClick={() => onUpdateEmployee(employee.id, { active: !employee.active })}
          type="button"
        >
          {employee.active ? "Deactivate" : "Reactivate"}
        </button>
      </div>
    </div>
  );
}

function ReminderCard({
  lead,
  onCancel,
  onComplete,
  onReschedule,
  onSelectLead,
  profiles,
  reminder,
  saving,
}: {
  lead?: SalesLead;
  onCancel: (reminderId: string) => void;
  onComplete: (reminderId: string) => void;
  onReschedule: (reminderId: string, dueAt: string) => void;
  onSelectLead: (id: string) => void;
  profiles: SalesProfile[];
  reminder: SalesReminder;
  saving: boolean;
}) {
  const [date, setDate] = useState("");
  return (
    <div className="border border-[#dedbd8] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button className="text-left" onClick={() => lead && onSelectLead(lead.id)} type="button">
          <p className="text-sm font-bold">{lead?.business_name ?? "Unknown lead"}</p>
          <p className={`mt-1 text-xs font-semibold uppercase tracking-[0.12em] ${isOverdue(reminder.due_at) ? "text-[#9b372b]" : "text-[#716b67]"}`}>
            Due {formatDate(reminder.due_at)} · {ownerName(reminder.assigned_to, profiles)}
          </p>
          {reminder.note && <p className="mt-2 text-sm text-[#6f6f6f]">{reminder.note}</p>}
        </button>
        <div className="flex flex-wrap gap-2">
          <button className="h-9 bg-[#756963] px-3 text-xs font-bold text-white disabled:opacity-50" disabled={saving} onClick={() => onComplete(reminder.id)} type="button">
            Complete
          </button>
          <button className="h-9 border border-[#d6d2cf] px-3 text-xs font-bold disabled:opacity-50" disabled={saving} onClick={() => onCancel(reminder.id)} type="button">
            Cancel
          </button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <input className="field-control rounded-none bg-white" onChange={(event) => setDate(event.target.value)} type="date" value={date} />
        <button className="h-[46px] border border-[#d6d2cf] px-3 text-xs font-bold disabled:opacity-50" disabled={!date || saving} onClick={() => onReschedule(reminder.id, date)} type="button">
          Reschedule
        </button>
      </div>
    </div>
  );
}

function ActivityCard({
  activity,
  lead,
  profiles,
}: {
  activity: SalesActivity;
  lead?: SalesLead;
  profiles: SalesProfile[];
}) {
  const employee = profiles.find((item) => item.id === activity.employee_id);
  return (
    <div className="border border-[#dedbd8] bg-white p-4">
      <p className="text-sm font-bold">
        {activity.activity_type}
        {lead ? ` · ${lead.business_name}` : ""}
      </p>
      <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-[#716b67]">
        {formatDateTime(activity.created_at)} · Outcome: {activity.outcome} · Added by {employee?.initials ?? "Team"}
      </p>
      {activity.next_follow_up_at && (
        <p className="mt-2 text-sm font-semibold text-[#121212]">
          Next follow-up: {formatDate(activity.next_follow_up_at)}
        </p>
      )}
      {activity.note && <p className="mt-2 text-sm leading-6 text-[#6f6f6f]">{activity.note}</p>}
    </div>
  );
}

function PipelineGrid({ leads }: { leads: SalesLead[] }) {
  const rows = leadStatuses.map((status) => [status, leads.filter((lead) => lead.status === status).length] as const);
  return (
    <div className="grid grid-cols-2 gap-2 max-[620px]:grid-cols-1">
      {rows.map(([status, count]) => (
        <div className="border border-[#dedbd8] bg-white p-3" key={status}>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">{status}</p>
          <p className="mt-2 text-2xl font-semibold">{count}</p>
        </div>
      ))}
    </div>
  );
}

function ReportBlock({ empty, rows, title }: { empty?: string; rows: [string, number][]; title: string }) {
  return (
    <div className="border border-[#dedbd8] bg-white p-4">
      <h3 className="text-sm font-bold">{title}</h3>
      <div className="mt-3 grid gap-2">
        {rows.map(([label, count]) => (
          <div className="flex items-center justify-between gap-3 text-sm" key={label}>
            <span className="text-[#6f6f6f]">{label}</span>
            <strong>{count}</strong>
          </div>
        ))}
        {rows.length === 0 && <p className="text-sm text-[#716b67]">{empty ?? "No data yet."}</p>}
      </div>
    </div>
  );
}

function StatCard({ label, tone = "default", value }: { label: string; tone?: "default" | "red"; value: number | string }) {
  return (
    <div className="sales-stat border border-[#dedbd8] bg-white p-5">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">{label}</p>
      <p className={`mt-3 text-4xl font-semibold tracking-[-0.04em] ${tone === "red" ? "text-[#9b372b]" : ""}`}>
        {value}
      </p>
    </div>
  );
}

function Panel({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="sales-panel-card border border-[#dedbd8] bg-[#faf9f8] p-5">
      <h2 className="mb-4 text-xl font-semibold tracking-[-0.03em]">{title}</h2>
      {children}
    </section>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="sales-empty border border-dashed border-[#d6d2cf] bg-white p-5 text-sm text-[#6f6f6f]">
      {text}
    </div>
  );
}

function TextField({
  label,
  name,
  onChange,
  required,
  type = "text",
  value,
}: {
  label: string;
  name?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  type?: string;
  value?: string;
}) {
  return (
    <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
      {label}
      <input
        className="field-control rounded-none bg-white"
        name={name}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
        required={required}
        type={type}
        value={value}
      />
    </label>
  );
}

function SelectField<T extends readonly string[]>({
  label,
  onChange,
  optionLabels,
  options,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  optionLabels?: Record<string, string>;
  options: T;
  value: string;
}) {
  return (
    <label className="grid gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">
      {label}
      <select className="field-control rounded-none bg-white" onChange={(event) => onChange(event.target.value)} value={value}>
        {options.map((option) => (
          <option key={option} value={option}>
            {optionLabels?.[option] ?? option}
          </option>
        ))}
      </select>
    </label>
  );
}

function OwnerBadge({ owner }: { owner?: SalesProfile }) {
  if (!owner) {
    return <span className="inline-flex h-8 items-center border border-[#d6d2cf] px-3 text-xs font-bold uppercase tracking-[0.12em] text-[#716b67]">Unassigned</span>;
  }
  return (
    <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#121212]">
      <InitialsBadge initials={owner.initials || makeInitials(owner.full_name)} />
      {owner.full_name}
    </span>
  );
}

function InitialsBadge({ initials }: { initials: string }) {
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#121212] text-xs font-bold text-white">
      {initials.slice(0, 2).toUpperCase()}
    </span>
  );
}

function buildDashboard(data: SalesData, profile: SalesProfile | null, canSeeTeam: boolean) {
  const today = new Date();
  const visibleReminders = canSeeTeam
    ? data.reminders
    : data.reminders.filter((reminder) => reminder.assigned_to === profile?.id);
  const visibleLeads = canSeeTeam ? data.leads : data.leads.filter((lead) => lead.assigned_to === profile?.id);
  const openReminders = visibleReminders.filter((reminder) => reminder.status === "open");
  const dueToday = openReminders.filter((reminder) => isSameDay(reminder.due_at, today));
  const overdue = openReminders.filter((reminder) => isOverdue(reminder.due_at));
  const upcomingMeetings = visibleLeads
    .filter((lead) => lead.meeting_at && new Date(lead.meeting_at) >= startOfToday())
    .sort((a, b) => new Date(a.meeting_at ?? "").getTime() - new Date(b.meeting_at ?? "").getTime());
  const currentClients = visibleLeads.filter((lead) =>
    lead.category === "Current Clients / Existing Accounts" || lead.status === "Won",
  );

  return {
    currentClients,
    dueToday,
    overdue,
    personalLeads: data.leads.filter((lead) => lead.assigned_to === profile?.id),
    schedule: [...openReminders].sort((a,b) => Date.parse(a.due_at) - Date.parse(b.due_at)),
    recentActivities: data.activities.filter((activity) =>
      canSeeTeam || visibleLeads.some((lead) => lead.id === activity.lead_id),
    ),
    unassigned: data.leads.filter((lead) => !lead.assigned_to && lead.status !== "Won" && lead.status !== "Lost"),
    upcomingMeetings,
  };
}

function filterLeads(
  leads: SalesLead[],
  filters: {
    category: string;
    followUp: string;
    location: string;
    owner: string;
    priority: string;
    query: string;
    status: string;
  },
) {
  const needle = filters.query.trim().toLowerCase();
  return leads
    .filter((lead) => {
      if (filters.category !== "all" && lead.category !== filters.category) return false;
      if (filters.status !== "all" && lead.status !== filters.status) return false;
      if (filters.priority !== "all" && lead.priority !== filters.priority) return false;
      if (filters.owner === "unassigned" && lead.assigned_to) return false;
      if (filters.owner !== "all" && filters.owner !== "unassigned" && lead.assigned_to !== filters.owner) return false;
      if (filters.location && !`${lead.location ?? ""}`.toLowerCase().includes(filters.location.toLowerCase())) return false;
      if (filters.followUp === "none" && lead.next_follow_up_at) return false;
      if (filters.followUp === "due" && (!lead.next_follow_up_at || new Date(lead.next_follow_up_at) > endOfToday())) return false;
      if (!needle) return true;
      return [
        lead.business_name,
        lead.category,
        lead.status,
        lead.location,
        lead.website,
        lead.email,
        lead.phone,
        lead.contact_name,
        lead.contact_role,
        lead.instagram_handle,
      ].some((value) => `${value ?? ""}`.toLowerCase().includes(needle));
    })
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
}

function normalizeLeadPayload(draft: typeof initialLeadDraft) {
  return {
    business_name: draft.business_name.trim(),
    category: draft.category,
    contact_name: nullIfBlank(draft.contact_name),
    contact_role: nullIfBlank(draft.contact_role),
    email: nullIfBlank(draft.email),
    location: nullIfBlank(draft.location),
    meeting_at: draft.meeting_at ? fromDatetimeLocal(draft.meeting_at) : null,
    meeting_details: nullIfBlank(draft.meeting_details),
    phone: nullIfBlank(draft.phone),
    priority: draft.priority,
    status: draft.status,
    website: nullIfBlank(draft.website),
  };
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

async function signUp(email: string, password: string, redirectPath: string) {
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
          typeof window === "undefined" ? undefined : `${window.location.origin}${redirectPath}`,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Signup failed: ${response.status}`);
  }

  return response.json();
}

async function bindCurrentSalesProfile(accessToken: string): Promise<SalesProfile> {
  const result = await rpc<SalesProfile | SalesProfile[]>("sales_bind_current_profile", accessToken, {});
  return Array.isArray(result) ? result[0] : result;
}

async function loadSalesData(accessToken: string): Promise<SalesData> {
  const [profiles, leads, activities, reminders, assignmentHistory, audit] = await Promise.all([
    fetchSupabase<SalesProfile>("sales_profiles", accessToken, "select=*&order=full_name.asc"),
    fetchSupabase<SalesLead>("sales_leads", accessToken, "select=*&order=updated_at.desc"),
    fetchSupabase<SalesActivity>("sales_activities", accessToken, "select=*&order=created_at.desc"),
    fetchSupabase<SalesReminder>("sales_reminders", accessToken, "select=*&order=due_at.asc"),
    fetchSupabase<SalesAssignmentHistory>("sales_assignment_history", accessToken, "select=*&order=changed_at.desc"),
    fetchSupabase<SalesAuditLog>("sales_audit_log", accessToken, "select=*&order=created_at.desc"),
  ]);

  return { activities, audit, assignmentHistory, leads, profiles, reminders };
}

async function fetchSupabase<T>(table: string, accessToken: string, query: string): Promise<T[]> {
  const response = await fetch(`${SUPABASE_URL}/rest/${table}?${query}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Read failed: ${response.status} ${message}`);
  }

  return response.json();
}

async function insertSupabase<T>(table: string, accessToken: string, payload: Record<string, unknown>): Promise<T[]> {
  const response = await fetch(`${SUPABASE_URL}/rest/${table}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Insert failed: ${response.status} ${message}`);
  }

  return response.json();
}

async function updateSupabase<T>(
  table: string,
  id: string,
  accessToken: string,
  payload: Record<string, unknown>,
): Promise<T[]> {
  const response = await fetch(`${SUPABASE_URL}/rest/${table}?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Update failed: ${response.status} ${message}`);
  }

  return response.json();
}

async function rpc<T>(functionName: string, accessToken: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${SUPABASE_URL}/rest/rpc/${functionName}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`RPC failed: ${response.status} ${message}`);
  }

  return response.json();
}

function countBy<T extends keyof SalesLead>(leads: SalesLead[], key: T): [string, number][] {
  const counts = new Map<string, number>();
  leads.forEach((lead) => counts.set(String(lead[key] ?? "Unknown"), (counts.get(String(lead[key] ?? "Unknown")) ?? 0) + 1));
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
}

function countByOwner(leads: SalesLead[], profiles: SalesProfile[]): [string, number][] {
  const counts = new Map<string, number>();
  leads.forEach((lead) => {
    const label = ownerName(lead.assigned_to, profiles);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  });
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
}

function countByActivityOutcome(activities: SalesActivity[]): [string, number][] {
  const counts = new Map<string, number>();
  activities.forEach((activity) => {
    counts.set(activity.outcome, (counts.get(activity.outcome) ?? 0) + 1);
  });
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
}

function findLeadDuplicate(leads: SalesLead[], payload: ReturnType<typeof normalizeLeadPayload>) {
  const checks: Array<{
    reason: string;
    leadValue: (lead: SalesLead) => string | null;
    payloadValue: string | null;
  }> = [
    {
      reason: "business name",
      leadValue: (lead) => lead.business_name,
      payloadValue: payload.business_name,
    },
    {
      reason: "website",
      leadValue: (lead) => lead.website,
      payloadValue: payload.website,
    },
    {
      reason: "email",
      leadValue: (lead) => lead.email,
      payloadValue: payload.email,
    },
    {
      reason: "phone",
      leadValue: (lead) => lead.phone,
      payloadValue: payload.phone,
    },
  ];

  for (const check of checks) {
    const value = normalizeDuplicateValue(check.payloadValue, check.reason === "phone");
    if (!value) continue;

    const lead = leads.find((item) => normalizeDuplicateValue(check.leadValue(item), check.reason === "phone") === value);
    if (lead) return { lead, reason: check.reason };
  }

  return null;
}

function findDuplicateWarnings(leads: SalesLead[]) {
  const fields: Array<[keyof SalesLead, string]> = [
    ["business_name", "Business name"],
    ["website", "Website"],
    ["email", "Email"],
    ["phone", "Phone"],
  ];
  const warnings: Array<{ key: string; label: string; leads: SalesLead[]; value: string }> = [];

  fields.forEach(([field, label]) => {
    const groups = new Map<string, SalesLead[]>();
    leads.forEach((lead) => {
      const value = normalizeDuplicateValue(lead[field], field === "phone");
      if (!value) return;
      groups.set(value, [...(groups.get(value) ?? []), lead]);
    });
    groups.forEach((items, value) => {
      if (items.length > 1) {
        warnings.push({ key: `${field}-${value}`, label, leads: items, value });
      }
    });
  });

  return warnings.slice(0, 12);
}

function normalizeDuplicateValue(value: unknown, phone = false) {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (!normalized) return "";
  return phone ? normalized.replace(/[^0-9+]/g, "") : normalized;
}

function ownerName(ownerId: string | null, profiles: SalesProfile[]) {
  if (!ownerId) return "Unassigned";
  return profiles.find((profile) => profile.id === ownerId)?.full_name ?? "Unknown owner";
}

function makeInitials(value: string) {
  return value
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "N5";
}

function priorityClass(priority: LeadPriority) {
  const base = "inline-flex h-7 items-center border px-2 text-xs font-bold uppercase tracking-[0.12em]";
  if (priority === "Urgent") return `${base} border-[#9b372b] text-[#9b372b]`;
  if (priority === "High") return `${base} border-[#776b65] text-[#8a6f22]`;
  return `${base} border-[#d6d2cf] text-[#716b67]`;
}

function nullIfBlank(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function formatDate(value?: string | null) {
  if (!value) return "None";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatDateTime(value?: string | null) {
  if (!value) return "None";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function fromDatetimeLocal(value: string) {
  return new Date(value).toISOString();
}

function toDatetimeLocal(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function fromDateOnly(value: string) {
  const date = new Date(`${value}T09:00:00`);
  return date.toISOString();
}

function resolveFollowUp(choice: string, customFollowUp: string) {
  if (choice === "none") return null;
  if (choice === "custom") return customFollowUp ? fromDateOnly(customFollowUp) : null;
  const days = choice === "tomorrow" ? 1 : Number(choice);
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(9, 0, 0, 0);
  return date.toISOString();
}

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function endOfToday() {
  const date = new Date();
  date.setHours(23, 59, 59, 999);
  return date;
}

function isSameDay(value: string, target: Date) {
  const date = new Date(value);
  return date >= startOfToday() && date <= endOfToday() && date.toDateString() === target.toDateString();
}

function isOverdue(value: string) {
  return new Date(value) < startOfToday();
}
