# Etat du projet N5 CLUB

Derniere mise a jour : 30 octobre 2026. Fuseau de reference : Europe/Paris.
Memoire de reprise pour un nouveau chat ; le code reste la reference du fonctionnement.

### 30 octobre : correction de plateforme, paquet Mac

- Le fondateur precise que son associee est sur Mac : macOS, pas iOS.
  Ne pas lui transmettre le lanceur Windows.
- Lanceur prepare-macos.command, guide anglais et paquet personnalise
  outputs/N5-CLAUDE-INSTALL-MAC.zip. Compte deja renseigne ; aucun secret inclus.
  Generation sur son Mac, partage de la seule empreinte activation.sql.
- Pas de modification serveur/Supabase/Privacy ni activation. Recette sur son
  Mac encore a faire ; conditions Claude et perimetre a confirmer a l'activation.
- Archive verifiee : 11 fichiers, aucun fichier de credentials, scripts en LF
  avec permissions Unix. Pas de validation d'execution native macOS disponible.

### 30 octobre : serveur Claude prepare, paquet Windows pour le compte choisi

- Le fondateur choisit explicitement admin@n5club.ae, puis demande de poursuivre.
  Verification Supabase en lecture seule : profil Sales actif, Auth lie,
  role founder_admin. Son perimetre couvre TOUS les prospects commerciaux,
  coordonnees professionnelles comprises. Pas seulement des leads attribues.
  La cle reste individuelle, mais l'audit Sales sera attribue a ce compte
  partage ; cela ne suffit pas a identifier quelle personne utilise son login.
- Deploiement du commit 20b91db confirme par POST public : 503 avec le message
  exact "Claude Sales connection is not enabled." La route est en ligne,
  verrouillee. Aucune donnee de prospect transmise a Anthropic.
- supabase-claude-sales-setup.sql applique avec succes dans le projet existant,
  apres nouvel essai PGlite passe et comparaison integrale du texte dans
  l'editeur. Preparation interne uniquement, aucune connexion autorisee creee.
  Controle live : schema installe, 0 connexion, 0 active, execution serveur oui,
  anon/authenticated non, RLS active sur les trois tables privees.
  Variable Hostinger non modifiee ; aucune cle ni mot de passe genere pour elle.
- Ajout du lanceur prepare-windows.cmd. Paquet personnalise Windows, compte
  deja renseigne, sans secret : outputs/N5-CLAUDE-INSTALL-WINDOWS.zip.
  Guide anglais START-HERE.txt et preuves dans outputs/claude-handoff-2026-10-30/.
  La politique proposee distingue maintenant fondateur et compte commercial.
  Politique officielle inchangee.
- A faire sur SON PC : installer Claude Desktop et Node LTS, extraire dans un
  dossier prive stable, lancer INSTALL-N5-CLAUDE.cmd, renvoyer uniquement
  private-access/activation.sql (empreinte). Ne jamais envoyer connection.env.
  Les fichiers generes ne sont pas dans le paquet remis.
- Avant acces reel : confirmer son type de compte Claude et les conditions de
  traitement/information Privacy ; confirmer l'ouverture du perimetre fondateur
  lors de l'activation de l'empreinte. Ensuite seulement activer cote serveur,
  fusionner la config Claude Desktop et faire la recette sans envoi.
- Verification code : PGlite SQL passe ; node --check sur generateur et serveur.
  Le lanceur n'a pas ete execute sur le PC de l'associee ; installation et recette
  utilisateur non realisees. La fermeture HTTP et les grants sont verifies live.
- Lanceur et documentation pousses sur main : commit bd0e144. Le deploiement
  verifie ci-dessus est celui du connecteur 20b91db ; pas de changement runtime
  dans bd0e144 (lanceur PC et documentation uniquement).

### 29 octobre : connexion Claude Sales preparee, acces reel non active

- Demande explicite du fondateur : realiser la connexion commerciale attendue
  par son associee. Elle utilisera un autre compte qu'Alicia ; son email n'a pas
  encore ete fourni. Decision expliquee : cle technique Claude separee et
  revocable, rattachee a un humain Sales actif, pas de faux compte admin autonome.
- Architecture retenue : MCP local stdio sur son PC, API HTTPS bornee du site,
  fonction SQL serveur. Aucun login PostgreSQL, mot de passe Sales ou secret
  Supabase sur son PC. Huit outils CRM, aucun outil Creator ni envoi/suppression.
  C'est une alternative bornee a l'option B du message ; pas le connecteur OAuth
  complet avec boutons Approve & send du PDF.
- Fichiers : app/api/claude-sales/route.ts, supabase-claude-sales-setup.sql,
  integrations/claude-desktop/ (connecteur, generation privee de cle, guide,
  proposition de texte Privacy), tests/claude-sales/ ; variable exemple
  CLAUDE_SALES_ENABLED=false. Aucune cle generee pour la production.
- SQL prepare, NON applique. Aucun droit de production ni variable serveur
  modifies. Migration sans connexion active ; seul service_role peut appeler
  le courtier SQL, les nouvelles tables sont privees avec RLS. Comptes commerciaux
  et managers limites a leurs leads ; fondateur seul transversal. Expiration
  par defaut 30 jours, revocation, audit avec humain et connexion.
- Ecarts documentes : nouveaux leads New (statut existant), notes dans activites
  Other ; next_step/lost_reason dans schema prive. Brouillons consultables dans
  Claude, pas de nouvel ecran Sales. Drapeau do_not_contact gere par admin SQL,
  immutable via Claude ; Lost et Not Interested bloquent aussi les brouillons.
  Import CSV 461 prospects et outils Creator non realises dans ce perimetre.
- Validation executee : tests/claude-sales/sql.test.mjs (PGlite, migration rejouee,
  huit outils, attribution/manager, refus hors perimetre, doublons, blocage contact,
  expiration, revocation, compte inactif et grants), api.test.mjs (mocks sans reseau,
  feature gate, auth, taille, hash et erreurs), integrations/claude-desktop/test.mjs
  (SDK MCP, validation et vrai lancement stdio), ESLint route, build Next webpack
  dans copie isolee outputs/cultural-background-validation. Tous passes.
- Reste avant activation : identite du compte humain, accord sur les droits,
  validation conditions Anthropic et information Privacy (proposition separee,
  politique officielle inchangee), installation PC, generation locale de cle,
  migration et empreinte d'activation, variable serveur et recette reelle.
- Commit `20b91db`, pousse sur main le 29 octobre. Publication Git terminee ;
  controles HTTP successifs encore 404. Deploiement Hostinger non confirme,
  ne pas annoncer la nouvelle route en ligne avant un controle concluant.

### 28 octobre : comparaison hebergement, aucune migration engagee

- Le fondateur demande de verifier faisabilite Hostinger (photos, espace,
  fiabilite) et avantages de Supabase avant de choisir, pas de migrer.
- Pack Business confirme dans hPanel. Quota contractuel et espace libre exacts
  non obtenus : details Hostinger sans affichage exploitable. Reference publique
  actuelle : 50 Go disque pour l'offre Web Node.js, 3 Go par base MySQL ; ces
  nombres ne sont pas une mesure de l'espace disponible du compte.
- Point bloquant a lever : selon la documentation Hostinger, hbuilds/public_html
  sont remplaces par les deploiements ; stockage prive persistant des uploads,
  acces runtime et restauration des sauvegardes a valider hors production.
- Supabase Pro garde Auth, RLS, liens signes, fichiers prives et SQL actuels ;
  supprime la pause pour inactivite. Ce n'est pas une garantie zero panne.
  Les sauvegardes DB Pro n'incluent pas les photos/PDF Storage.
- Audit et sources : outputs/reprise-2026-10-27/comparatif-hebergement-2026-10-28.md.
  Aucune fonctionnalite, base, variable, droit, abonnement ou deploy modifie.

### 28 octobre : diagnostic du refus Admin pour le compte Sales signale

- Capture du fondateur : compte Alicia utilise sur Admin login (/admin).
- Controle Supabase en lecture seule : compte Auth present, email confirme,
  compte non banni, profil Sales actif ; aucun member_operator actif ni entree
  dans l'ancienne allowlist admin pour ce compte.
- Le code /admin exige un member_operator actif ; la page /sales utilise le
  profil Sales. Le compte doit donc utiliser /sales pour le CRM commercial.
- Aucun mot de passe lu, teste ou modifie. Le message generique ne permet pas
  d'exclure un autre echec Auth sans une connexion reelle sur le bon portail.
- Aucun droit ajoute, aucune promotion, suppression ou recreation de compte.
  Aucun changement applicatif, push ou deploiement pour ce diagnostic.

### 28 octobre : nettoyage des essais termine apres confirmation explicite

- Le fondateur confirme que toutes les inscriptions actuelles sont des tests,
  puis identifie les deux tables par captures : Creator ET Business.
- Inventaire en lecture seule : 22 creator_applications, 7 business_requests,
  34 objets dans creator-uploads (26 encore lies aux profils, 8 non lies).
  Comptes a conserver : 1 member_operator et 2 sales_profiles ; Auth/admin/CRM
  et reglages de confidentialite hors du perimetre de suppression.
- Script de suppression prepare dans outputs/reprise-2026-10-27/
  suppression-tests-2026-10-28-a-confirmer.sql, sans donnees de membre.
  Garde par nombre ET empreinte des identifiants ; arret si inventaire change.
  La suppression physique des fichiers reste a faire via Storage, pas par SQL
  sur storage.objects. Aucun cron de maintenance a activer pour cette tache.
- Confirmation finale recue du fondateur avant execution : 22 Creator, 7 Business
  et 34 fichiers. Script garde execute dans Supabase ; audit agrege ajoute.
  Les triggers ont retire les consentements/jetons/listes/taches lies aux profils.
- Fichiers physiquement supprimes par l'interface Storage, dossiers insight-files,
  profile-photos et rate-cards. Bucket creator-uploads conserve et prive.
- Nettoyage de member_file_deletions : une premiere requete trop large a ete
  refusee par revue automatique avant execution. Requete remplacee par garde
  exigeant exactement 34 chemins et la meme empreinte que les fichiers confirmes
  (`68078ad674d83d54a7b8953053f41c80`), ainsi que Storage vide. Controle puis
  execution reussis ; aucune autre demande de suppression effacee.
- Resultat final verifie : 0 Creator, 0 Business, 0 objet Storage, 0 tache de
  suppression fichier ; 1 operateur et 2 profils Sales conserves. Tables, Auth,
  CRM, reglages et droits conserves. Aucun cron active.
- Capture sans donnees de membres, realisee APRES vidage du bucket :
  outputs/reprise-2026-10-27/bucket-tests-vide-2026-10-28.png.
- Revue automatique : enregistrement d'une capture Supabase refuse car risque
  de donnees personnelles. Capture abandonnee ; inventaire sans export poursuivi.
- Supabase : offre Pro ouverte dans Billing de l'organisation N5 CLUB,
  prix affiche "From $25.00 / month" (USD, pas un prix fixe en EUR). Aucun
  clic final d'achat ni abonnement active. L'organisation est encore Free.
  Page laissee au fondateur pour verifier taxes/conversion et payer lui-meme.
- Pas de modification applicative, commit, push ou deploiement pour cet inventaire.

### Derniere demande : nouveau texte integral fourni par le fondateur

- Remplacer toute la politique par le contenu de la piece jointe du 27/10/2026,
  titre N°5 CLUB Privacy Policy, date 26 October 2026, version publique 1.0.
  Texte conserve mot pour mot, 12 titres en gras, paragraphes et listes preserves.
  Le message d'accompagnement et ses separateurs ne font pas partie de la page.
- SHA-256 du texte seul (UTF-8, LF) :
  `f7aa078ed0e1ee90983f6ce34bcebd3f5779d8b38b1478048b80d28a1621cd37`.
- Case Privacy des deux formulaires : phrase exacte fournie sur l'acceptation
  de la politique et la presentation possible du profil aux businesses.
  Case non precochée ; contact facultatif et age 18+ inchanges. Pas de nouvelle
  case culturelle. Aucune transmission de profil, ouverture de droits ou action
  sur les membres n'est autorisee par les phrases de la piece jointe seules.
- La version publique 1.0 existe deja dans l'historique : revision interne
  `1.0-2026-10-27-profile-sharing` pour distinguer les nouvelles acceptations.
  Script `supabase-privacy-policy-profile-sharing.sql`, garde 1.2/revision cible,
  aucun consentement historique converti. Le booleen culturel reste faux pour
  les nouvelles inscriptions : aucun consentement distinct demande ou fabrique.
- Fichiers : policy-content, metadata /privacy, lib/privacy, ConsentBlock,
  fixtures/tests HTTP et SQL, script de version, documents de reprise.
- Controle exact du texte et du rendu de la phrase Privacy des deux formulaires
  reussi ; 16 groupes SQL passes, dont preservation des consentements historiques.
  Build Webpack et TypeScript passes en copie isolee ; 19 groupes HTTP passes.
  Navigateur local : nouveau texte present, 12 titres de section dans h2/strong.
  Publication terminee : commit `cd171a9c4f3f8f47619bb23175df3b246a489fd2`
  pousse sur main. Texte public compare mot pour mot a la piece jointe apres
  deploiement ; 12 titres h2/strong confirmes dans le navigateur de production.
- Supabase : revision `1.0-2026-10-27-profile-sharing` activee apres apparition
  du nouveau texte en ligne ; resultat controle avec `server_access_only=true`.
  Aucun membre ni consentement historique reecrit.
- Six bundles publics controles : nouvelle phrase Privacy et revision unique
  presentes, aucune case culturelle distincte. Pas de soumission fictive en production.
  Capture `outputs/reprise-2026-10-27/politique-fournie-publiee.png` ; archive
  `code-politique-fournie.bundle` creee et verifiee dans ce meme dossier.
  Serveurs locaux de validation arretes. Ce resultat final reste local apres le
  push pour eviter un second deploiement purement documentaire.
- Nouvelle politique fournie, pas de validation juridique effectuee ; aucun
  changement de permissions, cron, SMTP, analytics, IA ou partage des profils.

### Derniere decision : retrait des mentions de consentement culturel

- Le fondateur annule le consentement culturel dans la case finale : retirer
  les mentions dans Profile, dans ConsentBlock et dans le paragraphe culturel
  dedie de la politique. Le champ Cultural Background et ses choix restent.
- Politique 1.2 du 27 octobre 2026. Les mentions factuelles de collecte et de
  non-partage de Cultural Background restent, car le champ est toujours collecte.
  La case generale Privacy, le contact facultatif et la case 18+ restent inchanges.
- API : plus de consentement culturel demande ou deduit ; les nouvelles
  inscriptions enregistrent `consent_cultural_background=false`, meme avec une
  origine renseignee. Aucun choix historique n'est reecrit.
- Nouveau script `supabase-privacy-policy-v1-2.sql` : seule la version courante
  passe de 1.1 a 1.2, apres apparition de l'application 1.2 en ligne.
- Fichiers : formulaire, ConsentBlock, API registration, lib/privacy, texte et
  metadata Privacy, fixtures/tests HTTP et SQL, script de version, docs de reprise.
- Tests : build Webpack et TypeScript passes en copie isolee ; 15 groupes SQL
  passes avec preservation exacte des consentements historiques lors du passage
  1.2 ; 19 groupes HTTP passes, dont origines multiples sans consentement culturel,
  champ vide et Prefer not to say. Premier lancement HTTP : erreur locale 503
  sur dashboard Operations ; disponibilite des deux serveurs verifiee puis
  relance complete reussie. Cause de ce premier echec non etablie.
- Rendu de ConsentBlock controle : aucune mention culturelle, cases decochees,
  trois cases Creator (Privacy, contact, age) et une Business (Privacy).
- Publication terminee : commit `267b87ff40aa58ed93a319a0baed3239fdd17969`
  pousse sur main. Hostinger a affiche le demarrage de construction ; nouvelle
  politique 1.2 ensuite constatee en ligne (HTTP 200) et dans le navigateur.
- Supabase : script 1.2 applique apres bascule du site ; resultat controle
  `policy_version=1.2`, `server_access_only=true`. Aucune fiche membre modifiee.
- Six bundles publics controles : aucune declaration de consentement culturel
  ni mention de consentement a l'etape finale pour ce champ ; selecteur conserve,
  consentement general Privacy conserve. Aucun formulaire fictif en production.
- Capture : `outputs/reprise-2026-10-27/politique-v1-2-publiee.png`.
  Archive `code-politique-v1-2.bundle` creee et verifiee dans le meme dossier.
  Ce resultat final est consigne localement apres le push, pour eviter un second
  deploiement purement documentaire. Serveurs de fixtures et de test arretes.
- Cette decision ne constitue pas une validation juridique de la collecte ou de
  l'utilisation du champ sans consentement culturel specifique.

### Evolution suivante autorisee : politique et publication directe

- Le fondateur autorise desormais le push sur main apres validation des
  modifications demandees, sans reconfirmation ; Hostinger deploie automatiquement.
  Cela remplace le mandat documentaire precedent pour cette intervention.
- Cultural Background reste facultatif et multiselect, sans case dans Profile.
  La case finale Privacy obligatoire contient maintenant la declaration explicite
  pour l'origine volontairement renseignee ; contact reste separe et facultatif.
- Politique 1.1 du 27 octobre 2026 : acceptation active obligatoire pour les deux
  formulaires, utilisation culturelle facultative expliquee, retrait possible.
  Nouvelle version conservee dans les consentements ; anciens profils non convertis.
- API : consentement culturel vrai seulement si une vraie origine est renseignee
  ET si la case finale de la version 1.1 a ete acceptee ; sinon faux.
- `supabase-privacy-policy-v1-1.sql` ne change que la version active dans
  `member_privacy_settings`, avec garde de version et execution idempotente.
  Aucun schema, droit, cron, secret ni consentement historique a modifier.
- Fichiers : formulaire, ConsentBlock, API registration, lib/privacy, texte et
  metadata /privacy, fixtures/tests API et SQL, script de version, documents de reprise.
- Tests : build Webpack et TypeScript passes en copie isolee ; 19 groupes HTTP
  passes avec origine multiple, champ vide et Prefer not to say ; 14 groupes SQL
  passes incluant transition 1.1, idempotence et preservation des anciens choix.
  Politique 1.1 controlee dans le navigateur local. Aucun email reel envoye.
- Publication terminee : commit `c856bf93565369b8f8bfa98c9310f60f68ead79d`
  pousse sur main ; politique 1.1 et nouveaux bundles publics verifies en ligne.
  Le panneau Hostinger reste bloque au chargement : son statut interne Terminé
  n'a pas pu etre lu, mais la nouvelle version est bien servie par n5club.ae.
- Supabase : script de version applique apres apparition de la politique 1.1
  en ligne ; resultat controle `policy_version=1.1`, `server_access_only=true`.
  Aucun profil ni consentement historique modifie par cette operation.
- Verification publique : HTTP 200 pour accueil et politique, six bundles charges,
  ancienne case et ancien blocage client absents, declaration finale presente.
  Capture `outputs/reprise-2026-10-27/politique-v1-1-publiee.png`.
  Bundle Git complet `code-politique-v1-1.bundle` cree et verifie dans ce dossier.
- Ce compte rendu de verification finale reste local, hors du commit deja publie,
  pour eviter un second deploiement purement documentaire.
- Limite : coherence technique testee, pas de certification juridique du regroupement
  des consentements. La recette navigateur Creator complete avec upload reste ouverte.

### Intervention locale suivante : Cultural Background (27/10/2026)

- Nouvelle demande explicite du fondateur : garder le champ et ses choix,
  retirer sa case de consentement distincte et permettre l'envoi sans cette case.
  Cette decision remplace l'ancienne exigence de case culturelle decrite plus bas
  et dans AGENTS.md pour ce parcours.
- `app/N5ClubPlatform.tsx` : case, etat et blocage client retires ; multiselect
  facultatif et choix exclusif Prefer not to say conserves.
- `app/api/registration/route.ts` : blocage de consentement culturel retire ;
  selections conservees, `consent_cultural_background=false` sans consentement
  fabrique. Privacy, age 18+, contact facultatif et photo obligatoire inchanges.
- Les scripts SQL du depot n'imposent pas cette case ; aucune migration ecrite
  ni executee. Le schema reel de production n'a pas ete recontrole.
- `tests/privacy/api.cjs` : inscription avec European et North African sans
  consentement culturel, verification des choix enregistres et du consentement false.
- Validation : build Webpack et TypeScript reussis dans
  `outputs/cultural-background-validation/`, avec certificats systeme Node
  (`--use-system-ca`) ; 19 groupes HTTP passes contre fixtures locales.
  Pas de recette navigateur effectuee. Premiere tentative de build bloquee
  par acces Windows, puis telechargement des polices bloque par certificat
  avant la relance reussie. Aucun changement de dependances.
- Point ouvert avant publication : la politique officielle annonce encore un
  consentement explicite pour le traitement culturel. Texte laisse intact ;
  la suppression de la case ne constitue pas une validation de conformite.
- Aucun commit, push, deploiement, envoi email ou changement de production.
  `tsconfig.json` et les fichiers non suivis preexistants preserves.

## 1. Situation immediate

| Sujet | Etat constate |
| --- | --- |
| Dernier commit applicatif | `0b901c24ff1a220742d8124511bd7c25152301ac` |
| GitHub `main` | Meme hash, verifie par `git ls-remote` le 27/10/2026 |
| Hostinger | Ce commit apparait termine dans l'historique de deploiement |
| Confidentialite | Publiee en `75186a9`, puis controle SMTP en `0b901c2` |
| SMTP | Cinq variables enregistrees ; un message de test accepte par le serveur |
| Reception de ce message | Pas encore confirmee explicitement par le fondateur |
| Rappels et purge automatiques | Desactives : `PRIVACY_CRON_ENABLED=false` |
| Planification de maintenance | Pas de cron ni de secret cron de production valides |
| IA d'extraction et analytics | Non actives |
| Mandat actuel | Documentation et sauvegarde locale seulement, sans deploiement |

Les trois documents de reprise sont conserves dans un commit documentaire local
posterieur a la version applicative, non pousse. Lire `git log` et `git status`
pour son hash et tout changement ulterieur. Ne pas pousser par automatisme : un
push documentaire sur `main` declencherait aussi un deploiement Hostinger.

Au debut de cette reprise, `tsconfig.json` etait marque modifie sans difference
textuelle affichee ; il a ete laisse intact. `README.md` etait un ancien starter
non suivi. Les autres elements non suivis preexistants ont aussi ete preserves :
`.openai/`, `.pnpm-store/`, `app/chatgpt-auth.ts`, `db/`, `drizzle.config.ts`,
`drizzle/`, `examples/`, `package-lock.json`, `pnpm-lock.yaml`,
`tests/rendered-html.test.mjs`, `tmp/`, `tsconfig.tsbuildinfo`, `vite.config.ts`,
`worker/`. Ne pas les ajouter ou les supprimer globalement.

## 2. Produit et decisions visuelles validees

- N5 CLUB connecte influenceurs, models, UGC creators, content creators et bloggers
  avec des entreprises de la beaute, du bien-etre et du lifestyle a Dubai.
- Deux entrees publiques : "I'M A CREATOR" et "I'M A BUSINESS". Ce sont des
  candidatures/demandes, pas la creation d'un compte de connexion public.
- Le fondateur demande des retouches LEGERES sur mobile : plus d'espace,
  image legerement plus grande et centree, CTA un peu plus grands, titre
  "MEET THE CREATORS YOUR BUSINESS NEEDS." un peu plus petit. Pas de refonte.
- Conserver textes et photos coherents entre ordinateur et telephone. Eviter
  les repetitions inutiles du logo ; garder l'entete et le logo principal.
- Utiliser les vrais assets, jamais une capture d'une page entiere comme logo.
  Reference : `public/n5club-wordmark.png`. Favicons, icone Apple et manifest
  sont personnalises ; un ancien logo Safari peut provenir du cache.
- Confirmation Creator : `public/n5club-creator-welcome.png` (760 x 911), logo,
  "Welcome to N5 CLUB" et lien WhatsApp. La meilleure image fournie a remplace
  l'ancien petit visuel ; ne pas revenir au screenshot/source historique.
- Le lien valide est dans la constante `WHATSAPP_COMMUNITY_URL` de
  `app/N5ClubPlatform.tsx`, propose uniquement apres soumission Creator reussie.
- Confirmation Business distincte, visuel `public/n5club-business-partner.png`,
  sans invitation a la communaute Creator. Les deux confirmations ont ete validees.
- Interface principalement en anglais ; explications au fondateur en francais.

## 3. Architecture et carte du code

Next.js 16.2.6, React 19.2.6, Node >=22.13.0, TypeScript et Tailwind 4.
Build de reference : `next build --webpack`. Une compilation Turbopack avait
echoue sur le CSS ; ne pas remettre ce mode ou changer les versions par habitude.
Le starter vinext/Vite/Cloudflare/D1 non suivi n'est pas utilise en production.

| Service | Usage / identification |
| --- | --- |
| GitHub | `https://github.com/hmidou945/no5club-app.git`, branche `main` |
| Hostinger | Application Node.js / Next.js ; serveur en Inde, sauvegardes annoncees a Singapour |
| Supabase | Organisation `N5 CLUB`, projet `n5club`, ref `fotjydzlbfmyqkviywjo` |
| Endpoint | `https://fotjydzlbfmyqkviywjo.supabase.co`, Irlande `eu-west-1` |
| Email | Hostinger, boites connues `admin@n5club.ae` et `contact@n5club.ae` |
| WhatsApp | Lien de communaute volontaire, sans API de retrait de membre |
| FlagCDN | Images des drapeaux du selecteur de nationalite |

| Module | Responsabilite |
| --- | --- |
| `app/N5ClubPlatform.tsx` | Landing, questionnaires, soumission et confirmations |
| `app/globals.css` | Styles communs, responsive, consentements et outils admin |
| `app/layout.tsx`, `public/`, `app/icon.png`, `app/apple-icon.png` | Footer, metadata, logos et icones |
| `app/api/registration/route.ts` | Validation serveur, uploads prives et enregistrement final |
| `app/admin/AdminClient.tsx` | Consultation et qualification des candidatures/demandes |
| `app/admin/AdminPrivacyTools.tsx`, `MemberFiles.tsx` | Exports, corrections, retraits, liens fichiers, operateurs et test email |
| `app/api/member-admin/` | Roles et actions controles cote serveur, exports, audit et MFA |
| `app/sales/SalesPanelClient.tsx` | CRM commercial |
| `app/api/supabase/[...path]/route.ts` | Proxy borne Auth / tables et RPC Sales autorises |
| `app/lib/supabase-server.ts` | Acces Supabase serveur, authentification et audit |
| `app/lib/member-admin-server.ts` | Fichiers signes et jetons de confirmation |
| `app/lib/retention-server.ts` | SMTP, test email, rappels et maintenance protegee |
| `app/components/ConsentBlock.tsx`, `MfaPanel.tsx` | Consentements et authenticator |
| `app/privacy/` | Texte officiel exact et rendu public de `/privacy` |
| `app/membership/`, `app/api/member/route.ts` | Confirmation/retrait via lien individuel |
| `app/api/privacy-maintenance/route.ts` | Endpoint cron prive, execution automatique desactivee |
| `app/api/extract-rate-card/route.ts` | Ancienne capacite IA, actuellement verrouillee |
| `tests/privacy/` | Tests API sur fixtures et migrations sur PGlite |

### Stockage et contrats a preserver

- Inscriptions : `creator_applications`, `business_requests`.
- Confidentialite : `member_privacy_settings`, `member_operators`,
  `member_consent_records`, `member_audit_log`, `member_contact_lists`,
  `member_privacy_tasks`, `member_privacy_tokens`, `member_file_deletions`,
  `member_request_limits`, `member_privacy_job`.
- CRM : `sales_profiles`, `sales_leads`, `sales_activities`, `sales_reminders`,
  `sales_assignment_history`, `sales_audit_log`.
- `admin_users` est l'ancienne allowlist qui a servi a initialiser les operateurs.
  Le navigateur ne doit plus interroger cette table directement.
- Bucket prive `creator-uploads` : `profile-photos/`, `insight-files/`,
  `rate-cards/`. Les nouveaux chemins contiennent l'UUID de soumission.
- Tarifs actuels du formulaire : `insights.rate_card`. Les chemins des fichiers
  ont des colonnes dediees et des representations historiques dans `insights`.
  Lire les helpers avant de changer ces contrats JSON ou de remplir l'ancienne colonne `rates`.
- Localisation et calendrier Business sont regroupes dans `business_requests.notes`
  avec les details de campagne ; ne pas supposer deux colonnes dediees.

## 4. Parcours d'inscription actuels

### Creator : huit etapes

1. Type de creator, multiselect.
2. Centres d'interet, multiselect.
3. Localisation.
4. Plateformes et usernames correspondants.
5. Profil : prenom, nom, email, telephone, date de naissance, nationalite,
   origine culturelle, langues, permis publicitaire et photo.
6. Insights : chiffres et captures si disponibles.
7. Rate card : saisie manuelle et fichier si disponible.
8. Collaborations et consentements finaux.

Nationality a une recherche et des drapeaux couleur, sans drapeau dore de
placeholder. Cultural Background est facultatif, multiselect, separe de la
citoyennete. Options validees : European, Arab / Middle Eastern, North African,
Sub-Saharan African, South Asian, East Asian, Southeast Asian, Central Asian,
Latina / Latin American, Turkish, Mixed Heritage, Other, Prefer not to say.
Ce dernier choix est exclusif ; une vraie origine exige un consentement explicite
distinct. Languages est un autre multiselect, incluant Other.

La photo de profil est obligatoire. Les captures d'insights et le fichier rate
card ne le sont pas. Numero et expiration du permis publicitaire sont facultatifs,
le brief ne l'imposant pas a tous les creators. Le telephone utilise un exemple
neutre ; le champ date a des contraintes de largeur pour ne pas deborder sur mobile.

### Business : sept etapes

Categorie, talents recherches, entreprise, localisation/calendrier, budget,
coordonnees, puis details et consentement de confidentialite. Pas de case 18+
Creator ni d'obligation de contact Creator. Confirmation Business specifique.

### Soumission

- Multipart vers `/api/registration` : metadata, consentements, version de politique
  et UUID de soumission conservant l'idempotence d'une nouvelle tentative.
- Pas de brouillon persistant : reponses en memoire React ; fermer/recharger la
  page peut les perdre. Les fichiers ne partent qu'a la soumission finale.
- Photo : JPG/PNG/WEBP. Pieces facultatives : images ou PDF. Verification du
  contenu, pas uniquement de l'extension declaree.
- Limites : 12 Mo par fichier, huit pieces insights, 48 Mo par requete, quatre
  traitements d'upload simultanes par processus serveur.
- Apres un echec : conserver les reponses dans la page et nettoyer les fichiers
  transferes, ou les mettre en file de nettoyage. Pas de confirmation de faux succes.

## 5. Confidentialite et administration

- Texte officiel du fondateur, version `1.0`, effet le 26 octobre 2026 ; 12 sections
  conservees sans reformulation, titres en gras, lien footer et dans les deux formulaires.
  Source durable : `app/privacy/policy-content.ts`.
- Privacy obligatoire pour les deux parcours. Creator exige 18+ et date de naissance
  admissible. Contact est facultatif. Cases initialement decochees, controles client,
  serveur et SQL. Horodatage UTC, version et choix separes en base.
- Aucun consentement positif n'a ete invente pour les anciennes candidatures.
- Founder/Admin voit tout. Operations ne recoit ni DOB, ni nationalite, ni origine
  culturelle : ce n'est pas un simple masquage HTML.
- Corrections, retraits contact/culturel, export individuel ZIP incluant les vrais
  fichiers, CSV a champs choisis, suppression confirmee et audit sont disponibles.
- CSV : contact et champs sensibles exclus par defaut, formules de tableur neutralisees.
  Lectures, modifications, exports et ouvertures de pieces sont journalises.
- Fichiers : liens signes cinq minutes. Confirmation : jeton de 256 bits hache,
  usage unique, validite 45 jours, dans le fragment d'URL.
- Retrait contact : suppression des listes internes et tache MANUELLE pour les
  listes externes/WhatsApp. Aucune suppression automatique dans la communaute.
- MFA disponible pour operateurs ; un facteur verifie impose AAL2. Derniere
  observation : authenticator admin pas encore active. Ne pas declarer tous les
  comptes proteges sans verification et activation par les titulaires.
- IA rate card non utilisee ; saisie manuelle. Son ancien endpoint exige une cle
  ET une version de politique approuvee. Pas de Google Analytics, Meta Pixel ou
  nouveau service recevant les donnees a activer sans validation.

## 6. Sales et distinction des identites

- Vues : Sales Dashboard, Leads & Prospects, Follow-ups & Activities, Admin Panel.
  Un lead est une entreprise/prospect commercial, pas une fiche Creator.
- Creation, recherche, filtres, priorites, attribution, activites, rendez-vous,
  rappels, rapports et historique. Une attribution protege le lead ; la prise
  d'un lead libre passe par RPC. Les droits d'edition sont appliques par SQL/RLS.
- Roles : `founder_admin`, `sales_manager`, `sales_representative`. Founder/Admin
  gere les employes. Un manager doit avoir `can_reassign_leads` pour reattribuer
  un lead protege. Ne pas promouvoir une representative pour contourner une erreur.
- "Log Email" / "Log WhatsApp" enregistrent une activite CRM ; ce n'est pas
  l'envoi des rappels SMTP ni une integration automatique WhatsApp.
- Connexion Sales = utilisateur Supabase Auth avec mot de passe ET profil
  `sales_profiles` actif dont l'email correspond. L'un ne remplace pas l'autre.
- Employes cites : Amanda, Imene, Ilona, Alicia. Leurs alias de prenom `@n5club.ae`
  ont ete crees sur `admin@n5club.ae` d'apres les captures. Ce ne sont pas quatre
  boites IMAP independantes. Un email personnel est aussi possible si Auth et
  profil actif utilisent le meme email et que sa confirmation est geree.
- Un test Alicia montrait un profil actif mais une erreur Auth. Verifier les
  quatre connexions individuellement ; l'existence du profil ne prouve pas la connexion.
- Le dashboard Supabase se partage par invitation d'organisation et compte propre
  de chaque associe, jamais avec le ChatGPT personnel ou le compte Apple du fondateur.

## 7. Migrations et configuration

Scripts historiques : `supabase-profile-photo-setup.sql`,
`supabase-nationality-setup.sql`, `supabase-ux-brief-v6-setup.sql`,
`supabase-sales-panel-setup.sql`. Ils peuvent creer droits et bootstrap ; ne pas
les rejouer aveuglement sur la base de production existante.

Deux phases de confidentialite appliquees le 27/10/2026 apres tests locaux et
autorisation explicite :

1. `supabase-privacy-setup.sql` : schema additif, consentements, operateurs, audit,
   jetons, nettoyage et fonctions protegees ; anciens profils preserves.
2. `supabase-privacy-activate.sql` : mode serveur strict, retrait des anciens droits
   directs, politique restrictive sur le bucket Creator.

Apres activation : lecture publique directe des deux tables d'inscription refusee
(HTTP 401), lecture privee du serveur fonctionnelle. Aucune suppression de profil
pour ces migrations. Le script de rollback d'acces diminue les restrictions : il
n'est ni une sauvegarde ni un correctif ordinaire a executer.

| Variable privee Hostinger | Usage / etat |
| --- | --- |
| `SUPABASE_URL` | Endpoint du projet |
| `SUPABASE_PUBLISHABLE_KEY` | Auth/proxy, cote serveur |
| `SUPABASE_SECRET_KEY` | Cle privee existante, jamais `NEXT_PUBLIC_*` |
| `SMTP_HOST`, `SMTP_PORT` | Connexion chiffree Hostinger |
| `SMTP_USER`, `SMTP_FROM` | Compte/expediteur `contact@n5club.ae` |
| `SMTP_PASSWORD` | Saisi directement par le fondateur ; ne jamais copier dans le chat/Git |
| `PRIVACY_CRON_ENABLED` | `false` volontairement |
| `PRIVACY_CRON_SECRET` | Pas configure/valide pour executer en production |
| `RATE_CARD_AI_APPROVED_POLICY_VERSION` | Non active ; nouvel accord indispensable |

Un seul test email a ete autorise vers l'adresse personnelle donnee dans le chat.
Le serveur l'a accepte ; la livraison finale Yahoo reste a confirmer. Les tests
admin ont un message fixe sans donnees de membre, un audit et un delai d'une minute.

Regles de conservation CODEES mais non activees : rappel Creator apres 23 mois ;
suppression apres 24 mois sans activite ET au moins 30 jours apres un rappel
effectivement envoye. Echec d'envoi = pas de suppression. Incomplets et objets
orphelins : six mois. L'activite correspond a l'inscription ou confirmation du
membre, pas a une consultation par l'admin. Voir `PRIVACY_DEPLOYMENT.md`.

## 8. Sauvegardes verifiees le 27/10/2026

| Couche | Constat | Limite |
| --- | --- | --- |
| Code | GitHub `main` a `0b901c2`, historique local, `git fsck` sans corruption signalee | Pas les fichiers non suivis ni les donnees externes |
| Archives Git locales | Bundles complets dans `outputs/reprise-2026-10-27/`, verification par `git bundle verify` | Meme machine/disque, pas un support independant |
| Ancien README et config | `README.avant-reprise.md`, `tsconfig.avant-reprise.json` dans ce dossier | Pas une image complete des fichiers locaux non suivis |
| Hostinger | Sauvegardes automatisees quotidiennes ; derniere affichee `2026-10-26 19:52` | Heure telle qu'affichee ; caches/archives/exports DB exclus selon le panneau |
| Base Supabase | Panneau : `Free Plan does not include project backups` | Aucune sauvegarde de projet incluse constatee |
| Supabase Storage | Pas de copie independante verifiee des objets | Une sauvegarde SQL seule ne contient pas les photos/PDF |

L'historique des deploiements Hostinger ne remplace PAS un backup de Supabase.
Aucune restauration de production n'a ete lancee. Un blob Git orphelin est signale
par `fsck` ; ce n'est pas une corruption et il n'a pas ete supprime. Aucun tag ni
stash n'etait present au debut de cette reprise.

Archives de cette reprise, dans `outputs/reprise-2026-10-27/` :

- `code-avant-documentation.bundle` : historique complet, HEAD applicatif `0b901c2`.
- `code-et-documentation.bundle` : historique et commit local des trois documents.
- `MANIFESTE.md` : hashes SHA-256, limites de couverture et verification effective
  par clonage dans un nouveau dossier local de recuperation.
- `hostinger-sauvegardes.jpg`, `supabase-sauvegardes.jpg` : constats des panneaux,
  sans export des donnees des membres.

`outputs/` est ignore par Git : ces archives ne sont pas dans GitHub. Les fichiers
non suivis de l'ancien starter restent en place. Ne pas les effacer et ne pas
presenter les bundles comme une sauvegarde complete de la base ou du poste.

### Recuperation prudente

Verifier un bundle puis le cloner dans UN NOUVEAU dossier, jamais sur le checkout
de travail. Preferer un correctif cible ou un revert valide a un reset destructif.
Un frontend d'avant confidentialite peut etre incompatible avec les droits SQL
actuels. Ne pas lancer `supabase-privacy-rollback-access.sql` sans accord explicite.
Avant une future migration, proteger aussi les vraies donnees et objets Storage.

## 9. Validations et limites de recette

Derniere release applicative du 27/10/2026 :

- Build Webpack et TypeScript reussis en copie isolee ; build Hostinger termine.
- 19 groupes de tests HTTP passes sur fixtures : droits, fichiers, exports,
  consentements, nettoyage, MFA, verrouillage cron et garde-fous du test SMTP.
- 13 groupes SQL passes avec PostgreSQL/PGlite : migrations, RLS, retraits,
  consentements, conservation, concurrence de suppression et files de nettoyage.
- Helper SMTP teste avec transport simule : succes, refus, erreur Auth, erreurs
  masquees et fermeture du transport. Aucun mail envoye par ces tests locaux.
- Navigateur : politique, profil Creator, consentement Business, droits
  Founder/Operations et controle SMTP. Pas de cle API dans les bundles navigateur.
- Production : `/privacy`, protections HTTP, refus des lectures publiques directes
  et lecture privee du serveur controles. Un seul test SMTP reel accepte.

**Ne pas masquer les limites :** le parcours Creator complet avec upload n'a pas
ete recette de bout en bout dans le navigateur de test apres confidentialite.
L'extension Chrome n'autorisait pas les fichiers locaux. Upload et soumission
ont ete testes par API locale. Une tentative de formulaire synthetique en
production a ete bloquee par la revue automatique ; ne pas la declarer executee
ni contourner ce refus. Une recette supervisee reste a faire.

Cette tache documentaire ne relance pas de build. Elle verifie Git, les sauvegardes,
les empreintes des fichiers et la coherence des documents, sans changer l'application.

## 10. Problemes ouverts et prochaines etapes

| Priorite | Sujet | Suite apres accord, pas pendant cette reprise |
| --- | --- | --- |
| P0 | Pas de sauvegarde Supabase incluse / Storage independant non verifie | Choisir backup DB + objets, protection des exports et test de restauration hors production |
| P1 | Disponibilite Supabase Free | Une pause a deja cause des echecs de soumission ; fermer le navigateur n'en est pas la cause. Le fondateur a reporte la decision d'abonnement. Ni souscription ni migration sans accord |
| P1 | Reception du test email | Demander confirmation au fondateur, y compris dossier spam ; pas de renvoi automatique |
| P1 | Rappels/retention non actives | Apres reception validee, sauvegardes et accord : secret prive, apercu sans ecriture, revision des destinataires/effets, planification et surveillance. L'activation peut contacter les anciens profils et supprimer les profils eligibles |
| P1 | MFA | Activation par chaque titulaire et verification ; ne pas afficher un secret TOTP pour le fondateur |
| P2 | Recette Creator et mobile complete | Photo presente, insights/rate card absents, contact decoche, consentements requis coches, puis confirmation WhatsApp ; donnees explicitement autorisees |
| P2 | Comptes Sales | Verifier Auth, email confirme, profil actif et role pour Amanda, Imene, Ilona et Alicia ; examiner l'erreur reelle en cas d'incident |
| P2 | Retraits WhatsApp | Proceder humainement aux retraits externes et confirmer les taches |
| P2 | Guide Hostinger historique | `HOSTINGER_DEPLOYMENT.md` reste obsolete, non modifie hors des trois fichiers demandes. README et present document font reference |
| P2 | Sauvegarde hors du poste | Copier archives et documents sur un support independant choisi, sans secret ni deploiement implicite |

Sans nouvelle demande, ne rien activer. Le prochain chat doit verifier les changements
intervenus depuis cette date avant de reprendre un chantier.

## 11. Sources historiques

Briefs externes au depot, non garantis dans un nouveau clone. Repertoires connus :
`C:/Users/omidg/OneDrive/Documents/N5CLUB` et `C:/Users/omidg/Downloads`.
Les quatre PDF ci-dessous existent a ces emplacements lors de cette verification.

- `N5_CLUB_Developer_UX_Brief_FINAL_v6.pdf` : questionnaire et admin.
- `N5_CLUB_Remaining_Changes_FINAL_v2.pdf` : finitions mobile et parcours.
- `N5_CLUB_Sales_Panel_Developer_Brief_UPDATED.pdf` : CRM commercial.
- `n5club-developer-privacy-spec.pdf` : consentements, securite et conservation.
- Texte officiel Privacy fourni dans le chat, conserve exactement dans
  `app/privacy/policy-content.ts` : ne pas en inventer une autre version.

Une ancienne reponse "tout est fait" ne prouve pas la conformite de toutes les
lignes d'un PDF. Pour un nouvel audit, relire le brief, comparer code et SQL,
puis distinguer fonctionnalites, configuration non active et tests manquants.

## 12. Rituel de nouvelle conversation

1. Lire `AGENTS.md`, `README.md`, ce document, puis les modules concernes.
2. Verifier dossier, `git status`, `git log`, ecart local/distant et archives.
3. Resumer au fondateur l'etat pertinent et les incertitudes sans lui demander
   de reexpliquer les decisions deja consignees.
4. Diagnostiquer les vrais messages d'erreur sans ouvrir les droits de donnees
   par facilite ni recreer arbitrairement des comptes.
5. Respecter le nouveau perimetre autorise ; actualiser l'etat, les tests,
   le commit et la publication reelle apres chaque intervention.
