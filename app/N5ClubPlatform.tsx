"use client";

import { useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ConsentBlock } from "./components/ConsentBlock";
import { FOLLOWER_RANGES } from "./lib/follower-ranges";
import { emptyConsent, isAdultDate, PRIVACY_POLICY_VERSION, PURPOSE_NOTE, type ConsentChoices } from "./lib/privacy";

type Path = "entry" | "creator" | "business" | "done";
type SubmitState = "idle" | "submitting" | "error";
type SubmissionType = "creator" | "business";
type FormHistoryEntry = { session: string; flow: SubmissionType; step: number };
const desktopQuery = "(min-width: 961px)";
type RateCardExtractionState = "idle" | "extracting" | "extracted" | "manual" | "error";

type AudienceGender = {
  female: string;
  male: string;
};

type RateCardDetails = {
  currency: string;
  instagramStory: string;
  instagramReel: string;
  instagramPost: string;
  packageRate: string;
  notes: string;
  extractionStatus: string;
};

type CreatorForm = {
  firstName: string;
  lastName: string;
  email: string;
  phoneCountryCode: string;
  phone: string;
  dateOfBirth: string;
  location: string;
  nationality: string;
  culturalBackground: string[];
  advertiserPermitNumber: string;
  advertiserPermitExpiry: string;
  languages: string[];
  socialHandles: Record<string, string>;
  followers: string;
  avgStoryViews: string;
  avgReelViews: string;
  engagementRate: string;
  audienceGender: AudienceGender;
  rateCard: RateCardDetails;
};

type BusinessForm = {
  companyName: string;
  contactName: string;
  email: string;
  phoneCountryCode: string;
  phone: string;
  companyLocation: string;
  budget: string;
  timeline: string;
  notes: string;
};

const creatorSteps = [
  {
    eyebrow: "1 / 8",
    title: "What describes you best?",
    helper: "Select all that apply.",
    kind: "chips",
    options: ["Influencer", "Model", "UGC Creator", "Content Creator", "Blogger", "Other"],
    selected: [],
  },
  {
    eyebrow: "2 / 8",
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
      "Other",
    ],
    selected: [],
  },
  {
    eyebrow: "3 / 8",
    title: "Where are you based?",
    helper: "Select one location.",
    kind: "location",
    options: ["Dubai", "Abu Dhabi", "Other UAE", "Europe", "Other"],
    selected: [],
  },
  {
    eyebrow: "4 / 8",
    title: "Which platforms are you active on?",
    helper: "Select all that apply.",
    kind: "platforms",
    options: ["Instagram", "TikTok", "YouTube", "Snapchat", "Other"],
    selected: [],
  },
  {
    eyebrow: "5 / 8",
    title: "Tell us about you",
    helper: "",
    kind: "identity",
  },
  {
    eyebrow: "6 / 8",
    title: "Your social media insights",
    helper: "Keep your profile up to date. Upload screenshots only if available.",
    kind: "insights",
  },
  {
    eyebrow: "7 / 8",
    title: "Your rates",
    helper: "Add your main rates manually, or upload a rate card if available.",
    kind: "rates",
  },
  {
    eyebrow: "8 / 8",
    title: "Which collaborations are you open to?",
    helper: "Select all that apply. You'll only be contacted for the collaborations you select.",
    kind: "collaborations",
    options: [
      "Paid",
      "Gifted",
      "UGC",
      "Modeling",
      "Events",
      "Photoshoots",
      "Content Creation",
      "Long-term collaborations",
    ],
    selected: [],
  },
] as const;

const culturalBackgroundOptions = [
  "European",
  "Arab / Middle Eastern",
  "North African",
  "Sub-Saharan African",
  "South Asian",
  "East Asian",
  "Southeast Asian",
  "Central Asian",
  "Latina / Latin American",
  "Turkish",
  "Mixed Heritage",
  "Other",
  "Prefer not to say",
] as const;

const languageOptions = [
  "English",
  "French",
  "Arabic",
  "Spanish",
  "Italian",
  "German",
  "Russian",
  "Portuguese",
  "Turkish",
  "Hindi",
  "Urdu",
  "Mandarin Chinese",
  "Japanese",
  "Korean",
  "Tagalog",
  "Other",
] as const;

const businessCategories = [
  "Aesthetic Clinic",
  "Health Clinic",
  "Beauty Salon",
  "Wellness",
  "Pilates Studio",
  "Yoga Studio",
  "Fitness Studio",
  "Spa",
  "Recovery & Longevity",
  "Hair & Beauty",
  "Hospitality",
  "E-commerce / Product Brand",
  "Fashion Brand",
  "Lifestyle Brand",
  "Other",
];
const businessNeeds = ["Influencers", "Models", "UGC Creators", "Content Creators"];
const businessSteps = [
  {
    eyebrow: "1 / 7",
    title: "What type of business are you?",
    helper: "Select all that apply.",
    kind: "category",
  },
  {
    eyebrow: "2 / 7",
    title: "What are you looking for?",
    helper: "Select the talent you need.",
    kind: "needs",
  },
  {
    eyebrow: "3 / 7",
    title: "Tell us about your company",
    helper: "This helps us qualify the request.",
    kind: "company",
  },
  {
    eyebrow: "4 / 7",
    title: "Where and when?",
    helper: "Share your location and expected timeline.",
    kind: "logistics",
  },
  {
    eyebrow: "5 / 7",
    title: "What's the budget?",
    helper: "An estimate is enough for now.",
    kind: "budget",
  },
  {
    eyebrow: "6 / 7",
    title: "Who should we contact?",
    helper: "We'll use these details for follow-up only.",
    kind: "contact",
  },
  {
    eyebrow: "7 / 7",
    title: "Tell us about the project",
    helper: "Optional, but useful for briefing creators.",
    kind: "notes",
  },
] as const;

function createInitialCreatorSelections() {
  return Object.fromEntries(
    creatorSteps.map((step, index) => [index, "selected" in step ? [...step.selected] : []]),
  );
}

function createInitialCreatorForm(): CreatorForm {
  return {
    firstName: "",
    lastName: "",
    email: "",
    phoneCountryCode: "+971",
    phone: "",
    dateOfBirth: "",
    location: "",
    nationality: "",
    culturalBackground: [],
    advertiserPermitNumber: "",
    advertiserPermitExpiry: "",
    languages: [],
    socialHandles: {
      Instagram: "",
      TikTok: "",
      YouTube: "",
      Snapchat: "",
      Other: "",
    },
    followers: "",
    avgStoryViews: "",
    avgReelViews: "",
    engagementRate: "",
    audienceGender: {
      female: "",
      male: "",
    },
    rateCard: {
      currency: "AED",
      instagramStory: "",
      instagramReel: "",
      instagramPost: "",
      packageRate: "",
      notes: "",
      extractionStatus: "manual",
    },
  };
}

function createInitialBusinessForm(): BusinessForm {
  return {
    companyName: "",
    contactName: "",
    email: "",
    phoneCountryCode: "+971",
    phone: "",
    companyLocation: "",
    budget: "",
    timeline: "",
    notes: "",
  };
}
const countryOptions = [
  ["af", "Afghanistan", "+93"], ["al", "Albania", "+355"], ["dz", "Algeria", "+213"],
  ["ad", "Andorra", "+376"], ["ao", "Angola", "+244"], ["ag", "Antigua and Barbuda", "+1"],
  ["ar", "Argentina", "+54"], ["am", "Armenia", "+374"], ["au", "Australia", "+61"],
  ["at", "Austria", "+43"], ["az", "Azerbaijan", "+994"], ["bs", "Bahamas", "+1"],
  ["bh", "Bahrain", "+973"], ["bd", "Bangladesh", "+880"], ["bb", "Barbados", "+1"],
  ["by", "Belarus", "+375"], ["be", "Belgium", "+32"], ["bz", "Belize", "+501"],
  ["bj", "Benin", "+229"], ["bt", "Bhutan", "+975"], ["bo", "Bolivia", "+591"],
  ["ba", "Bosnia and Herzegovina", "+387"], ["bw", "Botswana", "+267"], ["br", "Brazil", "+55"],
  ["bn", "Brunei", "+673"], ["bg", "Bulgaria", "+359"], ["bf", "Burkina Faso", "+226"],
  ["bi", "Burundi", "+257"], ["kh", "Cambodia", "+855"], ["cm", "Cameroon", "+237"],
  ["ca", "Canada", "+1"], ["cv", "Cape Verde", "+238"], ["cf", "Central African Republic", "+236"],
  ["td", "Chad", "+235"], ["cl", "Chile", "+56"], ["cn", "China", "+86"],
  ["co", "Colombia", "+57"], ["km", "Comoros", "+269"], ["cg", "Congo", "+242"],
  ["cd", "Congo, Democratic Republic", "+243"], ["cr", "Costa Rica", "+506"], ["ci", "Cote d'Ivoire", "+225"],
  ["hr", "Croatia", "+385"], ["cu", "Cuba", "+53"], ["cy", "Cyprus", "+357"],
  ["cz", "Czech Republic", "+420"], ["dk", "Denmark", "+45"], ["dj", "Djibouti", "+253"],
  ["dm", "Dominica", "+1"], ["do", "Dominican Republic", "+1"], ["ec", "Ecuador", "+593"],
  ["eg", "Egypt", "+20"], ["sv", "El Salvador", "+503"], ["gq", "Equatorial Guinea", "+240"],
  ["er", "Eritrea", "+291"], ["ee", "Estonia", "+372"], ["sz", "Eswatini", "+268"],
  ["et", "Ethiopia", "+251"], ["fj", "Fiji", "+679"], ["fi", "Finland", "+358"],
  ["fr", "France", "+33"], ["ga", "Gabon", "+241"], ["gm", "Gambia", "+220"],
  ["ge", "Georgia", "+995"], ["de", "Germany", "+49"], ["gh", "Ghana", "+233"],
  ["gr", "Greece", "+30"], ["gd", "Grenada", "+1"], ["gt", "Guatemala", "+502"],
  ["gn", "Guinea", "+224"], ["gw", "Guinea-Bissau", "+245"], ["gy", "Guyana", "+592"],
  ["ht", "Haiti", "+509"], ["hn", "Honduras", "+504"], ["hu", "Hungary", "+36"],
  ["is", "Iceland", "+354"], ["in", "India", "+91"], ["id", "Indonesia", "+62"],
  ["ir", "Iran", "+98"], ["iq", "Iraq", "+964"], ["ie", "Ireland", "+353"],
  ["il", "Israel", "+972"], ["it", "Italy", "+39"], ["jm", "Jamaica", "+1"],
  ["jp", "Japan", "+81"], ["jo", "Jordan", "+962"], ["kz", "Kazakhstan", "+7"],
  ["ke", "Kenya", "+254"], ["ki", "Kiribati", "+686"], ["kw", "Kuwait", "+965"],
  ["kg", "Kyrgyzstan", "+996"], ["la", "Laos", "+856"], ["lv", "Latvia", "+371"],
  ["lb", "Lebanon", "+961"], ["ls", "Lesotho", "+266"], ["lr", "Liberia", "+231"],
  ["ly", "Libya", "+218"], ["li", "Liechtenstein", "+423"], ["lt", "Lithuania", "+370"],
  ["lu", "Luxembourg", "+352"], ["mg", "Madagascar", "+261"], ["mw", "Malawi", "+265"],
  ["my", "Malaysia", "+60"], ["mv", "Maldives", "+960"], ["ml", "Mali", "+223"],
  ["mt", "Malta", "+356"], ["mh", "Marshall Islands", "+692"], ["mr", "Mauritania", "+222"],
  ["mu", "Mauritius", "+230"], ["mx", "Mexico", "+52"], ["fm", "Micronesia", "+691"],
  ["md", "Moldova", "+373"], ["mc", "Monaco", "+377"], ["mn", "Mongolia", "+976"],
  ["me", "Montenegro", "+382"], ["ma", "Morocco", "+212"], ["mz", "Mozambique", "+258"],
  ["mm", "Myanmar", "+95"], ["na", "Namibia", "+264"], ["nr", "Nauru", "+674"],
  ["np", "Nepal", "+977"], ["nl", "Netherlands", "+31"], ["nz", "New Zealand", "+64"],
  ["ni", "Nicaragua", "+505"], ["ne", "Niger", "+227"], ["ng", "Nigeria", "+234"],
  ["kp", "North Korea", "+850"], ["mk", "North Macedonia", "+389"], ["no", "Norway", "+47"],
  ["om", "Oman", "+968"], ["pk", "Pakistan", "+92"], ["pw", "Palau", "+680"],
  ["ps", "Palestine", "+970"], ["pa", "Panama", "+507"], ["pg", "Papua New Guinea", "+675"],
  ["py", "Paraguay", "+595"], ["pe", "Peru", "+51"], ["ph", "Philippines", "+63"],
  ["pl", "Poland", "+48"], ["pt", "Portugal", "+351"], ["qa", "Qatar", "+974"],
  ["ro", "Romania", "+40"], ["ru", "Russia", "+7"], ["rw", "Rwanda", "+250"],
  ["kn", "Saint Kitts and Nevis", "+1"], ["lc", "Saint Lucia", "+1"], ["vc", "Saint Vincent and the Grenadines", "+1"],
  ["ws", "Samoa", "+685"], ["sm", "San Marino", "+378"], ["st", "Sao Tome and Principe", "+239"],
  ["sa", "Saudi Arabia", "+966"], ["sn", "Senegal", "+221"], ["rs", "Serbia", "+381"],
  ["sc", "Seychelles", "+248"], ["sl", "Sierra Leone", "+232"], ["sg", "Singapore", "+65"],
  ["sk", "Slovakia", "+421"], ["si", "Slovenia", "+386"], ["sb", "Solomon Islands", "+677"],
  ["so", "Somalia", "+252"], ["za", "South Africa", "+27"], ["kr", "South Korea", "+82"],
  ["ss", "South Sudan", "+211"], ["es", "Spain", "+34"], ["lk", "Sri Lanka", "+94"],
  ["sd", "Sudan", "+249"], ["sr", "Suriname", "+597"], ["se", "Sweden", "+46"],
  ["ch", "Switzerland", "+41"], ["sy", "Syria", "+963"], ["tw", "Taiwan", "+886"],
  ["tj", "Tajikistan", "+992"], ["tz", "Tanzania", "+255"], ["th", "Thailand", "+66"],
  ["tl", "Timor-Leste", "+670"], ["tg", "Togo", "+228"], ["to", "Tonga", "+676"],
  ["tt", "Trinidad and Tobago", "+1"], ["tn", "Tunisia", "+216"], ["tr", "Turkey", "+90"],
  ["tm", "Turkmenistan", "+993"], ["tv", "Tuvalu", "+688"], ["ug", "Uganda", "+256"],
  ["ua", "Ukraine", "+380"], ["ae", "United Arab Emirates", "+971"], ["gb", "United Kingdom", "+44"],
  ["us", "United States", "+1"], ["uy", "Uruguay", "+598"], ["uz", "Uzbekistan", "+998"],
  ["vu", "Vanuatu", "+678"], ["va", "Vatican City", "+379"], ["ve", "Venezuela", "+58"],
  ["vn", "Vietnam", "+84"], ["ye", "Yemen", "+967"], ["zm", "Zambia", "+260"],
  ["zw", "Zimbabwe", "+263"],
].map(([code, name, dial]) => ({ code, name, dial }));
const WHATSAPP_COMMUNITY_URL = "https://chat.whatsapp.com/CDeEXuRgX2pIwOfTIsXeEK";

export function N5ClubPlatform() {
  const [path, setPath] = useState<Path>("entry");
  const [creatorStep, setCreatorStep] = useState(0);
  const [businessStep, setBusinessStep] = useState(0);
  const [creatorSelections, setCreatorSelections] = useState<Record<number, string[]>>(() =>
    createInitialCreatorSelections(),
  );
  const [businessCategoriesSelected, setBusinessCategoriesSelected] = useState<string[]>([]);
  const [businessNeedsSelected, setBusinessNeedsSelected] = useState<string[]>([]);
  const [lastSubmissionType, setLastSubmissionType] = useState<SubmissionType>("creator");
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [stepError, setStepError] = useState("");
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [insightFiles, setInsightFiles] = useState<File[]>([]);
  const [rateCardFile, setRateCardFile] = useState<File | null>(null);
  const [rateCardExtractionState, setRateCardExtractionState] = useState<RateCardExtractionState>("idle");
  const [rateCardExtractionMessage, setRateCardExtractionMessage] = useState("");
  const [profilePhotoPreviewUrl, setProfilePhotoPreviewUrl] = useState("");
  const [creatorForm, setCreatorForm] = useState<CreatorForm>(() => createInitialCreatorForm());
  const [businessForm, setBusinessForm] = useState<BusinessForm>(() => createInitialBusinessForm());
  const [creatorConsent, setCreatorConsent] = useState<ConsentChoices>(emptyConsent);
  const [businessConsent, setBusinessConsent] = useState<ConsentChoices>(emptyConsent);
  const creatorSubmissionId = useRef("");
  const businessSubmissionId = useRef("");
  const historySession = useRef("");
  const pendingConfirmation = useRef<SubmissionType | null>(null);

  const currentStep = creatorSteps[creatorStep];
  const currentBusinessStep = businessSteps[businessStep];
  const isCreator = path === "creator";

  useLayoutEffect(() => {
    function scrollToHeader() {
      if (window.matchMedia(desktopQuery).matches) {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    }

    scrollToHeader();
    // History traversal can restore the old offset after the screen changes.
    let frame = window.requestAnimationFrame(scrollToHeader);
    function onPageShow() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(scrollToHeader);
    }
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [path, creatorStep, businessStep]);

  function showFormStep(flow: SubmissionType, step: number) {
    setStepError("");
    setSubmitState("idle");
    if (flow === "creator") setCreatorStep(step);
    else setBusinessStep(step);
    setPath(flow);
  }

  function openForm(flow: SubmissionType) {
    historySession.current = window.matchMedia(desktopQuery).matches ? crypto.randomUUID() : "";
    visitStep(flow, 0);
  }

  function visitStep(flow: SubmissionType, step: number) {
    if (historySession.current) {
      const entry: FormHistoryEntry = { session: historySession.current, flow, step };
      window.history.pushState({ n5Form: entry }, "");
    }
    showFormStep(flow, step);
  }

  const restoreStep = useEffectEvent((event: PopStateEvent) => {
    if (!historySession.current) return;
    const entry: FormHistoryEntry | undefined = event.state?.n5Form;
    const target = entry?.session === historySession.current ? entry : undefined;
    if (pendingConfirmation.current) {
      // Replace the completed flow with a single confirmation after its landing entry.
      const flow = pendingConfirmation.current;
      pendingConfirmation.current = null;
      window.history.pushState({ n5Confirmation: historySession.current }, "");
      resetCreatorFlow();
      resetBusinessFlow();
      setLastSubmissionType(flow);
      setPath("done");
    } else if (submitState === "submitting") {
      const current = path === "creator" ? creatorStep : businessStep;
      const distance = current - (target?.step ?? -1);
      if (distance) window.history.go(distance);
      return;
    } else if (event.state?.n5Confirmation === historySession.current) {
      setPath("done");
    } else if (target) {
      // Forward traversal must respect answers edited since the last visit.
      for (let i = 0; i < target.step; i++) {
        const error = target.flow === "creator" ? getCreatorStepError(i) : getBusinessStepError(i);
        if (error) {
          window.history.go(i - target.step);
          return;
        }
      }
      showFormStep(target.flow, target.step);
    } else {
      setPath("entry");
    }
    setStepError("");
    setSubmitState("idle");
  });

  useEffect(() => {
    const onPop = (event: PopStateEvent) => restoreStep(event);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!profilePhotoFile) {
      setProfilePhotoPreviewUrl("");
      return;
    }

    const nextUrl = URL.createObjectURL(profilePhotoFile);
    setProfilePhotoPreviewUrl(nextUrl);

    return () => URL.revokeObjectURL(nextUrl);
  }, [profilePhotoFile]);

  const headerLabel = useMemo(() => {
    if (path === "business") return currentBusinessStep.eyebrow;
    if (path === "done") return "DONE";
    if (isCreator) return currentStep.eyebrow;
    return "";
  }, [currentBusinessStep.eyebrow, currentStep.eyebrow, isCreator, path]);

  async function advanceCreator() {
    const error = getCreatorStepError();
    if (error) {
      setStepError(error);
      return;
    }
    setStepError("");

    if (creatorStep >= creatorSteps.length - 1) {
      await submitCreatorApplication();
      return;
    }
    visitStep("creator", creatorStep + 1);
  }

  function goBack() {
    if (historySession.current && path !== "entry") {
      if (submitState !== "submitting") window.history.back();
      return;
    }
    if (path === "creator" && creatorStep > 0) {
      setCreatorStep((step) => step - 1);
      return;
    }
    if (path === "business" && businessStep > 0) {
      setBusinessStep((step) => step - 1);
      return;
    }
    if (path !== "entry") {
      setPath("entry");
      setCreatorStep(0);
      setBusinessStep(0);
    }
  }

  function toggleCreatorOption(option: string) {
    setStepError("");
    setCreatorSelections((current) => toggleSelection(current, creatorStep, option));
  }

  function updateCreatorField<K extends keyof CreatorForm>(field: K, value: CreatorForm[K]) {
    setStepError("");
    setCreatorForm((current) => ({ ...current, [field]: value }));
  }

  function updateBusinessField<K extends keyof BusinessForm>(field: K, value: BusinessForm[K]) {
    setStepError("");
    setBusinessForm((current) => ({ ...current, [field]: value }));
  }

  async function handleRateCardChange(file: File | null) {
    setStepError("");
    setRateCardFile(file);
    setRateCardExtractionState(file ? "manual" : "idle");
    setRateCardExtractionMessage(file ? "Rate card selected. Please confirm your main rates below." : "");
    setCreatorForm(current => ({ ...current, rateCard: file ? { ...current.rateCard, extractionStatus: "manual" } : createInitialCreatorForm().rateCard }));
  }

  async function advanceBusiness() {
    const error = getBusinessStepError();
    if (error) {
      setStepError(error);
      return;
    }
    setStepError("");

    if (businessStep >= businessSteps.length - 1) {
      await submitBusinessRequest();
      return;
    }
    visitStep("business", businessStep + 1);
  }

  function resetCreatorFlow() {
    setCreatorConsent(emptyConsent());
    creatorSubmissionId.current = "";
    setCreatorStep(0);
    setCreatorSelections(createInitialCreatorSelections());
    setCreatorForm(createInitialCreatorForm());
    setProfilePhotoFile(null);
    setInsightFiles([]);
    setRateCardFile(null);
    setRateCardExtractionState("idle");
    setRateCardExtractionMessage("");
  }

  function resetBusinessFlow() {
    setBusinessConsent(emptyConsent());
    businessSubmissionId.current = "";
    setBusinessStep(0);
    setBusinessCategoriesSelected([]);
    setBusinessNeedsSelected([]);
    setBusinessForm(createInitialBusinessForm());
  }

  function resetToEntry() {
    if (historySession.current && path === "done") window.history.back();
    historySession.current = "";
    setPath("entry");
    setStepError("");
    setSubmitState("idle");
    setLastSubmissionType("creator");
    resetCreatorFlow();
    resetBusinessFlow();
  }

  function finishSubmission(flow: SubmissionType) {
    if (historySession.current) {
      pendingConfirmation.current = flow;
      const step = flow === "creator" ? creatorStep : businessStep;
      window.history.go(-(step + 1));
      return;
    }
    setSubmitState("idle");
    setLastSubmissionType(flow);
    setPath("done");
  }

  async function submitCreatorApplication() {
    if (!creatorConsent.privacy || !creatorConsent.adult) {
      setStepError("Please accept the Privacy Policy and confirm you are 18 years or older.");
      return;
    }
    setSubmitState("submitting");
    try {
      const selectedPlatforms = creatorSelections[3] ?? [];
      const payload: Record<string, unknown> = {
        first_name: creatorForm.firstName, last_name: creatorForm.lastName,
        email: creatorForm.email, phone: `${creatorForm.phoneCountryCode} ${creatorForm.phone}`.trim(),
        date_of_birth: creatorForm.dateOfBirth, location: creatorForm.location, nationality: creatorForm.nationality,
        cultural_background: creatorForm.culturalBackground, languages: creatorForm.languages,
        advertiser_permit_number: creatorForm.advertiserPermitNumber,
        advertiser_permit_expiry: creatorForm.advertiserPermitExpiry || null,
        creator_types: creatorSelections[0] ?? [], interests: creatorSelections[1] ?? [],
        platforms: selectedPlatforms,
        social_handles: Object.fromEntries(Object.entries(creatorForm.socialHandles).filter(([platform]) => selectedPlatforms.includes(platform))),
        followers: { instagram: creatorForm.followers },
        insights: {
          avg_story_views: creatorForm.avgStoryViews, avg_reel_views: `${creatorForm.avgReelViews}K`,
          engagement_rate: creatorForm.engagementRate,
          audience_gender: { female: creatorForm.audienceGender.female, male: creatorForm.audienceGender.male },
          rate_card: {
            currency: creatorForm.rateCard.currency, instagram_story: creatorForm.rateCard.instagramStory,
            instagram_reel: creatorForm.rateCard.instagramReel, instagram_post: creatorForm.rateCard.instagramPost,
            package_rate: creatorForm.rateCard.packageRate, notes: creatorForm.rateCard.notes,
            original_file_name: rateCardFile?.name ?? "", extraction_status: "manual",
          },
        },
        collaboration_types: creatorSelections[7] ?? [],
      };
      creatorSubmissionId.current ||= crypto.randomUUID();
      await submitRegistration("creator", payload, creatorConsent, creatorSubmissionId.current, {
        profilePhoto: profilePhotoFile, insightFiles, rateCard: rateCardFile,
      });
      finishSubmission("creator");
    } catch (error) {
      setStepError(error instanceof Error ? error.message : "Submission failed. Please try again.");
      setSubmitState("error");
    }
  }

  function getCreatorStepError(index = creatorStep) {
    const selected = creatorSelections[index] ?? [];
    const step = creatorSteps[index];

    if (step.kind === "chips" && selected.length === 0) {
      return "Please select at least one option.";
    }
    if (step.kind === "location" && !creatorForm.location) {
      return "Please select where you are based.";
    }
    if (step.kind === "platforms") {
      if (selected.length === 0) return "Please select at least one platform.";
      const missingPlatform = selected.find((platform) => !creatorForm.socialHandles[platform]?.trim());
      if (missingPlatform) return `Please enter your ${missingPlatform} username.`;
    }
    if (step.kind === "identity") {
      if (!creatorForm.firstName.trim()) return "Please enter your first name.";
      if (!creatorForm.lastName.trim()) return "Please enter your last name.";
      if (!creatorForm.email.trim() || !creatorForm.email.includes("@")) {
        return "Please enter a valid email address.";
      }
      if (!creatorForm.phone.trim()) return "Please enter your phone number.";
      if (!creatorForm.dateOfBirth.trim()) return "Please enter your date of birth.";
      if (!isAdultDate(creatorForm.dateOfBirth)) return "N°5 CLUB is only for people aged 18 or older.";
      if (!creatorForm.nationality.trim()) return "Please select your nationality.";
      if (!profilePhotoFile) return "Please upload a profile photo.";
    }
    if (step.kind === "insights") {
      if (!FOLLOWER_RANGES.has(creatorForm.followers)) return "Please select your follower range.";
      if (!creatorForm.avgStoryViews.trim()) return "Please enter your average story views.";
      if (!creatorForm.avgReelViews.trim()) return "Please enter your average reel views.";
      if (!creatorForm.engagementRate.trim()) return "Please enter your engagement rate.";
      if (!creatorForm.audienceGender.female.trim()) return "Please enter your female audience percentage.";
      if (!creatorForm.audienceGender.male.trim()) return "Please enter your male audience percentage.";
    }
    if (step.kind === "rates") {
      if (rateCardExtractionState === "extracting") {
        return "Please wait until the rate card review is complete.";
      }
      if (
        !creatorForm.rateCard.instagramStory.trim() &&
        !creatorForm.rateCard.instagramReel.trim() &&
        !creatorForm.rateCard.instagramPost.trim() &&
        !creatorForm.rateCard.packageRate.trim()
      ) {
        return "Please confirm at least one main rate.";
      }
    }
    if (step.kind === "collaborations" && selected.length === 0) {
      return "Please select at least one collaboration type.";
    }

    return "";
  }

  async function submitBusinessRequest() {
    if (!businessConsent.privacy) {
      setStepError("Please accept the Privacy Policy.");
      return;
    }
    setSubmitState("submitting");
    try {
      const structuredNotes = [
        businessForm.companyLocation ? `Location: ${businessForm.companyLocation}` : "",
        businessForm.timeline ? `Timeline: ${businessForm.timeline}` : "",
        businessForm.notes ? `Notes: ${businessForm.notes}` : "",
      ].filter(Boolean).join("\n");

      businessSubmissionId.current ||= crypto.randomUUID();
      await submitRegistration("business", {
        company_name: businessForm.companyName,
        contact_name: businessForm.contactName,
        email: businessForm.email,
        phone: `${businessForm.phoneCountryCode} ${businessForm.phone}`.trim(),
        category: businessCategoriesSelected,
        needs: businessNeedsSelected,
        budget: businessForm.budget,
        notes: structuredNotes,
      }, businessConsent, businessSubmissionId.current);
      finishSubmission("business");
    } catch (error) {
      setStepError(error instanceof Error ? error.message : "Submission failed. Please try again.");
      setSubmitState("error");
    }
  }

  function getBusinessStepError(index = businessStep) {
    const step = businessSteps[index];

    if (step.kind === "category" && businessCategoriesSelected.length === 0) {
      return "Please select at least one business category.";
    }
    if (step.kind === "needs" && businessNeedsSelected.length === 0) {
      return "Please select at least one talent need.";
    }
    if (step.kind === "company") {
      if (!businessForm.companyName.trim()) return "Please enter your company name.";
    }
    if (step.kind === "logistics") {
      if (!businessForm.companyLocation.trim()) return "Please enter your business location.";
      if (!businessForm.timeline.trim()) return "Please enter an expected timeline.";
    }
    if (step.kind === "budget") {
      if (!businessForm.budget.trim()) return "Please enter an estimated budget.";
    }
    if (step.kind === "contact") {
      if (!businessForm.contactName.trim()) return "Please enter a contact name.";
      if (!businessForm.email.trim() || !businessForm.email.includes("@")) {
        return "Please enter a valid email address.";
      }
      if (!businessForm.phone.trim()) return "Please enter a phone number.";
    }

    return "";
  }

  if (path === "done" && lastSubmissionType === "creator") {
    return <CreatorConfirmationScreen onReset={resetToEntry} />;
  }

  return (
    <main className={path === "entry" ? "platform-shell entry-mode" : "platform-shell"}>
      <div className="desktop-platform-layout">
        <aside className="desktop-brand-panel" aria-label="Nº5 CLUB platform overview">
          {path === "entry" ? <DesktopHomePanel /> : <DesktopFlowPanel path={path} />}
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
              {path === "entry" ? <ContactMenu /> : <span className="screen-state">{headerLabel}</span>}
            </header>
            {(path === "creator" || path === "business") && (
              <ol className="form-progress" aria-label="Application steps">
                {flowLabels[path].map((label, index) => (
                  <li key={label} aria-current={index === (isCreator ? creatorStep : businessStep) ? "step" : undefined}>
                    {label}
                  </li>
                ))}
              </ol>
            )}

            <div className="screen-content">
              {path === "entry" && (
                <EntryScreen
                  onBusiness={() => openForm("business")}
                  onCreator={() => openForm("creator")}
                />
              )}

              {path === "creator" && (
                <CreatorStepScreen
                  consent={creatorConsent}
                  onConsentChange={setCreatorConsent}
                  creatorForm={creatorForm}
                  currentStepIndex={creatorStep}
                  insightFileNames={insightFiles.map((file) => file.name)}
                  onContinue={advanceCreator}
                  onBack={goBack}
                  onInsightFilesChange={(files) => {
                    setStepError("");
                    setInsightFiles(files);
                  }}
                  onProfilePhotoChange={(file) => {
                    setStepError("");
                    setProfilePhotoFile(file);
                  }}
                  onRateCardChange={handleRateCardChange}
                  onUpdateCreator={updateCreatorField}
                  onToggle={toggleCreatorOption}
                  profilePhotoName={profilePhotoFile?.name ?? ""}
                  profilePhotoPreviewUrl={profilePhotoPreviewUrl}
                  rateCardExtractionMessage={rateCardExtractionMessage}
                  rateCardExtractionState={rateCardExtractionState}
                  rateCardName={rateCardFile?.name ?? ""}
                  selected={creatorSelections[creatorStep] ?? []}
                  stepError={stepError}
                  submitState={submitState}
                  step={currentStep}
                />
              )}

              {path === "business" && (
                <BusinessScreen
                  consent={businessConsent}
                  onConsentChange={setBusinessConsent}
                  categoriesSelected={businessCategoriesSelected}
                  businessForm={businessForm}
                  currentStepIndex={businessStep}
                  needsSelected={businessNeedsSelected}
                  onBack={goBack}
                  onContinue={advanceBusiness}
                  onUpdateBusiness={updateBusinessField}
                  onToggleCategory={(option) => {
                    setStepError("");
                    setBusinessCategoriesSelected((current) => toggleListSelection(current, option));
                  }}
                  onToggleNeed={(option) => {
                    setStepError("");
                    setBusinessNeedsSelected((current) => toggleListSelection(current, option));
                  }}
                  step={currentBusinessStep}
                  stepError={stepError}
                  submitState={submitState}
                />
              )}

              {path === "done" && (
                <ConfirmationScreen onReset={resetToEntry} />
              )}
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
        <h1 className="desktop-home-headline">MEET THE CREATORS YOUR BUSINESS NEEDS.</h1>
        <p className="desktop-brand-copy">
          Curated influencers, models and content creators for Dubai&apos;s beauty, wellness and lifestyle scene.
        </p>
      </div>
    </>
  );
}

const flowLabels = {
  business: ["Category", "Talent", "Company", "Location", "Budget", "Contact", "Submit"],
  creator: ["Type", "Interests", "Location", "Socials", "Profile", "Insights", "Rate Card", "Submit"],
};

function DesktopFlowPanel({ path }: { path: Path }) {
  const items = path === "business" ? flowLabels.business : flowLabels.creator;

  return (
    <>
      <Logo />
      <div>
        <p className="desktop-kicker">{path === "business" ? "Business Request" : "Member Platform"}</p>
        <h1>{path === "business" ? "WORK WITH N°5 CLUB" : "Nº5 CLUB"}</h1>
        <p className="desktop-brand-copy">
          {path === "business"
            ? "Share your campaign needs and we'll connect you with curated creators."
            : "Creator onboarding, business requests, and internal talent data in one controlled flow."}
        </p>
      </div>
      <div className="desktop-flow-list" aria-label="Platform modules">
        {items.map((item, index) => (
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

async function submitRegistration(
  form: SubmissionType, payload: Record<string, unknown>, consent: ConsentChoices, submissionId: string,
  files?: { profilePhoto: File | null; insightFiles: File[]; rateCard: File | null },
) {
  const body = new FormData();
  body.append("metadata", JSON.stringify({ form, payload, consent, submissionId, policyVersion: PRIVACY_POLICY_VERSION }));
  if (files?.profilePhoto) body.append("profilePhoto", files.profilePhoto);
  for (const file of files?.insightFiles ?? []) body.append("insightFiles", file);
  if (files?.rateCard) body.append("rateCard", files.rateCard);
  const response = await fetch("/api/registration", { method: "POST", body });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Submission failed. Please try again.");
}

function Logo() {
  return (
    <span className="n5-logo">
      <img alt="Nº5 CLUB" className="n5-logo-image" src="/n5club-wordmark.png" />
    </span>
  );
}

function ContactMenu() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="contact-menu">
      <button
        aria-expanded={isOpen}
        className="contact-trigger"
        onClick={() => setIsOpen((current) => !current)}
        type="button"
      >
        <MailIcon />
        <span>Contact</span>
        <ChevronIcon />
      </button>
      {isOpen && (
        <div className="contact-popover">
          <a className="contact-row" href="mailto:contact@n5club.ae">
            <MailIcon />
            <span className="contact-text">
              <strong>contact@n5club.ae</strong>
            </span>
          </a>
          <a className="contact-row" href="https://wa.me/971585579217" rel="noreferrer" target="_blank">
            <ContactWhatsAppIcon />
            <span className="contact-text">
              <strong>+971 58 557 9217</strong>
              <em>Chat on WhatsApp</em>
            </span>
          </a>
        </div>
      )}
    </div>
  );
}

function MailIcon() {
  return (
    <svg aria-hidden="true" className="contact-icon" fill="none" viewBox="0 0 24 24">
      <path
        d="M4.75 6.75h14.5v10.5H4.75V6.75Z"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="m5.25 7.25 6.75 5.5 6.75-5.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function ContactWhatsAppIcon() {
  return (
    <svg aria-hidden="true" className="contact-icon" fill="none" viewBox="0 0 24 24">
      <path
        d="M5.6 18.4 6.5 15.5A7.2 7.2 0 1 1 9 18l-3.4.4Z"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="M9.3 8.8c.2-.4.4-.5.7-.4l1 .3c.2 0 .4.2.4.5l.2 1c0 .3 0 .5-.3.7l-.4.3c.4.8 1.1 1.5 2 1.9l.4-.4c.2-.2.5-.3.8-.1l.9.4c.3.1.4.4.3.7l-.3 1c-.1.3-.4.5-.8.5-2.9-.1-5.1-2.1-5.7-4.8-.1-.4.1-.7.4-.9l.4-.3Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg aria-hidden="true" className="contact-chevron" fill="none" viewBox="0 0 16 16">
      <path d="m4 6 4 4 4-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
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
        <h1>MEET THE CREATORS YOUR BUSINESS NEEDS.</h1>
        <p className="subtitle">
          Curated influencers, models and content creators for Dubai&apos;s beauty, wellness and lifestyle scene.
        </p>
      </div>
      <div className="entry-actions">
        <button className="choice-card" onClick={onCreator} type="button">
          <strong>I&apos;M A CREATOR</strong>
          <span>Join N°5 CLUB and get discovered by businesses.</span>
        </button>
        <button className="choice-card" onClick={onBusiness} type="button">
          <strong>I&apos;M A BUSINESS</strong>
          <span>Discover creators for your next collaboration.</span>
        </button>
      </div>
    </section>
  );
}

function CreatorStepScreen({
  consent,
  onConsentChange,
  creatorForm,
  currentStepIndex,
  insightFileNames,
  onBack,
  onContinue,
  onInsightFilesChange,
  onProfilePhotoChange,
  onRateCardChange,
  onToggle,
  onUpdateCreator,
  profilePhotoName,
  profilePhotoPreviewUrl,
  rateCardExtractionMessage,
  rateCardExtractionState,
  rateCardName,
  selected,
  stepError,
  submitState,
  step,
}: {
  consent: ConsentChoices;
  onConsentChange: (value: ConsentChoices) => void;
  creatorForm: CreatorForm;
  currentStepIndex: number;
  insightFileNames: string[];
  onBack: () => void;
  onContinue: () => void | Promise<void>;
  onInsightFilesChange: (files: File[]) => void;
  onProfilePhotoChange: (file: File | null) => void;
  onRateCardChange: (file: File | null) => void;
  onToggle: (option: string) => void;
  onUpdateCreator: <K extends keyof CreatorForm>(field: K, value: CreatorForm[K]) => void;
  profilePhotoName: string;
  profilePhotoPreviewUrl: string;
  rateCardExtractionMessage: string;
  rateCardExtractionState: RateCardExtractionState;
  rateCardName: string;
  selected: readonly string[];
  stepError: string;
  submitState: SubmitState;
  step: (typeof creatorSteps)[number];
}) {
  const isLastStep = currentStepIndex === creatorSteps.length - 1;

  return (
    <section className={isLastStep ? "flow-screen creator-submit-step" : "flow-screen"}>
      <div className="flow-copy">
        <h1>{step.title}</h1>
        {step.helper && <p>{step.helper}</p>}
      </div>

      {step.kind === "chips" && (
        <ChipGroup onToggle={onToggle} options={step.options} selected={selected} />
      )}

      {step.kind === "location" && (
        <ChipGroup
          onToggle={(option) => onUpdateCreator("location", option)}
          options={step.options}
          selected={creatorForm.location ? [creatorForm.location] : []}
        />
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
          {selected.includes("Other") && (
            <FormField
              label="Other platform"
              onChange={(value) =>
                onUpdateCreator("socialHandles", {
                  ...creatorForm.socialHandles,
                  Other: value,
                })
              }
              placeholder="@yourusername"
              value={creatorForm.socialHandles.Other}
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
            placeholder="You@email.com"
            type="email"
            value={creatorForm.email}
          />
          <PhoneField
            countryCode={creatorForm.phoneCountryCode}
            onCountryCodeChange={(value) => onUpdateCreator("phoneCountryCode", value)}
            onPhoneChange={(value) => onUpdateCreator("phone", value)}
            phone={creatorForm.phone}
          />
          <FormField
            label="Date of birth"
            note={PURPOSE_NOTE}
            onChange={(value) => onUpdateCreator("dateOfBirth", value)}
            placeholder="YYYY-MM-DD"
            type="date"
            value={creatorForm.dateOfBirth}
          />
          <NationalitySelect
            onChange={(value) => onUpdateCreator("nationality", value)}
            value={creatorForm.nationality}
          />
          <p className="field-purpose">{PURPOSE_NOTE}</p>
          <CulturalBackgroundSelect
            onChange={(value) => onUpdateCreator("culturalBackground", value)}
            value={creatorForm.culturalBackground}
          />
          <p className="field-purpose">{PURPOSE_NOTE}</p>
          <LanguagesSelect
            onChange={(value) => onUpdateCreator("languages", value)}
            value={creatorForm.languages}
          />
          <FormField label="UAE Advertiser Permit number (optional)" onChange={value => onUpdateCreator("advertiserPermitNumber", value)} placeholder="Permit number" value={creatorForm.advertiserPermitNumber} />
          <FormField label="Permit expiry date (optional)" onChange={value => onUpdateCreator("advertiserPermitExpiry", value)} placeholder="YYYY-MM-DD" type="date" value={creatorForm.advertiserPermitExpiry} />
          <div>
            <p className="field-label">Profile photo</p>
            <label className="upload-tile photo-upload">
              <input
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => onProfilePhotoChange(event.target.files?.[0] ?? null)}
                type="file"
              />
              {profilePhotoPreviewUrl && (
                <img alt="" className="photo-preview" src={profilePhotoPreviewUrl} />
              )}
              <strong>{profilePhotoName ? "REPLACE PHOTO" : "+ ADD"}</strong>
              <span>{profilePhotoName || "JPG, PNG or WEBP"}</span>
            </label>
          </div>
        </div>
      )}

      {step.kind === "insights" && (
        <InsightsFields
          creatorForm={creatorForm}
          insightFileNames={insightFileNames}
          onInsightFilesChange={onInsightFilesChange}
          onUpdateCreator={onUpdateCreator}
        />
      )}
      {step.kind === "rates" && (
        <RatesFields
          creatorForm={creatorForm}
          onRateCardChange={onRateCardChange}
          onUpdateCreator={onUpdateCreator}
          rateCardExtractionMessage={rateCardExtractionMessage}
          rateCardExtractionState={rateCardExtractionState}
          rateCardName={rateCardName}
        />
      )}

      {step.kind === "collaborations" && (
        <div className="stacked-flow">
          <ChipGroup onToggle={onToggle} options={step.options} selected={selected} />
        </div>
      )}

      {isLastStep && <ConsentBlock value={consent} onChange={onConsentChange} creator disabled={submitState === "submitting"} />}
      {stepError && <p className="submit-error" role="alert">{stepError}</p>}
      {submitState === "error" && !stepError && (
        <p className="submit-error">Submission failed. Please try again.</p>
      )}

      <div className="flow-footer">
        <button
          className="back-action"
          disabled={currentStepIndex === 0 || submitState === "submitting"}
          onClick={onBack}
          type="button"
        >
          Back
        </button>
        <button
          aria-label={isLastStep ? "Submit application" : "Next step"}
          className="arrow-action"
          disabled={submitState === "submitting" || (isLastStep && (!consent.privacy || !consent.adult))}
          onClick={onContinue}
          type="button"
        >
          {submitState === "submitting" ? "..." : isLastStep ? "Submit →" : "→"}
        </button>
      </div>
    </section>
  );
}

function BusinessScreen({
  consent,
  onConsentChange,
  businessForm,
  categoriesSelected,
  currentStepIndex,
  needsSelected,
  onBack,
  onContinue,
  onUpdateBusiness,
  onToggleCategory,
  onToggleNeed,
  step,
  stepError,
  submitState,
}: {
  consent: ConsentChoices;
  onConsentChange: (value: ConsentChoices) => void;
  businessForm: BusinessForm;
  categoriesSelected: readonly string[];
  currentStepIndex: number;
  needsSelected: readonly string[];
  onBack: () => void;
  onContinue: () => void | Promise<void>;
  onUpdateBusiness: <K extends keyof BusinessForm>(field: K, value: BusinessForm[K]) => void;
  onToggleCategory: (option: string) => void;
  onToggleNeed: (option: string) => void;
  step: (typeof businessSteps)[number];
  stepError: string;
  submitState: SubmitState;
}) {
  const isLastStep = currentStepIndex === businessSteps.length - 1;

  return (
    <section className="flow-screen">
      <div className="flow-copy">
        <h1>{step.title}</h1>
        {step.helper && <p>{step.helper}</p>}
      </div>

      {step.kind === "category" && (
        <ChipGroup
          onToggle={onToggleCategory}
          options={businessCategories}
          selected={categoriesSelected}
        />
      )}

      {step.kind === "needs" && (
        <div className="business-needs">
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
      )}

      {step.kind === "company" && (
        <div className="stacked-flow">
          <FormField
            label="Company"
            onChange={(value) => onUpdateBusiness("companyName", value)}
            placeholder="Company name"
            value={businessForm.companyName}
          />
        </div>
      )}

      {step.kind === "logistics" && (
        <div className="stacked-flow">
          <FormField
            label="Location"
            onChange={(value) => onUpdateBusiness("companyLocation", value)}
            placeholder="Dubai, Abu Dhabi..."
            value={businessForm.companyLocation}
          />
          <FormField
            label="Timeline"
            onChange={(value) => onUpdateBusiness("timeline", value)}
            placeholder="ASAP, next month, campaign date..."
            value={businessForm.timeline}
          />
        </div>
      )}

      {step.kind === "budget" && (
        <div className="stacked-flow">
          <FormField
            label="Budget"
            onChange={(value) => onUpdateBusiness("budget", value)}
            placeholder="AED..."
            value={businessForm.budget}
          />
        </div>
      )}

      {step.kind === "contact" && (
        <div className="stacked-flow">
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
          <PhoneField
            countryCode={businessForm.phoneCountryCode}
            onCountryCodeChange={(value) => onUpdateBusiness("phoneCountryCode", value)}
            onPhoneChange={(value) => onUpdateBusiness("phone", value)}
            phone={businessForm.phone}
          />
        </div>
      )}

      {step.kind === "notes" && (
        <div className="stacked-flow">
          <TextAreaField
            label="Campaign details"
            onChange={(value) => onUpdateBusiness("notes", value)}
            placeholder="Tell us about the creators, deliverables, audience or campaign goals you have in mind."
            value={businessForm.notes}
          />
          <div className="review-card">
            <p className="field-label">Request summary</p>
            <span>{formatListForDisplay(categoriesSelected)}</span>
            <span>{formatListForDisplay(needsSelected)}</span>
            <span>{businessForm.companyName || "Company name missing"}</span>
            <span>{businessForm.budget || "Budget missing"}</span>
          </div>
        </div>
      )}

      {isLastStep && <ConsentBlock value={consent} onChange={onConsentChange} creator={false} disabled={submitState === "submitting"} />}
      {stepError && <p className="submit-error" role="alert">{stepError}</p>}
      {submitState === "error" && !stepError && (
        <p className="submit-error">Submission failed. Please try again.</p>
      )}
      <div className="flow-footer">
        <button
          className="back-action"
          disabled={currentStepIndex === 0 || submitState === "submitting"}
          onClick={onBack}
          type="button"
        >
          Back
        </button>
        <button
          aria-label="Submit business request"
          className="arrow-action"
          disabled={submitState === "submitting" || (isLastStep && !consent.privacy)}
          onClick={onContinue}
          type="button"
        >
          {submitState === "submitting" ? "..." : isLastStep ? "Submit →" : "→"}
        </button>
      </div>
    </section>
  );
}

function CreatorConfirmationScreen({ onReset }: { onReset: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main className="creator-success-page" aria-labelledby="creator-success-title">
      <div className="creator-success-visual">
        <img
          alt="N°5 CLUB welcome card on sunlit stone steps"
          src="/n5club-creator-welcome.png"
          width={760}
          height={911}
        />
      </div>
      <section className="creator-success-content">
        <button className="creator-success-logo" onClick={onReset} type="button" aria-label="Back to N°5 CLUB" title="Back to N°5 CLUB">
          <img alt="N°5 CLUB" src="/n5club-wordmark.png" />
        </button>
        <h1 id="creator-success-title" ref={headingRef} tabIndex={-1}>Welcome to N°5 CLUB.</h1>
        <p className="creator-success-intro">
          Join our WhatsApp community to get access to all collaborations and stay up to date.
        </p>
        <a
          className="whatsapp-community-link"
          href={WHATSAPP_COMMUNITY_URL}
          rel="noopener noreferrer"
          target="_blank"
        >
          <WhatsAppCommunityIcon />
          <span>JOIN OUR WHATSAPP COMMUNITY</span>
        </a>
        <div className="confirmation-divider" aria-hidden="true" />
        <div className="announcement-badge" aria-hidden="true">
          <AnnouncementIcon />
        </div>
        <p className="creator-success-note">
          Be the first to know about new collaborations, opportunities and updates in our community.
        </p>
      </section>
    </main>
  );
}

function ConfirmationScreen({ onReset }: { onReset: () => void }) {

  return (
    <section className="confirmation-screen">
      <img
        alt="N°5 CLUB business partner welcome on a laptop"
        className="confirmation-visual"
        src="/n5club-business-partner.png"
      />
      <div className="confirmation-copy">
        <img alt="Nº5 CLUB" className="confirmation-logo" src="/n5club-wordmark.png" />
        <h2>Your application has been submitted.</h2>
        <span>We&apos;ll review your details and get back to you shortly.</span>
      </div>
      <button className="bottom-action" onClick={onReset} type="button">
        BACK TO Nº5 CLUB
      </button>
    </section>
  );
}

function WhatsAppCommunityIcon() {
  return (
    <svg aria-hidden="true" className="whatsapp-icon" viewBox="0 0 24 24">
      <path
        d="M12.03 3.1a8.8 8.8 0 0 0-7.5 13.41l-1.02 3.73 3.82-1a8.78 8.78 0 0 0 4.7 1.35h.01a8.75 8.75 0 0 0 8.76-8.74 8.78 8.78 0 0 0-8.77-8.75Zm.01 15.98h-.01a7.32 7.32 0 0 1-3.73-1.02l-.27-.16-2.27.59.6-2.21-.18-.29a7.28 7.28 0 1 1 5.86 3.09Zm4.01-5.47c-.22-.11-1.3-.64-1.5-.72-.2-.07-.35-.11-.5.11-.15.22-.57.72-.7.87-.13.15-.26.16-.48.05-.22-.11-.93-.34-1.77-1.09-.65-.58-1.09-1.3-1.22-1.52-.13-.22-.01-.34.1-.45.1-.1.22-.26.33-.39.11-.13.15-.22.22-.37.07-.15.04-.28-.02-.39-.06-.11-.5-1.2-.68-1.64-.18-.43-.36-.37-.5-.38h-.43c-.15 0-.39.06-.59.28-.2.22-.78.76-.78 1.85s.8 2.15.91 2.3c.11.15 1.57 2.4 3.8 3.36.53.23.94.36 1.27.46.53.17 1.02.14 1.4.09.43-.06 1.3-.53 1.48-1.04.18-.51.18-.95.13-1.04-.05-.09-.2-.15-.42-.26Z"
        fill="currentColor"
      />
    </svg>
  );
}

function AnnouncementIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path
        d="M5 10h3l9-5v14l-9-5H5a2 2 0 0 1-2-2 2 2 0 0 1 2-2Zm2 4 1.5 6H11l-1.5-5.2M20 8l2-1m-2 5h3m-3 4 2 1"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.2"
      />
    </svg>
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
  decimal = false,
  label,
  note,
  onChange,
  placeholder,
  suffix,
  type = "text",
  value,
}: {
  decimal?: boolean;
  label: string;
  note?: string;
  onChange: (value: string) => void;
  placeholder: string;
  suffix?: string;
  type?: string;
  value: string;
}) {
  const noteId = useId();
  const input = (
    <input
      aria-label={label}
      aria-describedby={note ? noteId : undefined}
      inputMode={decimal ? "decimal" : undefined}
      onInput={type === "date" ? event => onChange(event.currentTarget.value) : undefined}
      onChange={(event) => {
        const nextValue = event.target.value;
        if (!decimal) {
          onChange(nextValue);
        } else if (/^(?:\d+(?:[.,]\d*)?)?$/.test(nextValue)) {
          onChange(nextValue.replace(",", "."));
        }
      }}
      placeholder={placeholder}
      type={type}
      value={value}
    />
  );
  return (
    <label className="mobile-field">
      <span>{label}</span>
      {suffix ? (
        <span className="field-with-suffix">
          {input}
          <small aria-hidden="true">{suffix}</small>
        </span>
      ) : input}
      {note && <small className="field-purpose" id={noteId}>{note}</small>}
    </label>
  );
}

function TextAreaField({
  label,
  onChange,
  placeholder,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  return (
    <label className="mobile-field">
      <span>{label}</span>
      <textarea
        className="mobile-textarea"
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        value={value}
      />
    </label>
  );
}

function formatListForDisplay(value: readonly string[]) {
  return value.length ? value.join(", ") : "-";
}

function PhoneField({
  countryCode,
  onCountryCodeChange,
  onPhoneChange,
  phone,
}: {
  countryCode: string;
  onCountryCodeChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  phone: string;
}) {
  return (
    <label className="mobile-field">
      <span>Phone</span>
      <div className="phone-control">
        <select
          aria-label="Phone country code"
          onChange={(event) => onCountryCodeChange(event.target.value)}
          value={countryCode}
        >
          {countryOptions.map((country) => (
            <option key={`${country.code}-${country.dial}`} value={country.dial}>
              {country.dial} {country.name}
            </option>
          ))}
        </select>
        <input
          onChange={(event) => onPhoneChange(event.target.value)}
          placeholder="50 000 0000"
          type="tel"
          value={phone}
        />
      </div>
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
  const [query, setQuery] = useState("");
  const selectedCountry = countryOptions.find((country) => country.name === value);
  const filteredCountries = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return countryOptions;

    return countryOptions.filter((country) =>
      country.name.toLowerCase().includes(normalizedQuery) ||
      country.dial.includes(normalizedQuery.replace(/\s/g, "")),
    );
  }, [query]);

  return (
    <div className="mobile-field nationality-field">
      <span>Nationality</span>
      <div className="nationality-select-shell">
        <button
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className={selectedCountry ? "nationality-trigger" : "nationality-trigger no-flag"}
          onClick={() => {
            setIsOpen((current) => !current);
            setQuery("");
          }}
          type="button"
        >
          {selectedCountry && <CountryFlag code={selectedCountry.code} />}
          <span>{selectedCountry ? `${selectedCountry.name} ${selectedCountry.dial}` : "Select your nationality"}</span>
        </button>
        {isOpen && (
          <div className="nationality-menu" role="listbox">
            <input
              autoFocus
              className="nationality-search"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search country or dial code, e.g. +33"
              type="search"
              value={query}
            />
            <button
              className="nationality-option no-icon"
              onClick={() => {
                onChange("");
                setIsOpen(false);
              }}
              role="option"
              type="button"
            >
              Select your nationality
            </button>
            {filteredCountries.map((country) => (
              <button
                aria-selected={value === country.name}
                className="nationality-option"
                key={country.code}
                onClick={() => {
                  onChange(country.name);
                  setIsOpen(false);
                  setQuery("");
                }}
                role="option"
                type="button"
              >
                <CountryFlag code={country.code} />
                <span>{country.name}</span>
                <em>{country.dial}</em>
              </button>
            ))}
            {filteredCountries.length === 0 && (
              <p className="nationality-empty">No country found.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function CulturalBackgroundSelect({
  onChange,
  value,
}: {
  onChange: (value: string[]) => void;
  value: string[];
}) {
  const [isOpen, setIsOpen] = useState(false);

  function toggleOption(option: string) {
    if (value.includes(option)) onChange(value.filter(item => item !== option));
    else if (option === "Prefer not to say") onChange([option]);
    else onChange([...value.filter(item => item !== "Prefer not to say"), option]);
  }

  return (
    <div className="mobile-field cultural-background-field">
      <span>Cultural Background</span>
      <p className="field-helper">Optional. Select all that apply, leave blank or choose &quot;Prefer not to say&quot;.</p>
      <div className="multi-select-shell">
        <button
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className="multi-select-trigger"
          onClick={() => setIsOpen((current) => !current)}
          type="button"
        >
          <span>{value.length ? value.join(", ") : "Select cultural background"}</span>
        </button>
        {isOpen && (
          <div className="multi-select-menu" role="listbox" aria-multiselectable="true">
            {culturalBackgroundOptions.map((option) => (
              <button
                aria-selected={value.includes(option)}
                className="multi-select-option"
                key={option}
                onClick={() => {
                  toggleOption(option);
                  setIsOpen(false);
                }}
                role="option"
                type="button"
              >
                <span className={value.includes(option) ? "check-mark checked" : "check-mark"} />
                <span>{option}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {value.length > 0 && (
        <div className="multi-select-tags">
          {value.map((option) => (
            <button
              key={option}
              onClick={() => toggleOption(option)}
              type="button"
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function LanguagesSelect({
  onChange,
  value,
}: {
  onChange: (value: string[]) => void;
  value: string[];
}) {
  const [isOpen, setIsOpen] = useState(false);

  function toggleOption(option: string) {
    onChange(value.includes(option)
      ? value.filter((item) => item !== option)
      : [...value, option]);
  }

  return (
    <div className="mobile-field language-field">
      <span>Languages</span>
      <p className="field-helper">Select all that apply.</p>
      <div className="multi-select-shell">
        <button
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className="multi-select-trigger"
          onClick={() => setIsOpen((current) => !current)}
          type="button"
        >
          <span>{value.length ? value.join(", ") : "Select languages"}</span>
        </button>
        {isOpen && (
          <div className="multi-select-menu" role="listbox" aria-multiselectable="true">
            {languageOptions.map((option) => (
              <button
                aria-selected={value.includes(option)}
                className="multi-select-option"
                key={option}
                onClick={() => {
                  toggleOption(option);
                  setIsOpen(false);
                }}
                role="option"
                type="button"
              >
                <span className={value.includes(option) ? "check-mark checked" : "check-mark"} />
                <span>{option}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {value.length > 0 && (
        <div className="multi-select-tags">
          {value.map((option) => (
            <button
              key={option}
              onClick={() => toggleOption(option)}
              type="button"
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CountryFlag({ code }: { code: string }) {
  return (
    <img
      alt=""
      className="flag-image"
      loading="lazy"
      src={`https://flagcdn.com/w40/${code}.png`}
    />
  );
}

function InsightsFields({
  creatorForm,
  insightFileNames,
  onInsightFilesChange,
  onUpdateCreator,
}: {
  creatorForm: CreatorForm;
  insightFileNames: string[];
  onInsightFilesChange: (files: File[]) => void;
  onUpdateCreator: <K extends keyof CreatorForm>(field: K, value: CreatorForm[K]) => void;
}) {
  return (
    <div className="stacked-flow">
      <p className="field-label">Instagram</p>
      <fieldset>
        <legend className="field-label">Followers</legend>
        <div className="chip-group">
          {Array.from(FOLLOWER_RANGES.keys(), (range) => (
            <button
              key={range}
              type="button"
              className={creatorForm.followers === range ? "chip selected" : "chip"}
              aria-pressed={creatorForm.followers === range}
              onClick={() => onUpdateCreator("followers", range)}
            >
              {range}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="stat-grid">
        <FormField
          label="Avg. story views"
          onChange={(value) => onUpdateCreator("avgStoryViews", value)}
          placeholder="e.g. 14K"
          value={creatorForm.avgStoryViews}
        />
        <FormField
          decimal
          label="Avg. reel views (in thousands)"
          onChange={(value) => onUpdateCreator("avgReelViews", value)}
          placeholder="e.g. 38"
          suffix="K"
          value={creatorForm.avgReelViews}
        />
        <FormField
          decimal
          label="Engagement rate (%)"
          onChange={(value) => onUpdateCreator("engagementRate", value)}
          placeholder="e.g. 4.8"
          value={creatorForm.engagementRate}
        />
      </div>
      <p className="field-label audience-label">Audience</p>
      <div className="audience-grid">
        <FormField
          decimal
          label="Female %"
          onChange={(value) =>
            onUpdateCreator("audienceGender", {
              ...creatorForm.audienceGender,
              female: value,
            })
          }
          placeholder="e.g. 72"
          value={creatorForm.audienceGender.female}
        />
        <FormField
          decimal
          label="Male %"
          onChange={(value) =>
            onUpdateCreator("audienceGender", {
              ...creatorForm.audienceGender,
              male: value,
            })
          }
          placeholder="e.g. 18"
          value={creatorForm.audienceGender.male}
        />
      </div>
      <label className="upload-pill">
        <input
          accept="image/jpeg,image/png,image/webp,application/pdf"
          multiple
          onChange={(event) => onInsightFilesChange(Array.from(event.target.files ?? []))}
          type="file"
        />
        <strong>UPLOAD INSIGHTS (OPTIONAL)</strong>
        <span>
          {insightFileNames.length
            ? `${insightFileNames.length} file${insightFileNames.length > 1 ? "s" : ""} added`
            : "Optional PNG, JPG, WEBP or PDF"}
        </span>
      </label>
    </div>
  );
}

function RatesFields({
  creatorForm,
  onRateCardChange,
  onUpdateCreator,
  rateCardExtractionMessage,
  rateCardExtractionState,
  rateCardName,
}: {
  creatorForm: CreatorForm;
  onRateCardChange: (file: File | null) => void;
  onUpdateCreator: <K extends keyof CreatorForm>(field: K, value: CreatorForm[K]) => void;
  rateCardExtractionMessage: string;
  rateCardExtractionState: RateCardExtractionState;
  rateCardName: string;
}) {
  const isExtracting = rateCardExtractionState === "extracting";

  function updateRateCard(field: keyof RateCardDetails, value: string) {
    onUpdateCreator("rateCard", {
      ...creatorForm.rateCard,
      [field]: value,
    });
  }

  return (
    <div className="stacked-flow">
      <label className="upload-pill rate-upload-card">
        <input
          accept="application/pdf,image/jpeg,image/png,image/webp"
          disabled={isExtracting}
          onChange={(event) => onRateCardChange(event.target.files?.[0] ?? null)}
          type="file"
        />
        <strong>
          {isExtracting ? "EXTRACTING RATES..." : rateCardName ? "RATE CARD ADDED" : "UPLOAD RATE CARD (OPTIONAL)"}
        </strong>
        <span>{rateCardName || "Optional PDF, PNG, JPG or WEBP"}</span>
      </label>
      <p className="muted-note">
        You can upload a complete rate card, or enter your main rates manually below.
      </p>
      {rateCardExtractionMessage && (
        <p className={`rate-extraction-status ${rateCardExtractionState}`}>
          {rateCardExtractionMessage}
        </p>
      )}
      <div className="rate-review-card">
        <div>
          <p className="field-label">Main rates</p>
          <span>
            Confirm the main rates we should index for admin search. Keep blank if a line does not apply.
          </span>
        </div>
        <div className="rate-review-grid">
          <FormField
            label="Currency"
            onChange={(value) => updateRateCard("currency", value)}
            placeholder="AED"
            value={creatorForm.rateCard.currency}
          />
          <FormField
            label="Story"
            onChange={(value) => updateRateCard("instagramStory", value)}
            placeholder="e.g. 1,500"
            value={creatorForm.rateCard.instagramStory}
          />
          <FormField
            label="Reel"
            onChange={(value) => updateRateCard("instagramReel", value)}
            placeholder="e.g. 3,500"
            value={creatorForm.rateCard.instagramReel}
          />
          <FormField
            label="Post"
            onChange={(value) => updateRateCard("instagramPost", value)}
            placeholder="e.g. 2,500"
            value={creatorForm.rateCard.instagramPost}
          />
          <FormField
            label="Package"
            onChange={(value) => updateRateCard("packageRate", value)}
            placeholder="e.g. 7,500"
            value={creatorForm.rateCard.packageRate}
          />
        </div>
        <TextAreaField
          label="Rate notes"
          onChange={(value) => updateRateCard("notes", value)}
          placeholder="Usage rights, bundles, travel fees, or anything visible on the card."
          value={creatorForm.rateCard.notes}
        />
      </div>
    </div>
  );
}
