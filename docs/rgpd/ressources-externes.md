# Ressources externes et auto-hébergement

## Ressources locales ajoutées dans ce sprint

| Ressource | Version | Licence et preuve | Emplacement |
|---|---|---|---|
| Leaflet | 1.9.4 | BSD 2-Clause ; `assets/vendor/leaflet/LICENSE` | `assets/vendor/leaflet/` |
| Cormorant Garamond | fichiers Google Fonts v21 | SIL Open Font License 1.1 ; licence dans `assets/fonts/` | `assets/fonts/` |
| DM Sans | fichiers Google Fonts v17 | SIL Open Font License 1.1 ; licence dans `assets/fonts/` | `assets/fonts/` |

Sources de récupération :

- Leaflet : `https://unpkg.com/leaflet@1.9.4/dist/` et licence `https://unpkg.com/leaflet@1.9.4/LICENSE`.
- Polices : feuille Google Fonts et fichiers `fonts.gstatic.com`, licences dans le répertoire Google Fonts `ofl/cormorantgaramond` et `ofl/dmsans`.

Les pages `carte.html` et `carte-client.html` chargent désormais Leaflet depuis `/assets/vendor/leaflet/`. Les feuilles `css/style.css` et `css/industrial-editorial.css`, ainsi que `profil.html`, utilisent `/assets/fonts/fonts.css`. Les images Leaflet nécessaires au CSS sont incluses.

## Maintenance

- Conserver les fichiers de licence avec les ressources.
- Lors d’une mise à jour, vérifier la version, les images associées et les licences avant de remplacer les fichiers.
- Ne pas réintroduire de CDN sans analyser les requêtes et traitements associés.

## Points encore à documenter

Stripe reste chargé depuis `https://js.stripe.com/v3/` pour les parcours de paiement. Ce chargement ne doit pas être déclaré automatiquement comme un cookie ou comme un traceur sans analyse. Les appels aux API Agent BTP, Laz, Auth0/Keycloak et fournisseurs IA doivent également être cartographiés dans la notice et les contrats.

[À CONFIRMER : liste exhaustive des requêtes tierces, données transmises, finalités et garanties de transfert.]
