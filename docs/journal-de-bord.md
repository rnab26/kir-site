# Journal de bord — kir-site (Hipui Israel)

Journal partagé entre Raphaël, Claude (PC) et Instinct : on lit ce fichier avant de toucher au dépôt, et on y
ajoute une entrée après chaque changement, pour ne pas casser le travail de l'autre.

Créé par Instinct le 30/12/2026 : le dépôt n'en avait pas encore (aucun journal ni fichier de règles partagées
dans l'arbre du dépôt ni dans Drive à cette date).

## Comment le site se construit (constaté dans le dépôt, 30/12/2026)

- `build.ps1` (PowerShell 7) génère `_site` : ~550 pages, un dossier par langue (`/`, `/en/`, `/fr/`).
  GitHub Actions le lance à chaque push sur `main` (`.github/workflows/deploy.yml`), puis publie sur Pages.
- `.github/workflows/sync.yml` relance `scripts/sync-sheet.ps1` **toutes les 10 minutes** : la feuille Google
  (onglet publié `לאתר`, qui est entièrement en formules `FILTER` au-dessus de l'onglet `קטלוג`) devient
  `data/products.json`, puis commit + déploiement si quelque chose a changé.
- L'onglet `לאתר` ne doit pas être rempli à la main : ce sont des formules. On ajoute une colonne en écrivant
  l'en-tête et la formule (voir la limite de 13 colonnes plus bas).
- Les photos produits sont téléchargées par le sync depuis Drive (`lh3.googleusercontent.com/d/<id>=w1200`)
  vers `src/assets/img/products/<id>.jpg` ; les vignettes `thumb/` et les rendus `pack/` sont faits sur le PC
  (`scripts/process-images.ps1`).

## Entrées

### 2026-12-30 (suite) — pourcentage de remise sur les lignes de devis — Instinct

Raphaël veut voir la remise en clair sur chaque ligne réduite. `quote.js` calcule `pct` quand `p < p0` et l'écrit
après le prix barré, dans le HTML (`<em class="qd-off">-10%</em>`, style dans `style.css`) et dans l'image canvas
(`... -10%`). Aucun impact sur les totaux.

### 2026-12-30 — Prix barré (prix de liste) sur le site et sur les devis — Instinct

Demande de Raphaël (note vocale du 30/12/2026, 12:17) : pouvoir afficher un prix barré sur les devis et le même
look promo sur le site public, pour vendre le White Stone Panel « 950 ₪ barré → 700 ₪ » et « 950 barré → 679 ₪ »
sur le devis d'un client.

Ce qui change :

- `data/products.json` : nouveau champ optionnel `lp` = prix de liste, **TVA comprise** (comme `p`). Quand
  `lp > p`, le site affiche `lp` barré puis `p`. Absent = aucun prix barré.
- `build.ps1` : `$Items` porte `lp`, nouvelle fonction `OldPriceHtml` utilisée par `PriceHtml` (fiche produit,
  variantes, cartes à une seule déclinaison) ; `lp` est publié dans `assets/data/products.json`.
- `src/assets/js/app.js` : `priceHtml(p, lp)`, `lpOf(id)`, lecture de la colonne `lp` du CSV live si elle existe,
  et le devis client (`/order/`) enregistre `p0` pour garder le prix barré.
- `src/assets/js/pro.js` : le devis /pro/ prend `p0 = lp` (prix de liste) au lieu du prix catalogue, donc une
  ligne à 679 ₪ affiche 950 ₪ barré. Le prix de vente par défaut reste `p`.
- `src/assets/css/style.css` : `.price-old` (barré, gris, plus petit).
- `scripts/sync-sheet.ps1` : lit une colonne `lp` si elle existe dans l'onglet publié, et **conserve** le `lp`
  déjà présent dans `products.json` quand elle n'existe pas (sinon le sync toutes les 10 minutes l'effacerait).
- `README.md` : section « Prix barré (promo) ».

Données touchées (feuille catalogue, onglet `קטלוג`) :

- ligne 294 : White Stone Panel (IMG_7625, Drive `1JATSfKUt96XPPS-Snx6gALCEIscjilv2`), vente 700 HT / 826 TTC,
  fournisseur S1 ;
- nouvelle colonne `U` « מחיר מחירון כולל מע״מ (₪) » = prix de liste, 1121 pour cette ligne (950 ₪ HT).

Limite connue : l'onglet `לאתר` est bloqué à 13 colonnes (A–M) par la grille de la feuille, donc la colonne `lp`
n'a pas pu y être ajoutée. Le prix de liste vit dans `data/products.json` (conservé par le sync) ; si la colonne
est ajoutée un jour à la feuille, le sync la reprendra tout seul.

Base de calcul : `lp` est stocké **TVA comprise**, comme `p`. Le site le convertit avec `Shown()` (donc 1121 → 950
en HT, la base d'affichage du site) et les devis avec `catP()` (1121 → 950 en HT). Aucun mélange HT/TTC.

État : branche `promo-prix-barre` construite et vérifiée en local (`build.ps1`, 281 produits), **pas poussée** :
Raphaël veut voir les aperçus avant tout déploiement.

**Pause du 30/12/2026 (revue légale)** : 950 n'a jamais été un prix pratiqué pour ce produit, donc un 950 barré
public pourrait être une réduction fictive (règles israéliennes sur la protection du consommateur). En attente de
son choix. En attendant, `lp` est **retiré** de la ligne White Stone Panel dans `data/products.json` : le sync ne
peut donc publier aucun prix de comparaison. La colonne `U` de la feuille garde 1121 comme note interne (elle
n'est pas publiée : l'onglet `לאתר` n'a pas de colonne `lp`).

Vérifié après reconstruction : la fiche du produit affiche « 700 ₪ HT » sans barré, et
`assets/data/products.json` ne contient aucun `lp`. Sur le devis du client, la plaque reste une ligne libre :
elle affiche 679 ₪ sans barré. Si elle est reprise un jour du catalogue (prix 700 ₪), l'app affichera
« 700 ₪ barré → 679 ₪ », un vrai prix de vente, pas le 950.

### 2026-12-30 — mise en ligne — Claude (PC)

Patch appliqué sur `main` par PR : sans nom de fournisseur, prix d'achat ni nom de client (dépôt public).
