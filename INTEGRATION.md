# BâtiSwift Pro — intégration et préparation du lancement

## Responsabilités et contrats

| Projet | Responsabilité | Communication |
|---|---|---|
| BâtiSwift | Site et interface artisan; conversations, tâches et espaces de travail Pro | Appels authentifiés `Authorization: Bearer` vers Agent BTP, notamment `/api/pro/v1/*` et les routes métier `/api/ai/*` |
| Agent BTP | API métier, marketplace existant, droits des cinq modules, persistance Pro et télémétrie IA | Les droits Pro et les droits individuels sont vérifiés côté serveur; chaque fournisseur IA est derrière l’adaptateur de `ai_services.py` |
| BâtiSwift Admin | Pilotage interne et consommation mesurée, séparé de la base marketplace | Connecteur en lecture seule vers `/api/admin/ai/usage`, authentifié par `X-Admin-Secret` |

L'interface Pro ne remplace pas le marketplace. Les résultats d'opportunités gardent les coordonnées masquées; l'achat reste dans le parcours marketplace existant. L'agent ne peut pas acheter un lead, payer, envoyer une relance ni écrire dans un système externe. Le mode assisté peut proposer davantage d'étapes, mais chaque opération métier exige une action explicite et les compétences restent soumises à leurs abonnements historiques.

## Points d'entrée de déploiement

- BâtiSwift est publié comme site statique depuis le dépôt `BatiSwift`; son manifeste Render ne démarre aucun serveur Python et ne reçoit aucun secret backend.
- `BatiSwift/app.py` reste un stub de développement avec des réponses d'authentification simulées; il n'est pas exécuté en production.
- Le serveur Agent BTP de référence est `agent:app` dans le dépôt `agent-btp`; son manifeste `render.yaml` déclare le service API et ses variables backend.
- Les URL par défaut des clients web pointent vers `https://agent-btp.onrender.com`.
- Le BFF Admin est déployé indépendamment depuis `BatiAdmin/bff` et conserve sa propre base PostgreSQL.

## Configuration et décisions commerciales

1. Configurer des domaines HTTPS réels pour `FRONTEND_URL`, les origines CORS et les domaines Admin/WebAuthn; les valeurs locales ou `localhost` ne sont pas valides pour Admin en production.
2. Générer des secrets différents pour `SECRET_KEY`, `JWT_SECRET` et `ADMIN_SECRET`. Renseigner la même valeur aléatoire d'au moins 32 caractères dans Agent BTP `ADMIN_SECRET` et Admin `AGENT_BTP_API_KEY`. Ne jamais copier les secrets dans Git ou les journaux.
3. Renseigner PostgreSQL persistant sur Agent BTP et Admin. Les deux projets conservent leurs bases et leurs responsabilités distinctes.
4. Les variables Stripe historiques doivent rester liées à l'offre historique. `STRIPE_PRICE_BATISWIFT_PRO` doit rester vide tant que le tarif et les droits Pro ne sont pas explicitement approuvés. Le code maintient alors la souscription Pro fermée. Ne pas activer `LEAD_PAYMENTS_ENABLED` sans décision commerciale et validation du parcours Stripe en environnement de test.
5. Les clés IA, SMS et e-mail sont facultatives au démarrage technique, mais toute capacité qui les utilise reste indisponible sans configuration. Les coûts IA inconnus restent affichés comme indisponibles, jamais estimés.

## Sauvegarde, migration et retour arrière

Avant toute mise à jour de schéma :

1. Faire un snapshot PostgreSQL du fournisseur et un `pg_dump` horodaté; conserver le dump hors du dépôt et contrôler qu'il est lisible.
2. Restaurer le dump sur un environnement non-production et vérifier les comptes, abonnements, conversations et données marketplace.
3. Agent BTP initialise ses tables et applique une synchronisation additive au démarrage; il n'a pas encore de chaîne de migrations versionnées équivalente à Alembic. Examiner ses journaux de démarrage et comparer le schéma avant toute mise à jour de production.
4. Admin utilise les migrations Alembic de `BatiAdmin/bff/migrations`; exécuter et vérifier les migrations manuellement après sauvegarde. Aucun déploiement de cette mission ne doit lancer une migration distante.
5. Pour revenir en arrière, redéployer le précédent artefact applicatif uniquement si son code reste compatible avec le schéma actuel. Restaurer une base à partir du snapshot est une opération distincte, coordonnée et destructive : elle nécessite une autorisation explicite.

## Vérifications pré-lancement

- En local : Agent BTP `python -m unittest discover -s tests -v`; Admin BFF `python -m pytest -q`; compléter par un parcours navigateur authentifié sur les domaines de recette.
- Parcours transversal attendu : BâtiSwift → JWT Agent BTP → accès Pro et droits de compétences → tâche et résultat persistés → télémétrie mesurée Agent BTP → Admin avec le secret partagé; vérifier aussi le rejet des identifiants erronés et l'isolation entre artisans.
- `/api/health` (Agent BTP) et `/healthz` (Admin) sont des sondes de vie, pas des preuves que PostgreSQL, OIDC, IA ou le connecteur sont disponibles. Consulter séparément les diagnostics de connecteurs et les erreurs métier.
- Après déploiement autorisé : contrôler la révision, les logs de migration/démarrage, la santé HTTP, le parcours de connexion, les droits historiques et le connecteur Admin. Aucun achat ou paiement réel ne fait partie de la recette.

**État :** les trois points d'entrée sont distincts et cohérents dans les manifestes locaux. Le lancement réel exige encore les domaines HTTPS, les secrets de production, les sauvegardes/restaurations PostgreSQL et la configuration OIDC/WebAuthn; aucun service distant n'est modifié par ce runbook.
