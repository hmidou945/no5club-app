import type { Metadata } from "next";

const networks = ["Instagram", "TikTok", "YouTube", "Snapchat", "Twitch"];

const contentTypes = [
  "Story",
  "Post",
  "Reel / TikTok",
  "Video YouTube",
  "Live",
  "UGC",
];

export const metadata: Metadata = {
  title: "Nº5 CLUB - Formulaire influenceur",
  description: "Formulaire prive de candidature et de qualification talent.",
};

export default function Home() {
  return (
    <main className="min-h-screen bg-[#0d0c0a] text-[#f7f1e7]">
      <section className="mx-auto grid min-h-screen w-full max-w-[1440px] grid-cols-[0.9fr_1.25fr] max-[980px]:grid-cols-1">
        <aside className="relative flex min-h-screen flex-col justify-between border-r border-[#2c2923] px-10 py-9 max-[980px]:min-h-0 max-[720px]:px-5 max-[720px]:py-6">
          <div>
            <div className="flex items-center justify-between gap-4">
              <p className="brand-mark text-[28px] font-semibold tracking-[0.02em] max-[420px]:text-[24px]">
                Nº5 CLUB
              </p>
              <span className="rounded-full border border-[#b7a778] px-3 py-1 text-xs uppercase tracking-[0.16em] text-[#d7c99a] max-[420px]:px-2 max-[420px]:text-[10px]">
                Prive
              </span>
            </div>

            <div className="mt-24 max-w-[520px] max-[980px]:mt-12 max-[720px]:mt-10">
              <p className="text-xs uppercase tracking-[0.22em] text-[#b9ad93]">
                Talent onboarding
              </p>
              <h1 className="mt-5 text-5xl font-medium leading-[1.04] tracking-normal max-[720px]:mt-4 max-[720px]:text-[34px] max-[720px]:leading-[1.08]">
                Completez votre profil createur.
              </h1>
              <p className="mt-6 max-w-[440px] text-base leading-7 text-[#c9c0ad] max-[720px]:mt-4 max-[720px]:text-[15px] max-[720px]:leading-6">
                Ces informations permettent a l'equipe Nº5 CLUB d'evaluer les
                opportunites de collaboration, les formats disponibles et les
                conditions commerciales de chaque talent.
              </p>
              <a
                href="#formulaire"
                className="mt-7 inline-flex h-11 items-center rounded-md border border-[#d7c99a] px-5 text-xs font-semibold uppercase tracking-[0.14em] text-[#f7f1e7] min-[981px]:hidden"
              >
                Commencer
              </a>
            </div>
          </div>

          <div className="mt-16 grid gap-5 border-t border-[#2c2923] pt-6 text-sm text-[#b9ad93] max-[980px]:mt-10 max-[720px]:gap-3 max-[720px]:text-xs">
            <div className="flex items-center justify-between gap-4">
              <span>Temps estime</span>
              <strong className="font-medium text-[#f7f1e7]">4 minutes</strong>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span>Documents</span>
              <strong className="font-medium text-[#f7f1e7]">optionnels en V1</strong>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span>Confidentialite</span>
              <strong className="font-medium text-[#f7f1e7]">usage interne</strong>
            </div>
          </div>
        </aside>

        <section id="formulaire" className="bg-[#f5f0e6] px-10 py-9 text-[#171511] max-[720px]:px-4 max-[720px]:py-6">
          <div className="mx-auto max-w-[880px]">
            <header className="mb-8 flex items-start justify-between gap-6 border-b border-[#d8cfbd] pb-6 max-[720px]:block">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#786f60]">
                  Formulaire influenceur
                </p>
                <h2 className="mt-3 text-3xl font-medium tracking-normal">
                  Informations de collaboration
                </h2>
              </div>
              <p className="max-w-[260px] text-right text-sm leading-6 text-[#746b5e] max-[720px]:mt-4 max-[720px]:text-left">
                Les champs pourront etre ajustes avant la mise en ligne finale.
              </p>
            </header>

            <form className="grid gap-8">
              <FormSection number="01" title="Identite">
                <div className="grid grid-cols-2 gap-4 max-[720px]:grid-cols-1">
                  <Field label="Nom complet" placeholder="Votre nom et prenom" autoComplete="name" />
                  <Field label="Nom d'artiste / pseudo" placeholder="@pseudo" />
                  <Field label="Email professionnel" placeholder="email@exemple.com" type="email" autoComplete="email" />
                  <Field label="Telephone" placeholder="+33 6 ..." type="tel" autoComplete="tel" />
                  <Field label="Ville / pays" placeholder="Paris, France" />
                  <label className="grid gap-2 text-sm font-medium text-[#2a261f]">
                    Experience
                    <select className="field-control">
                      <option>Selectionner</option>
                      <option>Moins d'un an</option>
                      <option>1 a 3 ans</option>
                      <option>3 a 5 ans</option>
                      <option>Plus de 5 ans</option>
                    </select>
                  </label>
                </div>
              </FormSection>

              <FormSection number="02" title="Audience et reseaux">
                <div className="grid gap-4">
                  {networks.map((network) => (
                    <div
                      key={network}
                      className="grid grid-cols-[150px_1fr_140px] gap-3 max-[760px]:grid-cols-1 max-[760px]:rounded-md max-[760px]:border max-[760px]:border-[#d8cfbd] max-[760px]:bg-[#fffaf1] max-[760px]:p-3"
                    >
                      <label className="grid gap-2 text-sm font-medium text-[#2a261f]">
                        Reseau
                        <input className="field-control" value={network} readOnly />
                      </label>
                      <Field label="Lien ou pseudo" placeholder={`${network} URL`} />
                      <Field label="Abonnes" placeholder="ex. 120k" />
                    </div>
                  ))}
                </div>
              </FormSection>

              <FormSection number="03" title="Formats et tarifs">
                <div className="grid grid-cols-3 gap-3 max-[900px]:grid-cols-2 max-[560px]:grid-cols-1">
                  {contentTypes.map((type) => (
                    <label
                      key={type}
                      className="flex min-h-12 items-center gap-3 rounded-md border border-[#d8cfbd] bg-[#fffaf1] px-3 text-sm font-medium"
                    >
                      <input type="checkbox" className="size-4 accent-[#171511]" />
                      {type}
                    </label>
                  ))}
                </div>

                <div className="mt-5 grid grid-cols-3 gap-4 max-[760px]:grid-cols-1">
                  <Field label="Tarif story" placeholder="EUR" />
                  <Field label="Tarif post" placeholder="EUR" />
                  <Field label="Tarif video / reel" placeholder="EUR" />
                </div>
              </FormSection>

              <FormSection number="04" title="Positionnement">
                <div className="grid grid-cols-2 gap-4 max-[720px]:grid-cols-1">
                  <label className="grid gap-2 text-sm font-medium text-[#2a261f]">
                    Univers principal
                    <select className="field-control">
                      <option>Selectionner</option>
                      <option>Mode</option>
                      <option>Beaute</option>
                      <option>Lifestyle</option>
                      <option>Sport</option>
                      <option>Food</option>
                      <option>Business</option>
                      <option>Autre</option>
                    </select>
                  </label>
                  <Field label="Langues parlees" placeholder="Francais, anglais..." />
                </div>
                <label className="mt-4 grid gap-2 text-sm font-medium text-[#2a261f]">
                  Marques deja collaborees / experiences notables
                  <textarea
                    className="field-control min-h-28 resize-y py-3"
                    placeholder="Indiquez vos collaborations, references ou experiences importantes."
                  />
                </label>
              </FormSection>

              <FormSection number="05" title="Documents">
                <div className="grid grid-cols-2 gap-4 max-[720px]:grid-cols-1">
                  <UploadBox title="Media kit" />
                  <UploadBox title="RIB / informations de paiement" />
                </div>
                <p className="mt-4 text-sm leading-6 text-[#746b5e]">
                  Pour cette version de test, l'ajout de fichiers est visuel.
                  Le stockage reel sera branche avec la base de donnees.
                </p>
              </FormSection>

              <div className="flex items-center justify-between gap-5 border-t border-[#d8cfbd] pt-6 max-[720px]:block">
                <p className="max-w-[420px] text-sm leading-6 text-[#746b5e]">
                  En envoyant ce formulaire, vous confirmez que les informations
                  transmises sont exactes et utilisables par Nº5 CLUB dans le
                  cadre de la qualification interne.
                </p>
                <button className="mt-0 h-12 min-w-[220px] rounded-md bg-[#171511] px-6 text-sm font-semibold uppercase tracking-[0.12em] text-[#f5f0e6] max-[720px]:mt-5 max-[720px]:w-full">
                  Envoyer
                </button>
              </div>
            </form>
          </div>
        </section>
      </section>
    </main>
  );
}

function FormSection({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid grid-cols-[72px_1fr] gap-5 border-b border-[#d8cfbd] pb-8 max-[620px]:grid-cols-1">
      <div>
        <span className="inline-flex size-10 items-center justify-center rounded-full border border-[#c2b89f] text-sm text-[#786f60]">
          {number}
        </span>
      </div>
      <div>
        <h3 className="mb-5 text-xl font-medium">{title}</h3>
        {children}
      </div>
    </section>
  );
}

function Field({
  label,
  placeholder,
  type = "text",
  autoComplete,
}: {
  label: string;
  placeholder: string;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium text-[#2a261f]">
      {label}
      <input
        autoComplete={autoComplete}
        className="field-control"
        placeholder={placeholder}
        type={type}
      />
    </label>
  );
}

function UploadBox({ title }: { title: string }) {
  return (
    <label className="grid min-h-28 place-items-center rounded-md border border-dashed border-[#b8ad96] bg-[#fffaf1] px-4 text-center text-sm font-medium text-[#2a261f]">
      <input type="file" className="sr-only" />
      <span>
        {title}
        <small className="mt-2 block font-normal text-[#746b5e]">
          Cliquez pour ajouter un fichier
        </small>
      </span>
    </label>
  );
}
