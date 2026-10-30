# N5 CLUB — connexion Claude Desktop (Windows et macOS)

Version preparee : 29 octobre 2026. Connecteur local MCP, API HTTPS limitee du
site, base CRM existante. Ce paquet ne connecte pas Claude a PostgreSQL et ne lui
donne ni mot de passe Sales, ni cle Supabase. Aucun abonnement supplementaire de
base n'est necessaire pour ce connecteur ; les conditions du compte Claude
restent celles de son fournisseur.

Etat verifie le 30 octobre : route deployee mais desactivee, migration privee
installee, aucune connexion creee. Le compte choisi par le fondateur est
admin@n5club.ae (founder_admin) : ce compte voit tous les prospects commerciaux.
Le paquet Windows personnalise est remis separement, sans secret. L'installation
sur le PC de l'associee et l'activation reelle restent a faire.

## Ce qui fonctionne dans le code

Huit outils : recherche de prospects, fiche et historique, modification des
statuts/priorites/prochain suivi, ajout de prospect, ajout de note, creation et
consultation de brouillons, synthese du pipeline. Limite : 100 resultats par
appel ; pas d'export global automatique.

Les commerciaux et managers ne voient que leurs prospects attribues. Seul le
fondateur voit l'ensemble. Chaque appel est journalise avec le compte humain et
l'identifiant de connexion Claude. L'acces expire apres 30 jours par defaut,
et la desactivation du compte Sales le bloque immediatement.

Aucun outil Creator, suppression, envoi, approbation, changement de proprietaire,
changement de coordonnees existantes, prix, contrat ou gestion de comptes.
Le brouillon est a relire et copier manuellement par l'humain pour l'envoyer.
La fonction d'envoi et les boutons Approve & send du brief complet ne font pas
partie de cette premiere connexion.

Compatibilite CRM : un nouveau prospect est `New` (a verifier par un humain), car
le CRM existant n'a pas de statut `To check`. Les notes vont dans l'historique
Sales `Other`, le suivi date va dans `next_follow_up_at`. `next_step` et
`lost_reason` sont conserves dans `claude_private.lead_notes`. Les brouillons
restent dans `claude_private.drafts` et sont consultables par `list_drafts`, sans
nouvel ecran Sales pour cette version.

## Avant l'activation (administrateur)

Le code ne suffit pas a ouvrir les donnees. L'API refuse les appels tant que
`CLAUDE_SALES_ENABLED` n'est pas explicitement `true`. Aucune connexion active
n'est creee par la migration.

1. Valider le perimetre transmis a Anthropic, les conditions du compte Claude et
   le texte d'information correspondant avant d'utiliser des donnees reelles.
   La politique officielle n'a pas ete modifiee par cette intervention.
2. Choisir un compte Sales humain actif et deja lie a son compte Auth. Utiliser
   un profil commercial, sauf besoin explicite du fondateur. Ne jamais creer
   un faux utilisateur admin autonome pour contourner cette attribution.
3. Appliquer `supabase-claude-sales-setup.sql` dans le projet Supabase du site,
   apres validation du changement de droits. Le script cree un schema prive et
   une fonction executable uniquement par le serveur (`service_role`). Il ne
   change pas les politiques des tables Sales existantes.
4. Publier le code du site, puis conserver `CLAUDE_SALES_ENABLED=false` jusqu'a
   la validation du compte et de l'information aux personnes.
5. Faire generer le secret sur le PC de l'associee (ci-dessous). Recevoir
   uniquement `activation.sql`, qui contient une empreinte et aucun secret.
6. Verifier l'identifiant Sales du fichier, puis executer son INSERT et verifier
   qu'exactement une connexion a ete creee. Activer la variable serveur ensuite.
7. Verifier depuis son Claude l'identite, un prospect autorise et le refus d'un
   prospect tiers, sans creer de faux membre en production ni envoyer de message.

## Sur le PC de l'associee

Correction du fondateur le 30 octobre : son associee utilise un Mac (macOS),
pas Windows ni iOS. Paquet personnalise : outputs/N5-CLAUDE-INSTALL-MAC.zip.
Lancer INSTALL-N5-CLAUDE.command avec /bin/bash dans Terminal. Le lanceur
prepare-macos.command verifie Node/npm et protege les fichiers generes par umask
077. Le generateur et le serveur Node sont communs aux deux plateformes.
Configuration Mac : ~/Library/Application Support/Claude/claude_desktop_config.json.
Le lanceur n'a pas encore ete execute sur son Mac ; aucune activation deduite.

Instructions Windows conservees pour les autres postes :

Installer Node.js 22.13 ou plus recent et utiliser Claude Desktop avec les
serveurs MCP locaux autorises. Extraire ce dossier dans un emplacement prive
stable, par exemple `C:\N5ClubClaude`. Dans ce dossier :

```powershell
npm install --ignore-scripts
node prepare-access.mjs IDENTIFIANT_UUID_DU_COMPTE_SALES_HUMAIN
```

L'administrateur fournit l'UUID du profil Sales, qui n'est pas un mot de passe.
Le script cree `private-access/connection.env` (secret),
`private-access/claude-config.json` (chemin local vers ce secret) et
`private-access/activation.sql` (empreinte partageable avec l'administrateur).
Il refuse d'ecraser un secret existant. Le dossier doit rester prive sur Windows,
hors partage cloud ; ne jamais envoyer `connection.env` dans un chat ou email.

Apres activation, fusionner l'entree `n5club-sales` du fichier `claude-config.json`
dans la section `mcpServers` de `%APPDATA%\Claude\claude_desktop_config.json`.
Conserver les autres connecteurs deja presents. Fermer completement Claude
Desktop puis le rouvrir. Les chemins generes sont propres a son PC.

Essai : « Liste mes prospects a relancer et prepare un brouillon pour celui que
je choisis. Demande-moi avant toute modification. N'envoie aucun message. »

## Revocation et contact interdit

Desactiver une connexion precise (l'ID se consulte dans le schema prive) :

```sql
update claude_private.connections set enabled=false where id='UUID_CONNEXION';
```

La cle est alors inutilisable au prochain appel. Ne pas la reutiliser : generer
une nouvelle cle et revoquer l'ancienne pour une rotation. Un changement de
mot de passe Sales ne revoque pas cette cle technique ; utiliser cette commande
ou desactiver le compte Sales.

Pour un prospect a ne pas contacter, un administrateur peut utiliser :

```sql
insert into claude_private.lead_notes(lead_id,do_not_contact)
values('UUID_PROSPECT',true)
on conflict(lead_id) do update set do_not_contact=true;
```

Claude ne peut pas modifier ce drapeau. Les statuts `Lost` et `Not Interested`
refusent aussi la creation de brouillons. Cette version n'ajoute pas de bouton
dans le CRM pour le drapeau : les demandes d'opposition doivent etre traitees
par un administrateur et cette restriction ne remplace pas cette procedure.

## Validation locale

Depuis la racine du depot : `node tests/claude-sales/sql.test.mjs`.
Puis `node tests/claude-sales/api.test.mjs` (API avec transports simules).
Depuis ce dossier, apres installation : `node test.mjs`.
Fixtures synthetiques uniquement ; aucun appel a la production dans ces tests.
La validation sur le PC de l'associee reste a faire.

Protocole : https://ts.sdk.modelcontextprotocol.io/server
