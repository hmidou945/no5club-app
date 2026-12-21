# N5 CLUB · Connexion des comptes Meta

## Poste fondateur

Le ZIP N5-CLUB-Creator-Pairing-Mac.zip contient la mise à jour Sales et le complément Creator. Quitter Claude Desktop, extraire le ZIP puis ouvrir Connect N5 Creators.command. Le programme conserve la clé Sales. Envoyer en privé à Omid uniquement N5-Creator-Pairing.json. Il contient deux empreintes et ne permet pas de se connecter. Garder connection.env sur le Mac. La clé est liée à cette installation par son fichier privé. Elle ne bénéficie pas d'un verrouillage matériel.

Vérifier la référence d'installation et l'identité de l'expéditeur avant rattachement dans Supabase. Si une clé est déjà liée, arrêter et vérifier. Ne jamais exécuter de SQL reçu d'un tiers. Les rôles Sales et Member doivent rester founder_admin. Ne pas modifier les rôles pour obtenir l'accès.

## Hostinger · n5club.ae

Dans les variables de l'application Node, conserver toutes les entrées existantes. Pour la partie Creator, définir CLAUDE_CREATOR_SEARCH_ENABLED=true, CLAUDE_CREATOR_WORKFLOW_ENABLED=true et NEXT_PUBLIC_CREATOR_APPROVALS=true. La dernière valeur est lue à la compilation. Après déploiement, ouvrir Admin puis Creator connections and WhatsApp approvals puis Check configuration. Les indicateurs contrôlent la présence des réglages. La validité des jetons nécessite une recette séparée.

## WhatsApp Business

Conserver le numéro dans l'application. Vérifier l'éligibilité au parcours Coexistence avant toute inscription ou migration. Ne pas supprimer le compte, désinstaller l'application ni transférer l'historique. Si un prestataire est requis, vérifier son coût et la compatibilité avec l'API Cloud directe avant accord. L'intégration utilise graph.facebook.com et les identifiants Meta. Un jeton propriétaire d'un prestataire peut exiger une adaptation.

Dans WhatsApp Manager, faire valider les cinq textes en anglais et leurs exemples. La langue choisie doit correspondre à WHATSAPP_LANGUAGE, par exemple en_US pour English (US). Les messages sont des modèles texte avec variables numérotées dans le corps. Comparer les textes acceptés avec l'aperçu du site avant toute autorisation. Toute modification du texte chez Meta doit être répercutée dans app/lib/creator-templates.ts. Les rappels sont préparés sur demande. Aucun envoi planifié.

Configurer côté serveur META_GRAPH_VERSION (version Graph disponible dans l'application, avec le v initial), WHATSAPP_PHONE_ID (Phone Number ID), WHATSAPP_TOKEN (accès d'envoi whatsapp_business_messaging), WHATSAPP_LANGUAGE, META_APP_SECRET (application WhatsApp), WHATSAPP_VERIFY_TOKEN (valeur aléatoire privée identique des deux côtés). Ne transmettre aucun secret en messagerie. Maintenir N5_WHATSAPP_ENABLED=false. Dans Meta, callback https://n5club.ae/api/whatsapp-events, champ messages, application abonnée au compte WhatsApp Business. Vérifier la notification puis tester uniquement avec un numéro interne autorisé, après validation séparée et consentement. Les réponses citées sont rapprochées par identifiant de message.

## Instagram

Dans Meta for Developers, choisir Instagram API avec Instagram Login et ajouter le compte professionnel @n.5club. Autoriser instagram_business_basic, instagram_business_manage_insights et instagram_business_manage_messages. Ne pas demander la publication de contenu. Configurer INSTAGRAM_USER_ID et INSTAGRAM_TOKEN sur Hostinger ainsi que META_GRAPH_VERSION. Garder N5_INSTAGRAM_ENABLED=false tant que l'accès aux messages n'a pas été approuvé. Suivre la date d'expiration du jeton chez Meta.

Après autorisation, vérifier les statistiques des 30 derniers jours puis les messages entrants. Le connecteur ne répond pas sur Instagram. La lecture couvre 20 conversations récentes et 10 messages par conversation. Les motifs de coordonnées courants sont masqués, sans garantie sur les informations personnelles écrites en texte libre. Les meilleurs contenus sont calculés parmi les 50 médias récents. Les médias sans statistiques disponibles sont comptés séparément.
