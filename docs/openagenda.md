# Source OpenAgenda — vérification du 16/12/2026

**Verdict : la source tient la route, on continue.** 737 événements à venir,
99,7 % avec image, données sous Licence Ouverte 2.0.

## Agenda

- Slug `rouen-normandie-metropole`, **UID `11362982`** (« Métropole Rouen
  Normandie », agenda officiel). À mettre dans `OPENAGENDA_AGENDA_UID`.
- C'est un agenda agrégateur : chaque événement vient d'un agenda d'origine
  (`originAgenda`, par ex. « Rouen Bibliothèques »).

## API

- Base : `https://api.openagenda.com/v2`. Clé passée dans l'en-tête `key`
  (évite de la mettre dans l'URL et donc dans les journaux).
- Recherche de l'agenda : `GET /agendas?slug=rouen-normandie-metropole`.
- Événements : `GET /agendas/{uid}/events?detailed=1&size=100&relative[]=current&relative[]=upcoming`.
  `size` max 100.
- **Pagination** : la réponse contient `after` (tableau de chaînes). On le
  renvoie tel quel en `after[]=…&after[]=…` pour la page suivante. Fin quand
  `after` vaut `null` ou que `events` est vide (8 pages de 100 le 16/12/2026).
- Libellés des catégories : `GET /agendas/{uid}?detailed=1` →
  `schema.fields[field = "categorie-devenement"].options`.
- Limites : clé gratuite, pas de quota rencontré pour ~10 requêtes. Une
  récupération toutes les 6 h fait ~9 requêtes : largement raisonnable.

## Chiffres (16/12/2026)

| | |
|---|---|
| Événements à venir (`current` + `upcoming`) | 737 |
| Avec image | 735 |
| Avec crédit image (`imageCredits`) | 86 |
| À plusieurs dates | 146 (jusqu'à 478 créneaux pour un seul événement) |
| Sans date | 0 |
| Annulés (`status = 6`) | 2 |

Communes : Rouen 478, Le Grand-Quevilly 99, Darnétal 38, Mont-Saint-Aignan 32,
Elbeuf 31, Le Petit-Quevilly 19, Saint-Étienne-du-Rouvray 18, puis une
dizaine d'autres communes de la Métropole.

## Champs utiles (avec `detailed=1`)

| Champ | Forme | Usage |
|---|---|---|
| `uid` | nombre | `sourceId` |
| `title`, `description`, `longDescription` | `{ fr: "…" }` (multilingue, rarement d'autres langues) | titre, description (`longDescription` en priorité, HTML/entités) |
| `image` | `{ base, filename, variants[{ type: "full"\|"thumbnail", filename }] }` | URL = `base + filename` (variante `full`) |
| `imageCredits` | chaîne ou `null` | crédit image |
| `location` | `{ name, address, city, postalCode, latitude, longitude, … }` | lieu, adresse, commune |
| `timings` | `[{ begin, end }]` ISO avec décalage (`+01:00`) | dates (converties en UTC) |
| `categorie-devenement` | id numérique (1 à 11) | catégorie (libellés ci-dessous) |
| `conditions` | `{ fr: "Entrée libre" }` ou `{}` | `priceText` |
| `registration` | `[{ type: "link"\|"phone"\|"email", value }]` | lien de billetterie / inscription |
| `canonicalUrl` | URL openagenda.com | lien source par défaut |
| `status` | 1 = programmé, 6 = annulé (autres valeurs possibles : reporté, complet…) | |
| `rights.license` | `etalab-2.0` pour 737/737 | licence |
| `rights.licensor` | `{ name, url }` | attribution |

**Lien de l'événement** : premier `registration` de type `link` s'il existe
(billetterie / inscription), sinon `canonicalUrl`.

### Catégories

1 Balades - Découverte - Visite · 2 Conférence - Rencontre - Débat ·
3 Exposition · 4 Fête - Salon - Marché · 5 Musique · 6 Projection - Cinéma ·
7 Spectacle · 8 Sport · 9 Stage - Atelier - Jeu · 10 Jeune public ·
11 Concertation publique.

Répartition : Spectacle 221, Stage/Atelier/Jeu 208, Musique 106, Sport 62,
Balades 53, Exposition 27, Jeune public 23, Conférence 21, Cinéma 10, Fête 6.

## Licence

- Tous les événements sont sous **Licence Ouverte / Etalab 2.0** : réutilisation
  libre, y compris commerciale, à condition de **mentionner la source**
  (`rights.licensor.name`) et la date de mise à jour.
- Les visuels sont fournis par les organisateurs via l'agenda. On affiche le
  **crédit image** quand il existe et l'attribution « Source : OpenAgenda /
  <licensor> » sur la fiche et en pied de page.

## Fixture

`tests/fixtures/openagenda-events.json` : première page brute réelle
(25 événements gardés sur 100, dont 18 à plusieurs dates), réponse complète
(`total`, `after`, `events`).
