"use client";

import { useMemo, useState } from "react";

type Path = "entry" | "creator" | "business" | "done";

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

  const currentStep = creatorSteps[creatorStep];
  const isCreator = path === "creator";

  const headerLabel = useMemo(() => {
    if (path === "business") return "BUSINESS";
    if (path === "done") return "DONE";
    if (isCreator) return currentStep.eyebrow;
    return "START";
  }, [currentStep.eyebrow, isCreator, path]);

  function advanceCreator() {
    if (creatorStep >= creatorSteps.length - 1) {
      setPath("done");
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

  return (
    <main className="platform-shell">
      <div className="desktop-platform-layout">
        <aside className="desktop-brand-panel" aria-label="Nº5 CLUB platform overview">
          <Logo />
          <div>
            <p className="desktop-kicker">Member Platform</p>
            <h1>Nº5 CLUB</h1>
            <p className="desktop-brand-copy">
              Creator onboarding, business requests, and internal talent data in one controlled flow.
            </p>
          </div>
          <div className="desktop-flow-list" aria-label="Platform modules">
            {["Entry", "Profile", "Insights", "Rates", "Admin"].map((item, index) => (
              <span className="desktop-flow-item" key={item}>
                <em>{String(index + 1).padStart(2, "0")}</em>
                {item}
              </span>
            ))}
          </div>
          <a className="desktop-admin-link" href="/admin">
            Admin access
          </a>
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
                  onContinue={advanceCreator}
                  onToggle={toggleCreatorOption}
                  selected={creatorSelections[creatorStep] ?? []}
                  step={currentStep}
                />
              )}

              {path === "business" && (
                <BusinessScreen
                  categoriesSelected={businessCategoriesSelected}
                  needsSelected={businessNeedsSelected}
                  onContinue={() => setPath("done")}
                  onToggleCategory={(option) =>
                    setBusinessCategoriesSelected((current) => toggleListSelection(current, option))
                  }
                  onToggleNeed={(option) =>
                    setBusinessNeedsSelected((current) => toggleListSelection(current, option))
                  }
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

function Logo() {
  return (
    <span className="n5-logo">
      <span>Nº5</span>
      <span>CLUB</span>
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
      <div>
        <h1>Nº5 CLUB</h1>
        <p className="subtitle">Connect. Create. Collaborate.</p>
      </div>
      <div className="entry-actions">
        <button className="choice-card light" onClick={onCreator} type="button">
          <strong>I&apos;M A CREATOR</strong>
          <span>Join our curated creator network</span>
        </button>
        <button className="choice-card dark" onClick={onBusiness} type="button">
          <strong>I&apos;M A BUSINESS</strong>
          <span>Work with Nº5 CLUB creators</span>
        </button>
      </div>
    </section>
  );
}

function CreatorStepScreen({
  onContinue,
  onToggle,
  selected,
  step,
}: {
  onContinue: () => void;
  onToggle: (option: string) => void;
  selected: readonly string[];
  step: (typeof creatorSteps)[number];
}) {
  return (
    <section className="flow-screen">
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
            <FormField label="Instagram" placeholder="@yourusername" />
          )}
          {selected.includes("TikTok") && (
            <FormField label="TikTok" placeholder="@yourusername" />
          )}
          {selected.includes("YouTube") && (
            <FormField label="YouTube" placeholder="@yourchannel" />
          )}
          {selected.includes("Snapchat") && (
            <FormField label="Snapchat" placeholder="@yourusername" />
          )}
          <p className="muted-note">Fields appear only for the platforms selected above.</p>
        </div>
      )}

      {step.kind === "identity" && (
        <div className="stacked-flow">
          <FormField label="First name" placeholder="Your first name" />
          <FormField label="Last name" placeholder="Your last name" />
          <FormField label="Email" placeholder="you@email.com" type="email" />
          <FormField label="Location" placeholder="Dubai, UAE" />
          <div>
            <p className="field-label">Profile photo</p>
            <button className="upload-tile small" type="button">+ ADD</button>
          </div>
        </div>
      )}

      {step.kind === "insights" && <InsightsFields />}
      {step.kind === "rates" && <RatesFields />}

      {step.kind === "collaborations" && (
        <div className="stacked-flow">
          <ChipGroup onToggle={onToggle} options={step.options} selected={selected} />
          <div>
            <p className="field-label">Availability</p>
            <ChipGroup
              onToggle={() => undefined}
              options={["Available", "Limited", "Not Available"]}
              selected={["Available"]}
            />
          </div>
        </div>
      )}

      <button className="bottom-action" onClick={onContinue} type="button">
        {step.kind === "collaborations" ? "SUBMIT APPLICATION" : "CONTINUE"}
      </button>
    </section>
  );
}

function BusinessScreen({
  categoriesSelected,
  needsSelected,
  onContinue,
  onToggleCategory,
  onToggleNeed,
}: {
  categoriesSelected: readonly string[];
  needsSelected: readonly string[];
  onContinue: () => void;
  onToggleCategory: (option: string) => void;
  onToggleNeed: (option: string) => void;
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
      <button className="bottom-action" onClick={onContinue} type="button">
        CONTINUE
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
  placeholder,
  type = "text",
}: {
  label: string;
  placeholder: string;
  type?: string;
}) {
  return (
    <label className="mobile-field">
      <span>{label}</span>
      <input placeholder={placeholder} type={type} />
    </label>
  );
}

function InsightsFields() {
  const stats = [
    ["Followers", "82K"],
    ["Avg. story views", "14K"],
    ["Avg. reel views", "38K"],
    ["Engagement rate", "4.8%"],
  ];
  return (
    <div className="stacked-flow">
      <p className="field-label">Instagram</p>
      <div className="stat-grid">
        {stats.map(([label, value]) => (
          <div className="stat-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <p className="field-label audience-label">Audience</p>
      <div className="audience-row">
        <span>Gender</span>
        <strong>Female 72%</strong>
      </div>
      <button className="upload-pill" type="button">
        <strong>UPLOAD INSIGHTS</strong>
        <span>PNG, JPG or PDF</span>
      </button>
    </div>
  );
}

function RatesFields() {
  const rates = [
    ["Instagram", "Story", "AED ___"],
    ["Instagram", "Reel", "AED ___"],
    ["UGC", "1 Video", "AED ___"],
    ["UGC", "3 Videos", "AED ___"],
    ["Model", "Hourly", "AED ___"],
    ["Model", "Half Day", "AED ___"],
  ];

  return (
    <div className="stacked-flow">
      <div className="rate-grid">
        {rates.map(([group, title, placeholder]) => (
          <div className="rate-card" key={`${group}-${title}`}>
            <span>{group}</span>
            <strong>{title}</strong>
            <em>{placeholder}</em>
          </div>
        ))}
      </div>
      <button className="upload-pill rate-upload" type="button">
        UPLOAD RATE CARD (PDF)
      </button>
    </div>
  );
}
