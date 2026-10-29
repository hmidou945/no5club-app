# N5 CLUB - Application et reprise du projet

Application professionnelle de mise en relation entre creators et businesses,
avec inscription publique, administration des candidatures et CRM commercial.
Site : <https://n5club.ae>.

Connexion commerciale Claude Desktop preparee :
[guide et limites](integrations/claude-desktop/README.md).
Elle reste desactivee par defaut ; aucune ouverture de donnees par le seul deploy.

## Lire avant de reprendre

1. [AGENTS.md](AGENTS.md) : regles de travail et precautions.
2. [ETAT_DU_PROJET.md](ETAT_DU_PROJET.md) : decisions validees, etat reel,
   sauvegardes, problemes ouverts et prochaines etapes.
3. Le code concerne et les briefs du fondateur, si disponibles.

**Point de reprise : 27 octobre 2026.** Nouvelle autorisation du fondateur :
publier les modifications demandees apres validation, puis deploiement automatique
Hostinger. Derniere demande : remplacement integral par la politique fournie,
version publique 1.0 du 26 octobre 2026, avec un identifiant d'acceptation interne
distinct (`1.0-2026-10-27-profile-sharing`). Voir `ETAT_DU_PROJET.md`.
Derniere version applicative publiee avant cette intervention :
`0b901c24ff1a220742d8124511bd7c25152301ac`. La preparation documentaire est
conservee localement, sans push et sans deploiement. Ne pas confondre le commit
documentaire de reprise avec une nouvelle version du site.

Le precedent README est conserve dans
`outputs/reprise-2026-10-27/README.avant-reprise.md`. Le starter vinext,
Cloudflare/D1 et ses fichiers non suivis ne sont PAS l'architecture de production.
`HOSTINGER_DEPLOYMENT.md` est historique : ses mentions d'un admin mockup et
d'une base non connectee sont obsoletes.

## Architecture

| Element | Etat actuel |
| --- | --- |
| Frontend et serveur | Next.js 16.2.6, React 19.2.6, TypeScript, Tailwind CSS 4 |
| Runtime | Node.js 22.x ; build Next.js avec Webpack |
| Depot | `https://github.com/hmidou945/no5club-app.git`, branche `main` |
| Hebergement | Hostinger ; un push sur `main` declenche le deploiement |
| Base, authentification, fichiers | Supabase, projet `fotjydzlbfmyqkviywjo` |
| Email | Hostinger SMTP, expediteur `contact@n5club.ae` |
| Secrets | Variables privees Hostinger, jamais navigateur ou Git |

Hostinger : serveur en Inde, sauvegardes annoncees a Singapour.
Supabase et fichiers uploades : Irlande (`eu-west-1`). Ces emplacements figurent
aussi dans la politique officielle fournie par le fondateur.

## Parcours

| URL | Fonction |
| --- | --- |
| `/` | Landing, questionnaires Creator / Business et confirmations |
| `/admin` | Candidatures, demandes, exports et confidentialite |
| `/sales` | CRM : prospects, attribution, activites et relances |
| `/privacy` | Nouveau texte fourni par le fondateur, version publique 1.0 du 26 octobre 2026 |
| `/membership#token=...` | Lien individuel temporaire de confirmation/retrait |

Les inscriptions passent par `/api/registration`. Les fichiers sont transferes
seulement a la soumission finale dans le bucket prive `creator-uploads`.
L'admin utilise `/api/member-admin/...` ; Auth et les appels Sales autorises
passent par le proxy borne `/api/supabase/...`.

Les captures d'insights et de rate card sont facultatives ; la photo de profil
Creator reste obligatoire. Cultural Background et Languages sont multiselect,
separes de Nationality. IA des tarifs, rappels et purges automatiques sont
desactives. L'acceptation SMTP d'un test a ete verifiee, pas sa reception finale.

## Travail local

Prerequis : Node.js `>=22.13.0`. La production Hostinger utilise npm.

```powershell
npm install
node node_modules/next/dist/bin/next dev -H 127.0.0.1 -p 3000
```

Choisir un autre port s'il est occupe. Ne pas arreter un serveur d'une autre
tache. Inspecter tout lockfile modifie par une installation avant de le versionner.

```powershell
node node_modules/next/dist/bin/next build --webpack
```

Faire le build dans un environnement propre ou une copie de validation si le
checkout est deja modifie : Next.js peut reecrire `tsconfig.json` et des fichiers
generes. Sous PowerShell, utiliser directement `next start` ; le script
`npm start` contient une expression de shell Linux destinee a Hostinger.

`.env.example` recense les variables, sans secrets. Utiliser une base de test
ou les fixtures locales, jamais les donnees de production par defaut.

## Tests existants

SQL autonome, PostgreSQL local en memoire via PGlite, sans Supabase reel :

```powershell
node tests/privacy/pg-test.mjs
```

Pour les tests HTTP, ouvrir trois terminaux locaux :

1. A la racine : `node tests/privacy/fixtures.cjs` (fausse API sur le port 4999).
2. Dans la copie construite avec le code a tester, lancer le serveur ci-dessous.
3. A la racine : `node tests/privacy/api.cjs` (cible fixee au port 3003).

```powershell
$env:SUPABASE_URL='http://127.0.0.1:4999'
$env:SUPABASE_SECRET_KEY='test-server-key'
$env:SUPABASE_PUBLISHABLE_KEY='test-public-key'
$env:PRIVACY_CRON_SECRET='test-cron-secret-12345678901234567890'
$env:PRIVACY_CRON_ENABLED='false'
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3003
```

Ne pas fournir de vrais identifiants SMTP aux tests. L'ancien
`tests/rendered-html.test.mjs` et les fichiers Vite/D1 non suivis proviennent du
starter ; ils ne sont pas la suite de validation de cette production.

## Sauvegardes et reprise

Le code versionne existe dans GitHub et une archive Git locale verifiee.
**Cela ne sauvegarde ni les donnees Supabase ni les fichiers des membres.**
Le panneau Supabase Free indique qu'aucune sauvegarde de projet n'est incluse.
La sauvegarde Hostinger du site ne couvre pas cette base externe.

Voir les constats dans [ETAT_DU_PROJET.md](ETAT_DU_PROJET.md).
[PRIVACY_DEPLOYMENT.md](PRIVACY_DEPLOYMENT.md) decrit les migrations, mais il
ne faut pas les rejouer sur une base existante sans verifier schema et droits.
`PRIVACY_CRON_ENABLED` reste `false` jusqu'a une activation explicitement validee.

Pour une nouvelle conversation, ouvrir ce meme dossier et demander :

> Reprends N5 CLUB. Lis AGENTS.md, README.md et ETAT_DU_PROJET.md, verifie Git
> et resume l'etat avant d'agir. Ne modifie rien en production sans mon accord.

Ces fichiers constituent la memoire durable du projet, pas une garantie de
disposer de toute l'ancienne transcription dans un nouveau chat. Continuer a
y noter les decisions importantes apres chaque intervention.
