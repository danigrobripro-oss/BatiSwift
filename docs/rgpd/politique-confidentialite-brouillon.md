# Brouillon interne — Politique de confidentialité BâtiSwift

> **Document de travail, non publié.** Ce texte est structuré pour faciliter la relecture au regard des articles 13 et 14 du RGPD. Il ne remplace pas la politique publique actuelle tant que les mentions `[À CONFIRMER : ...]` n’ont pas été validées par une personne habilitée.
>
> Aucune durée, identité, adresse, contrat de sous-traitance ou garantie de transfert n’est affirmé sans preuve. Les informations techniques sont à recouper avec le code et les configurations de chaque service avant publication.

## 1. Responsable de traitement

[À CONFIRMER : dénomination exacte de l’entreprise ou de l’entité qui détermine les finalités et les moyens du traitement.]

[À CONFIRMER : forme juridique, adresse postale complète, téléphone et adresse électronique de contact.]

[À CONFIRMER : responsable de la protection des données, s’il en existe un, avec ses coordonnées.]

[À CONFIRMER : périmètre exact des traitements couverts par cette notice — site vitrine, Marketplace, comptes, Pro, Laz et BâtiAdmin.]

## 2. Données personnelles collectées

Les catégories suivantes sont à valider selon les fonctionnalités réellement activées.

| Catégorie | Exemples de données | Origine possible |
|---|---|---|
| Compte et profil professionnel | Nom, prénom, nom d’entreprise, adresse professionnelle, téléphone, e-mail, identifiants de connexion, mot de passe haché | Création de compte, connexion, profil |
| Entreprise et identification professionnelle | SIRET, numéro de TVA, informations d’immatriculation, coordonnées de l’entreprise | Inscription et gestion du profil |
| Demandes et prospects | Nom, téléphone, ville ou géolocalisation, description des travaux, photos, historique et preuves de consentement | Formulaire Marketplace, chat ou canal de demande |
| Utilisation des applications | Conversations, documents, actions préparées, missions, connexions entre applications et données métier autorisées | BâtiSwift Pro et Laz |
| Paiement et abonnement | Identifiants techniques de client, abonnement ou paiement fournis par le prestataire | Stripe et parcours de facturation |
| Sécurité et exploitation | Journaux d’accès, identifiants de session, adresse IP, user agent, événements techniques et traces d’audit | Serveurs et applications |
| Mesure d’audience facultative | Événements de navigation limités, date et catégories du choix de consentement | Navigateur, après consentement |

[À CONFIRMER : catégories supplémentaires, données sensibles éventuelles et finalités de chaque table ou service.]

## 3. Finalités et bases juridiques

| Finalité | Base juridique probable à valider | Informations à préciser |
|---|---|---|
| Créer et gérer un compte, fournir les services demandés | Exécution du contrat ou mesures précontractuelles, art. 6.1.b | [À CONFIRMER : services et parcours concernés] |
| Qualifier une demande et transmettre ses coordonnées à un artisan | Consentement, art. 6.1.a, pour la transmission ; autre base à examiner pour la demande elle-même | [À CONFIRMER : texte, version, preuve et retrait du consentement] |
| Mesure d’audience facultative | Consentement, art. 6.1.a | [À CONFIRMER : événements, durées et retrait] |
| Facturation et obligations comptables | Obligation légale, art. 6.1.c | [À CONFIRMER : durées et documents concernés] |
| Sécurité, prévention des fraudes et traçabilité | Intérêt légitime, art. 6.1.f, sous réserve d’une analyse | [À CONFIRMER : intérêts, analyse d’équilibre et durées] |
| Analyse ou exécution assistée par IA | [À CONFIRMER : base juridique et finalité exacte] | [À CONFIRMER : données transmises, fournisseur et conservation chez celui-ci] |

Le consentement à transmettre des coordonnées ne doit pas être présenté comme un consentement général à la prospection ou à tous les traitements.

## 4. Destinataires des données

- Les artisans ou entreprises autorisés, notamment pour l’accès aux coordonnées d’un prospect lorsque cette transmission a été autorisée.
- Les administrateurs habilités, dans la limite de leurs rôles et des finalités de support, de sécurité ou de gouvernance.
- Les prestataires techniques et fournisseurs listés ci-dessous, pour les traitements strictement nécessaires aux services fournis.
- Toute autorité ou tout destinataire imposé par la loi, dans les cas prévus par le RGPD.

[À CONFIRMER : liste nominative des destinataires, habilitations et transferts entre les applications.]

## 5. Fournisseurs, sous-traitants et transferts hors EEE

| Fournisseur ou service | Usage observé ou à vérifier | Localisation et garanties à confirmer |
|---|---|---|
| Render | Hébergement possible des applications | [À CONFIRMER : région, contrat art. 28 et transferts] |
| Hébergeur PostgreSQL | Stockage des bases de données | [À CONFIRMER : fournisseur, région, sauvegardes et contrat] |
| Auth0 ou Keycloak | Authentification et identité | [À CONFIRMER : service réellement utilisé et localisation] |
| Stripe | Paiements et identifiants de transaction | [À CONFIRMER : entité contractuelle, région et garanties] |
| Fournisseurs IA — Gemini, OpenAI-compatible, Mistral, Cloudflare selon configuration | Transmission de textes, images ou documents pour les fonctionnalités IA | [À CONFIRMER : fournisseur actif, données, région, contrat et transfert] |
| Brevo, Infobip ou Telegram selon les canaux activés | E-mails, SMS, WhatsApp ou messages | [À CONFIRMER : canal actif, contenu et localisation] |
| Leaflet et polices Cormorant Garamond / DM Sans | Ressources statiques auto-hébergées dans le dépôt | Licences incluses ; aucun appel à un CDN pour ces fichiers dans les pages modifiées |

[À CONFIRMER : contrat de sous-traitance art. 28 avec chaque prestataire et liste à jour des sous-traitants.]

[À CONFIRMER : pays ou régions de traitement et de stockage. Si un transfert hors EEE est réalisé, identifier les garanties appropriées — décision d’adéquation, clauses contractuelles types ou autres mécanismes du chapitre V — et l’analyse nécessaire.]

## 6. Durées de conservation

Les durées ci-dessous ne sont **pas validées** et ne doivent pas être copiées dans une version publique sans décision.

| Données | Durée à définir et à confirmer |
|---|---|
| Comptes et profils | [À CONFIRMER : durée pendant la relation et après sa fin] |
| Demandes, prospects et coordonnées | [À CONFIRMER : durée de traitement, d’archivage et de preuve] |
| Données métier Laz et documents | [À CONFIRMER : durée selon les obligations et la relation contractuelle] |
| Conversations, missions et actions Pro | [À CONFIRMER] |
| Journaux de sécurité et d’audit | [À CONFIRMER : durée, base et anonymisation] |
| Événements d’audience | [À CONFIRMER : durée et suppression après retrait] |
| Sauvegardes | [À CONFIRMER : durée et effacement après restauration ou expiration] |

[À CONFIRMER : mécanisme de purge ou d’anonymisation, responsable et preuve d’exécution.]

## 7. Droits des personnes

Sous réserve des conditions légales, chaque personne peut demander :

- l’accès à ses données et une copie ;
- la rectification des données inexactes ou incomplètes ;
- l’effacement, la limitation ou l’opposition au traitement ;
- la portabilité des données lorsque l’article 20 s’applique ;
- le retrait de son consentement à tout moment, sans affecter la licéité des traitements antérieurs.

[À CONFIRMER : adresse électronique ou formulaire de contact dédié aux demandes de droits.]

[À CONFIRMER : procédure de vérification d’identité, délai de réponse, exceptions légales et propagation des demandes aux autres applications et fournisseurs.]

Pour introduire une réclamation, la personne peut contacter la CNIL : <https://www.cnil.fr/fr/passer-laction/les-droits-des-personnes-sur-leurs-donnees>.

## 8. Cookies, traceurs et stockage local

- Les traceurs strictement nécessaires au fonctionnement du site ne sont pas bloqués artificiellement.
- La mesure d’audience facultative ne doit être activée qu’après un choix valide. Le choix est enregistré avec ses catégories, sa version et sa date ; il peut être modifié ou retiré via « Gestion des cookies ».
- Le stockage local du navigateur est utilisé pour les préférences de consentement. Il ne doit pas être confondu automatiquement avec un cookie.
- Leaflet et les polices sont désormais servis depuis les ressources locales du site. Une requête réseau vers un serveur tiers ne constitue pas, à elle seule, un cookie ; les traitements de données associés doivent être examinés séparément.
- Stripe et les appels aux API des applications ou fournisseurs restent à documenter selon leur usage.

[À CONFIRMER : liste exhaustive des cookies, traceurs, stockages locaux, durées et finalités.]

## 9. Sécurité et incidents

Les applications comportent des mesures techniques telles que le hachage des mots de passe, la gestion de sessions, le contrôle des permissions et la journalisation. L’algorithme exact et les mesures de chaque service doivent être vérifiés avant de les décrire publiquement.

[À CONFIRMER : mesures de chiffrement, sauvegardes, restauration, contrôle des accès et procédure de gestion des violations de données.]

[À CONFIRMER : procédure interne d’incident, responsable, critères de notification à la CNIL et aux personnes, et délais légaux applicables.]

## 10. Contact et réclamation

[À CONFIRMER : adresse postale et adresse électronique du responsable de traitement.]

[À CONFIRMER : coordonnées du DPO ou du contact RGPD, s’il existe.]

Réclamation possible auprès de la CNIL : <https://www.cnil.fr/fr/passer-laction/les-droits-des-personnes-sur-leurs-donnees>.

## 11. Validation humaine indispensable avant publication

- Identité, coordonnées et rôles de chaque responsable de traitement.
- Bases juridiques et finalités de chaque traitement, notamment IA et prospection.
- Fournisseurs, contrats art. 28, régions et transferts hors EEE.
- Durées de conservation et purge effective.
- Cookies, traceurs et stockages locaux.
- Procédure de droits et procédure d’incident.
