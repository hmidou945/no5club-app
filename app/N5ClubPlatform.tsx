"use client";

import { useMemo, useState } from "react";

type Path = "entry" | "creator" | "business" | "done";
type SubmitState = "idle" | "submitting" | "error";

type CreatorForm = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location: string;
  nationality: string;
  socialHandles: Record<string, string>;
  followers: string;
  avgStoryViews: string;
  avgReelViews: string;
  engagementRate: string;
  audienceGender: string;
  rates: Record<string, string>;
  availability: string;
};

type BusinessForm = {
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  budget: string;
  notes: string;
};

const creatorSteps = [
  {
    eyebrow: "1 / 7",
    title: "What best describes you?",
    helper: "Select all that apply.",
    kind: "chips",
    options: ["Influencer", "Model", "UGC Creator", "Content Creator", "Blogger", "Other"],
    selected: ["Influencer"],
  },
  {
    eyebrow: "2 / 7",
    title: "What are you interested in?",
    helper: "Select all that apply.",
    kind: "chips",
    options: [
      "Beauty",
      "Aesthetics",
      "Wellness",
      "Pilates",
      "Yoga",
      "Fitness",
      "Recovery",
      "Longevity",
      "Skincare",
      "Hair",
      "Spa",
      "Fashion",
      "Lifestyle",
      "Hospitality",
    ],
    selected: ["Beauty", "Wellness", "Pilates"],
  },
  {
    eyebrow: "3 / 7",
    title: "Which platforms are you active on?",
    helper: "Select all that apply.",
    kind: "platforms",
    options: ["Instagram", "TikTok", "YouTube", "Snapchat"],
    selected: ["Instagram", "TikTok"],
  },
  {
    eyebrow: "4 / 7",
    title: "Tell us about yourself",
    helper: "",
    kind: "identity",
  },
  {
    eyebrow: "5 / 7",
    title: "Your social media insights",
    helper: "Keep your profile up to date.",
    kind: "insights",
  },
  {
    eyebrow: "6 / 7",
    title: "Your rates",
    helper: "Add your standard rates or upload your rate card.",
    kind: "rates",
  },
  {
    eyebrow: "7 / 7",
    title: "What type of collaborations?",
    helper: "Select all that apply.",
    kind: "collaborations",
    options: ["Paid", "Gifted", "UGC", "Model", "Events", "Shooting", "Long-Term"],
    selected: ["Paid", "UGC"],
  },
] as const;

const businessCategories = ["Clinic", "Wellness", "Pilates", "Fitness", "Beauty", "Hospitality", "Other"];
const businessNeeds = ["Influencers", "Models", "UGC Creators", "Content Creators"];
const nationalities = [
  { code: "ae", label: "Emirati" },
  { code: "fr", label: "French" },
  { code: "ma", label: "Moroccan" },
  { code: "dz", label: "Algerian" },
  { code: "tn", label: "Tunisian" },
  { code: "lb", label: "Lebanese" },
  { code: "eg", label: "Egyptian" },
  { code: "sa", label: "Saudi" },
  { code: "gb", label: "British" },
  { code: "us", label: "American" },
  { code: "ca", label: "Canadian" },
  { code: "it", label: "Italian" },
  { code: "es", label: "Spanish" },
  { code: "de", label: "German" },
  { code: "in", label: "Indian" },
  { code: "pk", label: "Pakistani" },
  { code: "ph", label: "Filipino" },
  { code: "other", label: "Other" },
];
const SUPABASE_URL = "https://fotjydzlbfmyqkviywjo.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_OxbF0TcwrFz4eyHqueyPPQ_lgpgBxud";

export function N5ClubPlatform() {
  const [path, setPath] = useState<Path>("entry");
  const [creatorStep, setCreatorStep] = useState(0);
  const [creatorSelections, setCreatorSelections] = useState<Record<number, string[]>>(() =>
    Object.fromEntries(
      creatorSteps.map((step, index) => [
        index,
        "selected" in step ? [...step.selected] : [],
      ]),
    ),
  );
  const [businessCategoriesSelected, setBusinessCategoriesSelected] = useState(["Clinic"]);
  const [businessNeedsSelected, setBusinessNeedsSelected] = useState(["Influencers"]);
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [creatorForm, setCreatorForm] = useState<CreatorForm>({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    location: "Dubai, UAE",
    nationality: "",
    socialHandles: {
      Instagram: "",
      TikTok: "",
      YouTube: "",
      Snapchat: "",
    },
    followers: "",
    avgStoryViews: "",
    avgReelViews: "",
    engagementRate: "",
    audienceGender: "",
    rates: {
      instagramStory: "",
      instagramReel: "",
      ugcOneVideo: "",
      ugcThreeVideos: "",
      modelHourly: "",
      modelHalfDay: "",
    },
    availability: "Available",
  });
  const [businessForm, setBusinessForm] = useState<BusinessForm>({
    companyName: "",
    contactName: "",
    email: "",
    phone: "",
    budget: "",
    notes: "",
  });

  const currentStep = creatorSteps[creatorStep];
  const isCreator = path === "creator";

  const headerLabel = useMemo(() => {
    if (path === "business") return "BUSINESS";
    if (path === "done") return "DONE";
    if (isCreator) return currentStep.eyebrow;
    return "START";
  }, [currentStep.eyebrow, isCreator, path]);

  async function advanceCreator() {
    if (creatorStep >= creatorSteps.length - 1) {
      await submitCreatorApplication();
      return;
    }
    setCreatorStep((step) => step + 1);
  }

  function goBack() {
    if (path === "creator" && creatorStep > 0) {
      setCreatorStep((step) => step - 1);
      return;
    }
    if (path !== "entry") {
      setPath("entry");
      setCreatorStep(0);
    }
  }

  function toggleCreatorOption(option: string) {
    setCreatorSelections((current) => toggleSelection(current, creatorStep, option));
  }

  function updateCreatorField<K extends keyof CreatorForm>(field: K, value: CreatorForm[K]) {
    setCreatorForm((current) => ({ ...current, [field]: value }));
  }

  function updateBusinessField<K extends keyof BusinessForm>(field: K, value: BusinessForm[K]) {
    setBusinessForm((current) => ({ ...current, [field]: value }));
  }

  async function submitCreatorApplication() {
    setSubmitState("submitting");
    try {
      const profilePhotoPath = profilePhotoFile
        ? await uploadSupabaseFile("creator-uploads", createUploadPath(profilePhotoFile), profilePhotoFile)
        : null;

      const payload: Record<string, unknown> = {
        first_name: creatorForm.firstName,
        last_name: creatorForm.lastName,
        email: creatorForm.email,
        phone: creatorForm.phone,
        location: creatorForm.location,
        nationality: creatorForm.nationality,
        creator_types: creatorSelections[0] ?? [],
        interests: creatorSelections[1] ?? [],
        platforms: creatorSelections[2] ?? [],
        social_handles: creatorForm.socialHandles,
        followers: {
          instagram: creatorForm.followers,
        },
        insights: {
          avg_story_views: creatorForm.avgStoryViews,
          avg_reel_views: creatorForm.avgReelViews,
          engagement_rate: creatorForm.engagementRate,
          audience_gender: creatorForm.audienceGender,
        },
        rates: creatorForm.rates,
        collaboration_types: creatorSelections[6] ?? [],
        availability: creatorForm.availability,
      };

      if (profilePhotoPath) {
        payload.profile_photo_path = profilePhotoPath;
      }

      await insertSupabaseRow("creator_applications", payload);
      setSubmitState("idle");
      setPath("done");
    } catch (error) {
      console.error(error);
      setSubmitState("error");
    }
  }

  async function submitBusinessRequest() {
    setSubmitState("submitting");
    try {
      await insertSupabaseRow("business_requests", {
        company_name: businessForm.companyName,
        contact_name: businessForm.contactName,
        email: businessForm.email,
        phone: businessForm.phone,
        category: businessCategoriesSelected,
        needs: businessNeedsSelected,
        budget: businessForm.budget,
        notes: businessForm.notes,
      });
      setSubmitState("idle");
      setPath("done");
    } catch (error) {
      console.error(error);
      setSubmitState("error");
    }
  }

  return (
    <main className={path === "entry" ? "platform-shell entry-mode" : "platform-shell"}>
      <div className="desktop-platform-layout">
        <aside className="desktop-brand-panel" aria-label="Nº5 CLUB platform overview">
          {path === "entry" ? <DesktopHomePanel /> : <DesktopFlowPanel />}
        </aside>

        <section className="phone-stage" aria-label="Nº5 CLUB member platform preview">
          <div className="phone-frame">
            <div className="phone-notch" />
            <header className="platform-header">
              <button
                aria-label="Back"
                className="logo-button"
                onClick={goBack}
                type="button"
              >
                <Logo />
              </button>
              <span className="screen-state">{headerLabel}</span>
            </header>

            <div className="screen-content">
              {path === "entry" && (
                <EntryScreen
                  onBusiness={() => setPath("business")}
                  onCreator={() => {
                    setCreatorStep(0);
                    setPath("creator");
                  }}
                />
              )}

              {path === "creator" && (
                <CreatorStepScreen
                  creatorForm={creatorForm}
                  currentStepIndex={creatorStep}
                  onContinue={advanceCreator}
                  onBack={goBack}
                  onProfilePhotoChange={setProfilePhotoFile}
                  onUpdateCreator={updateCreatorField}
                  onToggle={toggleCreatorOption}
                  profilePhotoName={profilePhotoFile?.name ?? ""}
                  selected={creatorSelections[creatorStep] ?? []}
                  submitState={submitState}
                  step={currentStep}
                />
              )}

              {path === "business" && (
                <BusinessScreen
                  categoriesSelected={businessCategoriesSelected}
                  businessForm={businessForm}
                  needsSelected={businessNeedsSelected}
                  onContinue={submitBusinessRequest}
                  onUpdateBusiness={updateBusinessField}
                  onToggleCategory={(option) =>
                    setBusinessCategoriesSelected((current) => toggleListSelection(current, option))
                  }
                  onToggleNeed={(option) =>
                    setBusinessNeedsSelected((current) => toggleListSelection(current, option))
                  }
                  submitState={submitState}
                />
              )}

              {path === "done" && <ConfirmationScreen onReset={() => setPath("entry")} />}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function DesktopHomePanel() {
  return (
    <>
      <Logo />
      <div className="home-editorial-grid" aria-hidden="true">
        <img
          alt=""
          className="home-editorial-main"
          src="/n5club-join-portrait.png"
        />
        <img
          alt=""
          className="home-editorial-card"
          src="/n5club-welcome-card.png"
        />
        <img
          alt=""
          className="home-editorial-card"
          src="/n5club-model-polaroid.png"
        />
      </div>
      <div>
        <p className="desktop-kicker">Nº5 CLUB Platform</p>
        <img
          alt="Nº5 CLUB"
          className="desktop-hero-logo"
          src="/n5club-wordmark.png"
        />
        <p className="desktop-brand-copy">
          Elevating visibility for beauty, lifestyle and premium brands through curated creators.
        </p>
      </div>
    </>
  );
}

function DesktopFlowPanel() {
  return (
    <>
      <Logo />
      <div>
        <p className="desktop-kicker">Member Platform</p>
        <h1>Nº5 CLUB</h1>
        <p className="desktop-brand-copy">
          Creator onboarding, business requests, and internal talent data in one controlled flow.
        </p>
      </div>
      <div className="desktop-flow-list" aria-label="Platform modules">
        {["Entry", "Profile", "Insights", "Rates", "Submit"].map((item, index) => (
          <span className="desktop-flow-item" key={item}>
            <em>{String(index + 1).padStart(2, "0")}</em>
            {item}
          </span>
        ))}
      </div>
    </>
  );
}

function toggleSelection(current: Record<number, string[]>, index: number, option: string) {
  return {
    ...current,
    [index]: toggleListSelection(current[index] ?? [], option),
  };
}

function toggleListSelection(current: string[], option: string) {
  if (current.includes(option)) {
    return current.filter((item) => item !== option);
  }
  return [...current, option];
}

async function insertSupabaseRow(table: string, payload: Record<string, unknown>) {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY;
  const supabaseUrl = rawUrl?.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");

  if (!supabaseUrl || !publishableKey) {
    throw new Error("Missing Supabase public environment variables.");
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/${table}`, {
    method: "POST",
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Supabase insert failed: ${response.status} ${message}`);
  }
}

async function uploadSupabaseFile(bucket: string, path: string, file: File) {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY;
  const supabaseUrl = rawUrl?.replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");

  if (!supabaseUrl || !publishableKey) {
    throw new Error("Missing Supabase public environment variables.");
  }

  const response = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${encodedPath}`, {
    method: "POST",
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
      "Content-Type": file.type || "application/octet-stream",
      "x-upsert": "false",
    },
    body: file,
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Supabase upload failed: ${response.status} ${message}`);
  }

  return path;
}

function createUploadPath(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  return `profile-photos/${Date.now()}-${crypto.randomUUID()}.${extension}`;
}

function Logo() {
  return (
    <span className="n5-logo">
      <img alt="Nº5 CLUB" className="n5-logo-image" src="/n5club-wordmark.png" />
    </span>
  );
}

function EntryScreen({
  onBusiness,
  onCreator,
}: {
  onBusiness: () => void;
  onCreator: () => void;
}) {
  return (
    <section className="entry-screen">
      <div className="entry-brand-visual" aria-hidden="true">
        <img alt="" src="/n5club-join-portrait.png" />
        <img alt="" src="/n5club-welcome-card.png" />
        <img alt="" src="/n5club-model-polaroid.png" />
      </div>
      <div className="entry-logo-block">
        <img
          alt="Nº5 CLUB"
          className="entry-logo-large"
          src="/n5club-wordmark.png"
        />
        <p className="subtitle">Elevating visibility for your brand.</p>
      </div>
      <div className="entry-actions">
        <button className="choice-card light" onClick={onCreator} type="button">
          <strong>I&apos;M A CREATOR</strong>
          <span>Join the curated Nº5 talent network</span>
        </button>
        <button className="choice-card dark" onClick={onBusiness} type="button">
          <strong>I&apos;M A BUSINESS</strong>
          <span>Book premium creators for your brand</span>
        </button>
      </div>
    </section>
  );
}

function CreatorStepScreen({
  creatorForm,
  currentStepIndex,
  onBack,
  onContinue,
  onProfilePhotoChange,
  onToggle,
  onUpdateCreator,
  profilePhotoName,
  selected,
  submitState,
  step,
}: {
  creatorForm: CreatorForm;
  currentStepIndex: number;
  onBack: () => void;
  onContinue: () => void | Promise<void>;
  onProfilePhotoChange: (file: File | null) => void;
  onToggle: (option: string) => void;
  onUpdateCreator: <K extends keyof CreatorForm>(field: K, value: CreatorForm[K]) => void;
  profilePhotoName: string;
  selected: readonly string[];
  submitState: SubmitState;
  step: (typeof creatorSteps)[number];
}) {
  const isLastStep = currentStepIndex === creatorSteps.length - 1;

  return (
    <section className="flow-screen">
      <div className="step-nav" aria-label="Creator form navigation">
        <button
          className="step-nav-button"
          disabled={currentStepIndex === 0 || submitState === "submitting"}
          onClick={onBack}
          type="button"
        >
          Previous
        </button>
        {!isLastStep && (
          <button
            className="step-nav-button"
            disabled={submitState === "submitting"}
            onClick={onContinue}
            type="button"
          >
            Next
          </button>
        )}
      </div>
      <div className="flow-copy">
        <h1>{step.title}</h1>
        {step.helper && <p>{step.helper}</p>}
      </div>

      {step.kind === "chips" && (
        <ChipGroup onToggle={onToggle} options={step.options} selected={selected} />
      )}

      {step.kind === "platforms" && (
        <div className="stacked-flow">
          <ChipGroup onToggle={onToggle} options={step.options} selected={selected} />
          {selected.includes("Instagram") && (
            <FormField
              label="Instagram"
              onChange={(value) =>
                onUpdateCreator("socialHandles", {
                  ...creatorForm.socialHandles,
                  Instagram: value,
                })
              }
              placeholder="@yourusername"
              value={creatorForm.socialHandles.Instagram}
            />
          )}
          {selected.includes("TikTok") && (
            <FormField
              label="TikTok"
              onChange={(value) =>
                onUpdateCreator("socialHandles", {
                  ...creatorForm.socialHandles,
                  TikTok: value,
                })
              }
              placeholder="@yourusername"
              value={creatorForm.socialHandles.TikTok}
            />
          )}
          {selected.includes("YouTube") && (
            <FormField
              label="YouTube"
              onChange={(value) =>
                onUpdateCreator("socialHandles", {
                  ...creatorForm.socialHandles,
                  YouTube: value,
                })
              }
              placeholder="@yourchannel"
              value={creatorForm.socialHandles.YouTube}
            />
          )}
          {selected.includes("Snapchat") && (
            <FormField
              label="Snapchat"
              onChange={(value) =>
                onUpdateCreator("socialHandles", {
                  ...creatorForm.socialHandles,
                  Snapchat: value,
                })
              }
              placeholder="@yourusername"
              value={creatorForm.socialHandles.Snapchat}
            />
          )}
          <p className="muted-note">Fields appear only for the platforms selected above.</p>
        </div>
      )}

      {step.kind === "identity" && (
        <div className="stacked-flow">
          <FormField
            label="First name"
            onChange={(value) => onUpdateCreator("firstName", value)}
            placeholder="Your first name"
            value={creatorForm.firstName}
          />
          <FormField
            label="Last name"
            onChange={(value) => onUpdateCreator("lastName", value)}
            placeholder="Your last name"
            value={creatorForm.lastName}
          />
          <FormField
            label="Email"
            onChange={(value) => onUpdateCreator("email", value)}
            placeholder="you@email.com"
            type="email"
            value={creatorForm.email}
          />
          <FormField
            label="Phone"
            onChange={(value) => onUpdateCreator("phone", value)}
            placeholder="+971..."
            type="tel"
            value={creatorForm.phone}
          />
          <FormField
            label="Location"
            onChange={(value) => onUpdateCreator("location", value)}
            placeholder="Dubai, UAE"
            value={creatorForm.location}
          />
          <NationalitySelect
            onChange={(value) => onUpdateCreator("nationality", value)}
            value={creatorForm.nationality}
          />
          <div>
            <p className="field-label">Profile photo</p>
            <label className="upload-tile photo-upload">
              <input
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => onProfilePhotoChange(event.target.files?.[0] ?? null)}
                type="file"
              />
              <strong>{profilePhotoName ? "PHOTO ADDED" : "+ ADD"}</strong>
              <span>{profilePhotoName || "JPG, PNG or WEBP"}</span>
            </label>
          </div>
        </div>
      )}

      {step.kind === "insights" && (
        <InsightsFields creatorForm={creatorForm} onUpdateCreator={onUpdateCreator} />
      )}
      {step.kind === "rates" && (
        <RatesFields creatorForm={creatorForm} onUpdateCreator={onUpdateCreator} />
      )}

      {step.kind === "collaborations" && (
        <div className="stacked-flow">
          <ChipGroup onToggle={onToggle} options={step.options} selected={selected} />
          <div>
            <p className="field-label">Availability</p>
            <ChipGroup
              onToggle={(option) => onUpdateCreator("availability", option)}
              options={["Available", "Limited", "Not Available"]}
              selected={[creatorForm.availability]}
            />
          </div>
        </div>
      )}

      {submitState === "error" && (
        <p className="submit-error">Submission failed. Please try again.</p>
      )}

      <button
        className="bottom-action"
        disabled={submitState === "submitting"}
        onClick={onContinue}
        type="button"
      >
        {submitState === "submitting"
          ? "SENDING..."
          : step.kind === "collaborations"
            ? "SUBMIT APPLICATION"
            : "CONTINUE"}
      </button>
    </section>
  );
}

function BusinessScreen({
  businessForm,
  categoriesSelected,
  needsSelected,
  onContinue,
  onUpdateBusiness,
  onToggleCategory,
  onToggleNeed,
  submitState,
}: {
  businessForm: BusinessForm;
  categoriesSelected: readonly string[];
  needsSelected: readonly string[];
  onContinue: () => void | Promise<void>;
  onUpdateBusiness: <K extends keyof BusinessForm>(field: K, value: BusinessForm[K]) => void;
  onToggleCategory: (option: string) => void;
  onToggleNeed: (option: string) => void;
  submitState: SubmitState;
}) {
  return (
    <section className="flow-screen">
      <div className="flow-copy">
        <h1>Tell us about your business</h1>
        <p>Select your category.</p>
      </div>
      <ChipGroup
        onToggle={onToggleCategory}
        options={businessCategories}
        selected={categoriesSelected}
      />
      <div className="stacked-flow">
        <FormField
          label="Company"
          onChange={(value) => onUpdateBusiness("companyName", value)}
          placeholder="Company name"
          value={businessForm.companyName}
        />
        <FormField
          label="Contact"
          onChange={(value) => onUpdateBusiness("contactName", value)}
          placeholder="Your name"
          value={businessForm.contactName}
        />
        <FormField
          label="Email"
          onChange={(value) => onUpdateBusiness("email", value)}
          placeholder="you@company.com"
          type="email"
          value={businessForm.email}
        />
        <FormField
          label="Phone"
          onChange={(value) => onUpdateBusiness("phone", value)}
          placeholder="+971..."
          type="tel"
          value={businessForm.phone}
        />
      </div>
      <div className="business-needs">
        <p className="field-label">What are you looking for?</p>
        <div className="pill-grid">
          {businessNeeds.map((need) => (
            <button
              className={needsSelected.includes(need) ? "wide-pill selected" : "wide-pill"}
              key={need}
              onClick={() => onToggleNeed(need)}
              type="button"
            >
              {need}
            </button>
          ))}
        </div>
      </div>
      <FormField
        label="Budget"
        onChange={(value) => onUpdateBusiness("budget", value)}
        placeholder="AED..."
        value={businessForm.budget}
      />
      <FormField
        label="Notes"
        onChange={(value) => onUpdateBusiness("notes", value)}
        placeholder="Campaign details"
        value={businessForm.notes}
      />
      {submitState === "error" && (
        <p className="submit-error">Submission failed. Please try again.</p>
      )}
      <button
        className="bottom-action"
        disabled={submitState === "submitting"}
        onClick={onContinue}
        type="button"
      >
        {submitState === "submitting" ? "SENDING..." : "CONTINUE"}
      </button>
    </section>
  );
}

function ConfirmationScreen({ onReset }: { onReset: () => void }) {
  return (
    <section className="confirmation-screen">
      <div className="confirmation-copy">
        <p>YOU&apos;RE IN THE</p>
        <h1>Nº5 CLUB</h1>
        <h2>Your application has been submitted.</h2>
        <span>We&apos;ll review your profile and get back to you shortly.</span>
      </div>
      <button className="bottom-action" onClick={onReset} type="button">
        BACK TO Nº5 CLUB
      </button>
    </section>
  );
}

function ChipGroup({
  onToggle,
  options,
  selected,
}: {
  onToggle: (option: string) => void;
  options: readonly string[];
  selected: readonly string[];
}) {
  return (
    <div className="chip-group">
      {options.map((option) => (
        <button
          className={selected.includes(option) ? "chip selected" : "chip"}
          key={option}
          onClick={() => onToggle(option)}
          type="button"
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function FormField({
  label,
  onChange,
  placeholder,
  type = "text",
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  placeholder: string;
  type?: string;
  value: string;
}) {
  return (
    <label className="mobile-field">
      <span>{label}</span>
      <input
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        type={type}
        value={value}
      />
    </label>
  );
}

function NationalitySelect({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedNationality = nationalities.find((nationality) => nationality.label === value);

  return (
    <div className="mobile-field nationality-field">
      <span>Nationality</span>
      <div className="nationality-select-shell">
        <button
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className="nationality-trigger"
          onClick={() => setIsOpen((current) => !current)}
          type="button"
        >
          <span
            aria-hidden="true"
            className={`flag-badge flag-${selectedNationality?.code ?? "empty"}`}
          />
          <span>{selectedNationality?.label ?? "Select your nationality"}</span>
        </button>
        {isOpen && (
          <div className="nationality-menu" role="listbox">
            <button
              className="nationality-option"
              onClick={() => {
                onChange("");
                setIsOpen(false);
              }}
              role="option"
              type="button"
            >
              <span aria-hidden="true" className="flag-badge flag-empty" />
              Select your nationality
            </button>
            {nationalities.map((nationality) => (
              <button
                aria-selected={value === nationality.label}
                className="nationality-option"
                key={nationality.label}
                onClick={() => {
                  onChange(nationality.label);
                  setIsOpen(false);
                }}
                role="option"
                type="button"
              >
                <span aria-hidden="true" className={`flag-badge flag-${nationality.code}`} />
                {nationality.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function InsightsFields({
  creatorForm,
  onUpdateCreator,
}: {
  creatorForm: CreatorForm;
  onUpdateCreator: <K extends keyof CreatorForm>(field: K, value: CreatorForm[K]) => void;
}) {
  return (
    <div className="stacked-flow">
      <p className="field-label">Instagram</p>
      <div className="stat-grid">
        <FormField
          label="Followers"
          onChange={(value) => onUpdateCreator("followers", value)}
          placeholder="82K"
          value={creatorForm.followers}
        />
        <FormField
          label="Avg. story views"
          onChange={(value) => onUpdateCreator("avgStoryViews", value)}
          placeholder="14K"
          value={creatorForm.avgStoryViews}
        />
        <FormField
          label="Avg. reel views"
          onChange={(value) => onUpdateCreator("avgReelViews", value)}
          placeholder="38K"
          value={creatorForm.avgReelViews}
        />
        <FormField
          label="Engagement rate"
          onChange={(value) => onUpdateCreator("engagementRate", value)}
          placeholder="4.8%"
          value={creatorForm.engagementRate}
        />
      </div>
      <p className="field-label audience-label">Audience</p>
      <FormField
        label="Gender"
        onChange={(value) => onUpdateCreator("audienceGender", value)}
        placeholder="Female 72%"
        value={creatorForm.audienceGender}
      />
      <button className="upload-pill" type="button">
        <strong>UPLOAD INSIGHTS</strong>
        <span>PNG, JPG or PDF</span>
      </button>
    </div>
  );
}

function RatesFields({
  creatorForm,
  onUpdateCreator,
}: {
  creatorForm: CreatorForm;
  onUpdateCreator: <K extends keyof CreatorForm>(field: K, value: CreatorForm[K]) => void;
}) {
  const rates = [
    ["instagramStory", "Instagram", "Story"],
    ["instagramReel", "Instagram", "Reel"],
    ["ugcOneVideo", "UGC", "1 Video"],
    ["ugcThreeVideos", "UGC", "3 Videos"],
    ["modelHourly", "Model", "Hourly"],
    ["modelHalfDay", "Model", "Half Day"],
  ] as const;

  return (
    <div className="stacked-flow">
      <div className="rate-grid">
        {rates.map(([key, group, title]) => (
          <label className="rate-card" key={key}>
            <span>{group}</span>
            <strong>{title}</strong>
            <input
              onChange={(event) =>
                onUpdateCreator("rates", {
                  ...creatorForm.rates,
                  [key]: event.target.value,
                })
              }
              placeholder="AED ___"
              value={creatorForm.rates[key]}
            />
          </label>
        ))}
      </div>
      <button className="upload-pill rate-upload" type="button">
        UPLOAD RATE CARD (PDF)
      </button>
    </div>
  );
}
