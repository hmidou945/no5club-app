import type { Metadata } from "next";

const submissions = [
  {
    name: "Lina Morel",
    handle: "@linamrl",
    email: "lina@example.com",
    mainNetwork: "Instagram",
    followers: "184k",
    status: "Nouveau",
    rate: "850 EUR",
    submittedAt: "Aujourd'hui, 14:22",
  },
  {
    name: "Nassim Benali",
    handle: "@nassimfit",
    email: "nassim@example.com",
    mainNetwork: "TikTok",
    followers: "92k",
    status: "A verifier",
    rate: "420 EUR",
    submittedAt: "Hier, 18:07",
  },
  {
    name: "Maya Studio",
    handle: "@mayastudio",
    email: "maya@example.com",
    mainNetwork: "YouTube",
    followers: "310k",
    status: "Eligible",
    rate: "1 500 EUR",
    submittedAt: "16 aout, 10:41",
  },
];

const actions = ["Voir fiche", "Valider", "Relancer", "Archiver"];

export const metadata: Metadata = {
  title: "Nº5 CLUB - Admin",
  description: "Espace admin securise pour le suivi des fiches influenceurs.",
};

export default function AdminPage() {
  return (
    <main className="min-h-screen bg-[#0d0c0a] text-[#f7f1e7]">
      <section className="mx-auto grid min-h-screen w-full max-w-[1440px] grid-cols-[360px_1fr] max-[980px]:grid-cols-1">
        <aside className="border-r border-[#2c2923] px-8 py-8 max-[720px]:px-5 max-[720px]:py-6">
          <p className="brand-mark text-[28px] font-semibold tracking-[0.02em]">
            Nº5 CLUB
          </p>
          <div className="mt-12 max-w-[280px] max-[980px]:mt-8 max-[980px]:max-w-none">
            <p className="text-xs uppercase tracking-[0.22em] text-[#b9ad93]">
              Admin access
            </p>
            <h1 className="mt-4 text-4xl font-medium leading-tight max-[720px]:text-3xl">
              Fiches influenceurs recues.
            </h1>
            <p className="mt-5 text-sm leading-6 text-[#c9c0ad]">
              Cette page sera protegee par un compte admin. En version test, elle
              sert a valider l'organisation et les actions avant branchement BDD.
            </p>
          </div>

          <form className="mt-10 rounded-md border border-[#2c2923] bg-[#15130f] p-4">
            <h2 className="text-base font-medium">Connexion admin</h2>
            <label className="mt-4 grid gap-2 text-sm text-[#d8cfbd]">
              Email
              <input
                className="admin-control"
                placeholder="admin@no5club.com"
                type="email"
              />
            </label>
            <label className="mt-4 grid gap-2 text-sm text-[#d8cfbd]">
              Mot de passe
              <input className="admin-control" placeholder="••••••••" type="password" />
            </label>
            <button className="mt-5 h-11 w-full rounded-md bg-[#d7c99a] px-4 text-sm font-semibold uppercase tracking-[0.12em] text-[#171511]">
              Se connecter
            </button>
          </form>
        </aside>

        <section className="bg-[#f5f0e6] px-8 py-8 text-[#171511] max-[720px]:px-4 max-[720px]:py-5">
          <div className="mx-auto max-w-[1040px]">
            <header className="flex items-start justify-between gap-5 border-b border-[#d8cfbd] pb-6 max-[760px]:block">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#786f60]">
                  Tableau de bord
                </p>
                <h2 className="mt-3 text-3xl font-medium max-[720px]:text-2xl">
                  Formulaires soumis
                </h2>
              </div>
              <div className="flex gap-2 max-[760px]:mt-5">
                <button className="h-10 rounded-md border border-[#c7bda9] bg-[#fffaf1] px-4 text-sm font-medium">
                  Export CSV
                </button>
                <button className="h-10 rounded-md bg-[#171511] px-4 text-sm font-medium text-[#f5f0e6]">
                  Nouveau lien
                </button>
              </div>
            </header>

            <div className="mt-6 grid grid-cols-4 gap-3 max-[900px]:grid-cols-2 max-[520px]:grid-cols-1">
              {[
                ["Recus", "24"],
                ["Nouveaux", "6"],
                ["A verifier", "9"],
                ["Valides", "11"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-md border border-[#d8cfbd] bg-[#fffaf1] p-4">
                  <p className="text-sm text-[#746b5e]">{label}</p>
                  <p className="mt-2 text-3xl font-medium">{value}</p>
                </div>
              ))}
            </div>

            <div className="mt-6 rounded-md border border-[#d8cfbd] bg-[#fffaf1]">
              <div className="flex items-center justify-between gap-4 border-b border-[#e2d8c6] p-4 max-[720px]:block">
                <h3 className="text-lg font-medium">Dernieres fiches</h3>
                <input
                  className="field-control max-w-[280px] max-[720px]:mt-3 max-[720px]:max-w-none"
                  placeholder="Rechercher un influenceur"
                />
              </div>

              <div className="hidden overflow-x-auto min-[860px]:block">
                <table className="w-full min-w-[820px] border-collapse text-sm">
                  <thead className="text-left text-[#746b5e]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Influenceur</th>
                      <th className="px-4 py-3 font-medium">Reseau</th>
                      <th className="px-4 py-3 font-medium">Abonnes</th>
                      <th className="px-4 py-3 font-medium">Tarif</th>
                      <th className="px-4 py-3 font-medium">Statut</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissions.map((submission) => (
                      <tr key={submission.email} className="border-t border-[#e2d8c6]">
                        <td className="px-4 py-4">
                          <p className="font-medium">{submission.name}</p>
                          <p className="mt-1 text-[#746b5e]">{submission.handle}</p>
                        </td>
                        <td className="px-4 py-4">{submission.mainNetwork}</td>
                        <td className="px-4 py-4">{submission.followers}</td>
                        <td className="px-4 py-4">{submission.rate}</td>
                        <td className="px-4 py-4">
                          <Status label={submission.status} />
                          <p className="mt-1 text-xs text-[#746b5e]">
                            {submission.submittedAt}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            {actions.slice(0, 3).map((action) => (
                              <button
                                key={action}
                                className="h-8 rounded-md border border-[#c7bda9] px-3 text-xs font-medium"
                              >
                                {action}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 p-3 min-[860px]:hidden">
                {submissions.map((submission) => (
                  <article
                    key={submission.email}
                    className="rounded-md border border-[#e2d8c6] bg-[#fdf7ec] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-medium">{submission.name}</h4>
                        <p className="mt-1 text-sm text-[#746b5e]">
                          {submission.handle} · {submission.mainNetwork}
                        </p>
                      </div>
                      <Status label={submission.status} />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <Info label="Abonnes" value={submission.followers} />
                      <Info label="Tarif" value={submission.rate} />
                      <Info label="Recu" value={submission.submittedAt} />
                      <Info label="Email" value={submission.email} />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      {actions.map((action) => (
                        <button
                          key={action}
                          className="h-9 rounded-md border border-[#c7bda9] px-3 text-xs font-medium"
                        >
                          {action}
                        </button>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>
      </section>
    </main>
  );
}

function Status({ label }: { label: string }) {
  return (
    <span className="inline-flex rounded-full border border-[#c7bda9] bg-[#f5f0e6] px-3 py-1 text-xs font-medium text-[#4b4335]">
      {label}
    </span>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <p>
      <span className="block text-xs uppercase tracking-[0.12em] text-[#8a806f]">
        {label}
      </span>
      <span className="mt-1 block break-words font-medium">{value}</span>
    </p>
  );
}
