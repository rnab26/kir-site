# חיפוי ישראל · Hipui Israel — site de revêtements muraux

Site statique trilingue (hébreu par défaut, anglais sur `/en/`, français sur `/fr/`) généré à partir du catalogue Google Sheets
« קטלוג פלטות וסרגלים — מחירים ». 231 produits, ~500 pages, aucun serveur ni abonnement : hébergement gratuit sur GitHub Pages.

Showroom : צבי שכטרמן 2, נתניה · WhatsApp / téléphone : 055-294-2609 (`data/site.json`).

## Organisation en univers

Les 14 catégories sont regroupées en 7 univers (`data/taxonomy.json` > `sections`, noms et textes en he/fr/en) :

| Univers | Catégories | Page |
|---|---|---|
| Lames & panneaux à lames | lames, panneaux à lames acoustiques | `/s/wall-slats/` |
| Panneaux muraux | PVC/SPC, panneaux 3D | `/s/wall-panels/` |
| Parement effet pierre | pierre | `/c/stone/` (une seule catégorie : pas de page en double) |
| Extérieur : bardage & terrasse | bardage extérieur, terrasse WPC + pierre flexible (aussi dans Pierre) | `/s/exterior/` |
| Miroirs LED | miroirs | `/c/led-mirrors/` |
| Corniches, plinthes & moulures | corniches, plinthes, moulures, colonnes, bandeaux | `/s/trims/` |
| Colles & pose | colles | `/c/adhesives/` |

Ils apparaissent sur l'accueil (tuiles juste après le haut de page), dans le menu « Catalogue » (déroulant), dans le pied de page,
en filtres du catalogue (`?s=exterior`) et dans le fil d'Ariane (accueil › univers › catégorie › produit).
Une nouvelle catégorie doit être ajoutée à un univers, sinon le build s'arrête avec un message.
Pour montrer aussi une partie d'une catégorie dans un 2e univers : champ `also` de l'univers (catégorie + début du nom hébreu,
ex. `"cat": "stone", "match": "אבן גמיש"`) ; le produit garde son univers principal (fil d'Ariane).

## Ce que contient le site

| Page | Rôle |
|---|---|
| Accueil | Visite au défilement de 4 vraies pièces en travertin (src/assets/img/home/scenes/) : murs nus au départ, les plaques viennent se coller une à une, la caméra suit chaque plaque, lames chêne 035 sur le mur de côté de la salle de bain ; à la fin le nom חיפוי ישראל arrive lettre par lettre depuis le fond de l écran. Réglages : data/experience.json > home ; moteur src/assets/js/home-hero.js |
| Catalogue | Tous les produits regroupés par famille (variantes), filtres type / aspect / couleur, recherche, tri par prix |
| 14 pages catégories / 8 pages « aspects » | Une page = un mot-clé (lames acoustiques, effet bois, marbre, travertin…) |
| Fiches produit | Plaque entière en perspective + loupe, photo réelle, variantes, prix HT live (avant TVA), stock live, quantité, ajout au panier |
| Panier `/cart/` | Quantités, total HT, TVA, total TTC, articles sur commande signalés |
| Demande de devis `/checkout/` | Coordonnées, livraison ou retrait au showroom, envoi de la demande sur WhatsApp (texte + lien vers le devis avec photos) ; aucune réservation, aucun paiement |
| Devis `/order/` + Mes devis `/orders/` | Devis HI-AAMMJJ-XXXX avec photos : image à envoyer sur WhatsApp, impression / PDF, renvoi ; le lien `/order/#q=...` rouvre le devis complet chez vous (historique gardé dans le navigateur du client) |
| Espace boutique `/pro/` (interne, non indexé, sans lien) | Suivi clients : écran « À faire » (devis à envoyer, à relancer, à commander, paiements à recevoir, tâches, photos en lecture), fiches clients (devis, paiements, tâches datées, notes, documents), devis par référence ou lignes libres, envoi WhatsApp, relances, paiements (acompte / solde), un bon de commande par fournisseur sans nos prix ; photo / PDF / capture d'un devis papier lue par Claude sur le PC (client + devis créés, « à vérifier ») |
| Contact | WhatsApp, téléphone, adresse, horaires, Google Maps intégré, boutons Maps / Waze |
| Pages légales | Conditions générales, confidentialité, livraison/retours (loi israélienne 14 jours), déclaration d'accessibilité (IS 5568) |
| Studio mur `/experience/` | Page immersive : le produit choisi posé pièce par pièce sur les murs de vraies photos de pièces (12 pièces, ou la photo du visiteur), avec compteur pièces / m² / prix. Tous les produits qui ont une face à l'échelle (`data/face-dims.json`) sont proposés. Liens « Voir sur le mur » sur les fiches et aperçu avant/après à l'accueil |
| Calculateur, guide | Calcul du nombre de lames (+ ajout direct au panier), contenu SEO |

Studio mur, fichiers : `templates/experience.html` (page), `data/content-exp.json` (textes he/fr/en), `scripts/experience.ps1` (génération),
`src/assets/js/experience.js` (3D + pose sur photo), `src/assets/exp/` (photo, masque des murs, lumière du mur, textures 3D, avant/après).
Les mesures de la photo viennent de `scripts/room-prep.ps1` ; `scripts/RoomShot.cs` refait les images fixes (et servira aux images des Reels).

**Mur par mur** (bouton dans le studio, lien direct `experience/#walls`) : la photo passe en plein écran, chaque mur est touchable,
on en sélectionne un ou plusieurs **sur la photo** (étiquettes ou toucher du mur) et on leur donne un revêtement ; total et message WhatsApp
détaillés par mur. Panneau (14/12/2026) : mur choisi + « Mesures », outils du mur, carte « Revêtement » (modèle posé, **Catalogue**, « Sur
tous les murs », « Mur d'origine »), lumière / avant-après / partage, total. **Catalogue** (fenêtre « Choisir un revêtement », aussi dans le
composeur) : type, puis **toutes les tailles** du type et **toutes les couleurs** (couleur du produit lue sur sa photo, la même que les
filtres de la boutique, `data/colors.json`), chacune avec son nombre, recherche, « Effacer les filtres ». Bouton « Pièces » :
le studio, 12 vraies pièces (`src/assets/exp/rooms/<id>/` : photo, masque des murs R/G/B, lumière, `room.json` avec les 4 coins de chaque
mur ; crédits dans `CREDITS.txt`) et **« Ma photo »** : la photo du visiteur est analysée dans son navigateur par
`src/assets/js/experience-detect.js` (IA de segmentation SegFormer + profondeur Depth Anything via transformers.js, ~30 Mo téléchargés
une seule fois, rien n'est envoyé) : murs, angles, ligne du sol et du plafond, lumière. « Ajuster les coins » permet de corriger
la perspective d'un mur à la main, et la hauteur des murs (2,60 m par défaut) se règle. Pour ajouter une pièce préparée : passer la photo
dans le même détecteur, copier les fichiers dans `rooms/<id>/` et ajouter l'id dans `data/experience.json`.

**Réglages simples (`data/experience.json`)** : `storyModel` = référence du modèle posé dans la pièce au chargement
(ex. `"035 20025"` ou juste `"108"`), `storyRoom` = vraie pièce du défilement, `rooms` = pièces proposées. Un lien peut aussi
choisir le modèle : `experience/?ref=108`. Le visiteur peut essayer sa propre photo : bouton « Essayer avec ma photo »
(accueil, barre du studio, fin de page) ou lien `experience/#photo`.

**Changer le design en une ligne (`data/experience.json` > `design`)** : `theme` = `dark` (sombre, par défaut), `light` (clair)
ou `warm` (brun chaud) ; `anim` = façon dont les lames arrivent dans le défilement : `lift` (se soulève puis se pose), `drop`
(tombe en place), `fade` (apparaît en fondu) ; `speed` = vitesse du défilement (1 normal, 1.5 plus rapide, 0.7 plus lent).
Pour essayer sans rien modifier : ajouter à l'adresse `?theme=light`, `?anim=drop`, `?speed=1.4` (cumulables :
`experience/?theme=warm&anim=fade`). Les couleurs de chaque thème sont des variables CSS en haut de `templates/experience.html`
(`--bg`, `--ink`, `--accent`… dans `:root`, `:root[data-theme="light"]`, `:root[data-theme="warm"]`) : un nouveau thème = un bloc de plus.

**Outils de présentation (Mur par mur)** : « Avant / après » (une ligne à faire glisser sépare le mur habillé du mur d'origine),
lumière « Jour / Soir / Lumineux » (étalonnage de toute la photo, utile en showroom), « Partager » (image JPG de la pièce habillée,
partage natif sur téléphone, téléchargement sur ordinateur). Chaque nouveau revêtement monte colonne par colonne.

**Qualité du détourage (détecteur et pièces préparées)** : les verticales suivent le point de fuite vertical de la photo (les lames ne
penchent plus quand la photo est prise un peu en plongée ou contre-plongée), les objets devant les murs sont détourés net par
Segment Anything (SlimSAM), les bords plafond / sol / angles sont des droites exactes quand la ligne est vue, et fenêtres, portes,
cadres et écrans deviennent des rectangles en perspective calés sur le bord du cadre. Les pièces préparées se refont avec l'outil
d'export (SegFormer b5 + SAM), puis copie de `mask.png`, `light.png`, `thumb.jpg`, `room.json` dans `rooms/<id>/` (garder la clé
`floor` existante de `room.json`).
Depuis le 8/12/2026 les bords sont aussi recalés sur la couleur locale mur / objet (`snapEdges` dans `experience-detect.js`,
`data/experience.json > detect` : `snap: false` pour l'éteindre). Banc sur 8 pièces : bords sur un vrai contour 59-86 % → 64-90 %.
Depuis le 13/12/2026, dernière passe sur les contours (`refineMasks` dans `experience-detect.js`, `detect.refine: false` pour
l'éteindre) : dans une bande autour du contour, chaque pixel va au côté (mur / objet) qu'il atteint le plus facilement en
suivant la photo (distance géodésique : traverser un bord de la photo coûte cher), donc le contour tombe sur le vrai bord ;
plus de liseré du vieux mur autour des meubles, plus de zones à moitié transparentes, petits trous couleur mur rebouchés,
petites taches de mur sur les meubles retirées. Sur un mur texturé (briques, lames déjà posées) la passe reste prudente.
Les 12 pièces préparées ont été repassées une fois avec elle (masques dans `rooms/<id>/mask.png`), plus une coupe à la main
dans n20 (la porte du couloir était prise pour du mur). 
Le 13/12/2026, les 13 pièces préparées ont reçu une 2e passe hors ligne, détecteur + SAM 2 (`scripts/rooms-sam/`, voir son
README) : un détecteur interrogé en texte (Grounding DINO : « canapé, plante, lampe, placard, rideau… ») encadre chaque
objet, SAM 2.1 large le découpe dans son cadre, puis seuls les pixels proches d'un objet détecté changent de côté, et
seulement si leur couleur ressemble nettement plus à l'objet qu'au mur (ou l'inverse). Les plantes, vases, tables, chaises
et étagères (on voit le mur au travers) ne peuvent qu'enlever du mur, jamais en ajouter. Résultat : placards de la cuisine
n20 et climatiseur de n05 n'ont plus de mur peint dessus, lampes / frigo / radiateurs / commode mieux détourés, liseré de
mur autour du rideau de r31 repris. Trop lourd pour le téléphone d'un visiteur (≈ 470 Mo de modèles, 2 min par photo
sur un PC) : la détection « Ma photo » reste celle du navigateur.
Retouche (« Affiner le détourage ») : en plus des pinceaux, « Toucher un objet » le détoure d'un toucher (Segment Anything,
~10 Mo téléchargés une fois sur les pièces de la galerie, déjà prêt sur la photo du visiteur) ; ↶ annule.
Composeur : « Répéter le motif » répète les plaques posées (ex. 120 + 40 + 20) jusqu'au bout du mur ; les quantités sont les
plaques à commander par modèle, chutes de longueur réutilisées pour une plaque plus courte du même modèle (3 mm par trait de scie).
Composeur v2 (8/12/2026, retour de Raphaël) : le vrai mur de la photo redressé en fond (meubles devant en transparence), mur cadré en
grand avec ses cotes, zoom (deux doigts, molette, − ⤢ +), vides en rouge avec leur largeur ; une plaque touchée est choisie (plus
d'empilement sous le plafond), Dupliquer / +4 insèrent et décalent la suite (ce qui sort du mur est retiré, annulable) ;
« Sélection » (toucher ou cadre), « Tout », groupe déplacé au doigt ou ◀◀ ◀ ▶ ▶▶, supprimé, dupliqué, changé de modèle ; « Poser N à la suite ».

**Mode démo (fonctions cachées du site public)** : ouvrir une page du studio avec `?demo=1` (ex. `experience/?demo=1#walls`)
active le mode démo **sur cet appareil** (mémorisé dans le navigateur, `localStorage['hipui-demo']`) ; `?demo=0` le retire. Une
pastille « Démo » s'affiche alors dans l'éditeur. `data/experience.json` > `features` dit ce que le site public montre
(`"floor": false` = caché) ; le mode démo montre tout. Pour cacher une nouvelle fonction : l'ajouter dans `features`, puis dans le
code tester `feat('nom')` (JS) ou mettre `data-feature="nom"` sur un élément HTML (masqué si la fonction est cachée).

**Sol (démo)** : dans « Mur par mur », une pastille et une puce « Sol / רצפה / Floor » de plus ; on choisit un parquet, posé en
perspective (lattes à l'échelle, rangées décalées, teinte variable par latte, joints) avec la lumière et les ombres du sol de la photo
(un tapis reste devant). Le détecteur renvoie aussi le sol (`floor: {q, w, d}` + masque + lumière) pour « Ma photo » ; les pièces
préparées ont `floor-mask.png`, `floor-light.png` et une clé `floor` dans `room.json` (pièces sans ces fichiers : pas de sol).
Les parquets de démonstration sont dans `data/experience.json` > `floors` (textures procédurales `src/assets/exp/floor/*.jpg`).
Format d'un sol, prêt pour de vrais produits du Sheet : `id`, `n` (nom he/fr/en), `r` (référence), `c` (couleur de la pastille),
`pw` / `pl` (largeur / longueur de latte en cm), `stag` (décalage des rangées : 0.5 quinconce, 0.33 au tiers, -1 au hasard),
`tex` (image, fil du bois dans la hauteur, fichier de `exp/floor/` ou URL complète), `tw` / `th` (cm couverts par l'image),
`p` (prix au m², ou null = sur demande), `dir` (facultatif, 1 = lattes parallèles au mur du fond au lieu de fuir vers le fond).
La surface du sol est estimée (zone visible), à confirmer sur place.

Sur toutes les pages : sélecteur de langue עב / EN / FR dans l'en-tête (et suggestion automatique selon la langue du navigateur),
bouton WhatsApp flottant (message pré-rempli avec le produit consulté), menu d'accessibilité, « vus récemment ».

Google Search Console : propriété `https://rnab26.github.io/kir-site/` validée par le fichier `src/google98de61acccef0461.html`
(ne pas le supprimer) et sitemap envoyé le 2026-11-19.

SEO : `sitemap.xml` (hreflang he/en/fr + images), `robots.txt` (robots IA autorisés), `llms.txt`, `merchant-feed.xml`,
schema.org (entreprise locale avec adresse/horaires/carte, ProductGroup/Product/Offer, FAQ, fil d'Ariane).

**Jamais publié** : prix d'achat, TVA d'achat, prix des fournisseurs/concurrents. Seul notre prix de vente apparaît (colonne « המחיר שלנו כולל מע״מ », affiché HT).

## Gérer le site depuis le Google Sheet (en direct)

**Prix (depuis le 16/12/2026, demande de Raphaël : « je donne que des prix hors taxe »)** : on saisit **notre prix de vente
HT** — onglet « מחיר לפי מידה », colonne G « המחיר שלנו ללא מע״מ » (une fois par taille), ou dans le catalogue, colonne N
« המחיר שלנו ללא מע״מ » pour un prix propre à un modèle. Le TTC (catalogue colonne O, « מחיר לפי מידה » colonne H) se calcule
seul avec la TVA de « הגדרות »!B2. L'onglet publié « לאתר » envoie le TTC (colonne O) ; le site l'affiche **HT** partout
(`data/site.json > priceBasis = "ht"`, TVA ajoutée dans le panier et le devis).

**Lignes de titre** : le catalogue est rangé par catégorie, chaque bloc commence par une ligne de titre grise à double trait
(colonne « מס׳ תמונה » vide, donc jamais publiée). Un nouveau produit s'ajoute dans le bloc de sa catégorie ; une ligne n'est
publiée que si « מס׳ תמונה » (colonne D) est rempli (formules FILTER de « לאתר »).

Dans l'onglet du catalogue, chaque ligne a deux cases :

- **« במלאי (אתר) »** (colonne R) : cochée = en stock ; décochée = « sur commande » sur le site.
- **« להסיר מהאתר »** (colonne S) : cochée = le produit disparaît du site (plus de stock et plus de réassort).

Prix, références, descriptions, dimensions : toute modification d'une ligne est reprise automatiquement. Un prix vide
s'affiche « prix sur demande ».

Comment ça s'actualise :

1. **En direct dans le navigateur** : chaque visiteur lit l'onglet publié « לאתר » (CSV). Prix, stock et produits retirés
   sont mis à jour dans la page sous ~5 minutes (délai du cache Google), sans republier.
2. **Toutes les 10 minutes sur GitHub** (*Actions → Sync catalogue*) : l'onglet est relu, les nouveaux produits et leurs photos
   sont ajoutés (traduction automatique marquée `frAuto`), puis le site est reconstruit pour Google.

L'onglet « לאתר » se remplit tout seul par formules : ne pas le modifier à la main. Seul cet onglet est publié sur le Web.

## Commandes et paiement

Pas de paiement ni de réservation en ligne (le stock est chez les fournisseurs) : le client envoie une **demande de devis**
sur WhatsApp (produits, quantités, total TTC, coordonnées, lien vers le devis avec photos). Vous vérifiez la disponibilité
chez les fournisseurs, puis confirmez livraison et paiement avec le client.

**Espace boutique `/pro/`** (`src/assets/js/pro.js` + `quote.js`, textes `data/content-pro.json`) : pour faire un devis en
boutique et le bon de commande de chaque fournisseur. Chaque produit porte un **code fournisseur neutre** (`S1`, `S2`…) :
colonne `sup` du Sheet (onglet « לאתר ») ou de `products.json`, sinon `defaultSupplier` de `data/site.json`. Le nom et le
WhatsApp du fournisseur derrière chaque code ne sont **jamais publiés** : ils se règlent dans `/pro/` > Réglages et restent
dans le navigateur de l'appareil (sauvegarde en fichier, ou « lien de réglages » pour un autre appareil). Notre code interne
= code fournisseur + référence du fournisseur sans espaces (ex. `S1-08220325`), il ne remplace pas la référence du fournisseur.
Réglages du devis dans `data/site.json` : `vatRate` (TVA, %), `quoteValidityDays`, `businessId` (n° d'entreprise imprimé
sur le devis s'il est rempli), `defaultSupplier`.
**Suivi clients (depuis le 14/12/2026)** : `/pro/` s'ouvre sur « À faire » ; onglets Clients, Devis, Devis en cours (étapes
Produits · Client · Fournisseurs · Paiements) et Réglages. Le client est la source de ses coordonnées : un devis enregistré crée
ou retrouve son client (par téléphone), et le devis en garde une copie pour le document. Statuts : brouillon, à envoyer, envoyé
(posé tout seul à l'envoi WhatsApp), demande du site, accepté (posé tout seul au premier paiement), commandé, livré, perdu.
Le paiement se lit sur les paiements notés (non payé / acompte / payé), jamais sur le statut. Réglages : délai de relance
(jours) et message de relance (`{name}`, `{id}`, `{date}`, `{link}` ; vide = texte par défaut de `followDef` dans
`data/content-pro.json`, dans la langue du devis). Liens directs : `/pro/#o=<devis>` et `/pro/#c=<client>`.
**Devis papier lus par Claude** : bouton « Photo d'un devis » (photo, PDF ou capture ; les photos sont réduites à 2000 px).
Le fichier va dans `boutique.docs` (en base, pas de stockage public) ; `scripts/crm/agent.mjs`, lancé chaque minute par le
poste de commande du PC, le fait lire par Claude Code (l'abonnement du PC, aucune clé d'API) : client retrouvé par
téléphone ou créé, références du catalogue reconnues (photo et nom du produit), autres lignes en lignes libres, acomptes
notés, doutes listés ; le devis reste « à vérifier » jusqu'au bouton « C'est bon ». Devis mélangeant hébreu et français : la référence
est cherchée telle qu'écrite puis dans l'autre ordre de ses groupes (« 20025 035 » = « 035 20025 », fréquent dans une ligne
en hébreu) ; un produit reconnu seulement d'après sa description est marqué en orange « à vérifier » ; une référence
introuvable reste une ligne libre marquée en rouge, avec « Choisir le produit du catalogue » (recherche par référence dans
n'importe quel ordre, ou par mots du nom en hébreu ou en français ; quantité et prix écrits gardés) ou « Garder en ligne libre ».
Rien ne bloque : le devis s'enregistre et s'envoie avec des lignes encore marquées. PC éteint : le document attend, on peut
remplir le devis à la main. À la main sur le PC : `node scripts/crm/agent.mjs add <fichier> --note "…" --now` ;
`node scripts/crm/agent.mjs ping` vérifie la base et la clé. La clé du lecteur est dans `~/.secrets/hipui-agent-token`
(seul son sha-256 est en base, table `boutique.agents`) ; schéma et fonctions : `scripts/crm/schema.sql`.
**Coûts, marges, photos et devis sans TVA (depuis le 14/12/2026)** : connecté, chaque ligne du devis montre son **coût d'achat HT**
et la **marge HT** (prix ramené hors TVA − coût), plus le total coût et marge sous le devis ; le coût se modifie sur la ligne
(« Coût du Sheet » le remet) et « Masquer les coûts » les cache (pour montrer l'écran à un client). Coûts et marges ne sortent
jamais dans le devis client, son lien, son image ni le message WhatsApp. Source : le Sheet privé (colonne L « מחיר הקנייה
ללא מע״מ », M TTC, P « הערות » = nom chez le fournisseur) copié dans `boutique.costs` (lecture réservée au personnel, `boutique_costs`).
**Mise à jour des coûts** : pas automatique ; une session avec le connecteur Google Sheets lit `קטלוג!D2:P` en sautant les lignes
de titre (colonne D vide) et `לאתר!A2:A` (même ordre que `data/products.json`) et réécrit les lignes de `boutique.costs` (`img`, `cost_ht`, `cost`, `sname`).
La recherche de `/pro/` trouve aussi un produit par le **nom du fournisseur** et par le **nom du modèle chez le fournisseur**
(colonne P), mots mélangés en hébreu et en français ; jusqu'à 60 résultats. Le lecteur de devis papier reçoit les mêmes noms
(`boutique_agent_snames`, sans les coûts). **Ligne libre** (produit hors catalogue, ex. carrelage) : nom, référence, et
**photo** (appareil photo ou galerie, réduite à 1400 px) déposée dans le stockage public `boutique-photos` (noms de fichier
aléatoires, écriture réservée au personnel) ; la photo et la référence apparaissent dans le devis client et dans son lien.
**Devis HT (depuis le 16/12/2026)** : un nouveau devis se saisit avant TVA (`ht` dans le devis) : lignes HT, puis total HT,
TVA et total TTC à payer ; les devis plus anciens gardent leurs montants TTC. **Devis sans TVA** (case sous le total) : plus
de ligne de TVA, le devis client dit « prix hors TVA » ; sur un devis HT les montants ne bougent pas, sur un ancien devis TTC
ils sont convertis. Un prix saisi plus haut que le
catalogue n'affiche plus l'ancien prix barré au client (seule une baisse l'affiche).
**Paiements clients (depuis le 28/12/2026)** : un seul bouton « רישום תשלום » en haut du devis (fiche client, éditeur) ouvre
une fenêtre : montant (le solde), mode (virement par défaut, puis le dernier utilisé), date, remarque et **preuve** (photo ou
PDF), enregistrée comme document du devis (`boutique_doc_add`, jamais lue par Claude) et rattachée au paiement (`doc`) ;
la ligne du paiement l'ouvre (📎). Supprimer un paiement supprime sa preuve (après confirmation). Le détail coûts / TVA /
marge du devis est replié (la marge reste visible sur la ligne repliée).
**Icônes de /pro/ (depuis le 29/12/2026)** : chaque action a son pictogramme au trait (modifier, supprimer, dupliquer, archiver,
WhatsApp, appeler, preuve, encaissé = flèche entrante verte, coût d'achat = flèche sortante rouge, TVA à mettre de côté = tirelire,
marge…). Un seul jeu, dans `pro.js` (`ICO`, dessins d'après Lucide, licence ISC), posé une fois dans la page ; `ic('nom')` le place.
Le résumé du tableau de bord est en trois groupes titrés (devis, argent, marge et TVA), une icône et une couleur par chiffre ;
sur téléphone, une ligne par chiffre. Un devis n'écrit son reste à payer qu'une fois (dans sa pastille « acompte … · reste … »).
**Bons de commande fournisseur (depuis le 29/12/2026)** : nos prix d'achat ne partent sur un bon que si la case « afficher mes
prix d'achat » est cochée (onglet Fournisseurs, étape Fournisseurs de l'éditeur, fenêtre du bon groupé ; mémorisée sur l'appareil,
`cfg.poPrice`, décochée par défaut : les fournisseurs font parfois des remises que Raphaël ne connaît pas). **Bon groupé** : dans
l'onglet Fournisseurs, un bouton par fournisseur réunit toutes les commandes « à envoyer » en un seul bon, mêmes produits additionnés
(référence fournisseur + taille), photo de chaque modèle, sans référence client ; envoyé en image (feuille de partage du téléphone)
ou en texte WhatsApp, il passe ses commandes à « envoyée » avec son numéro (`po.batch`, `po.sentAt`). Sous « Envoyés », un bon
groupé reste en un bloc : « Tout reçu », « Revoir le bon », « Remettre à envoyer ». Une livraison directe chez un client n'y entre
pas (autre adresse) : elle part seule.
**Comptes fournisseurs (depuis le 29/12/2026)** : onglet Fournisseurs, vue « Comptes ». Un tableau quadrillé, une ligne par fournisseur
(à recevoir = commandes envoyées pas encore reçues, facturé TTC, payé, reste à payer, ligne de total) ; un fournisseur ouvre sa fiche :
factures (fichier photo / PDF, n°, date, HT → TVA → TTC calculés, commandes clients concernées) et paiements (montant, mode, date, preuve,
facture visée ou « automatique »), chacun modifiable et supprimable (question avant ; le fichier part avec). Un paiement visant une facture
la solde d'abord ; le reste et les paiements automatiques couvrent les factures de la plus ancienne à la plus récente ; payé en trop =
avance. La facture apparaît aussi dans la fiche client, sur la ligne fournisseur du devis. Données : table `boutique.ledger`
(migration `boutique_ledger`, `scripts/crm/schema.sql`), fichiers dans `boutique.docs` sans devis.
**Factures lues par Claude** (migration `boutique_ledger_ai`) : une facture jointe sans montant, case « Claude lit la facture » cochée,
part au lecteur du PC (`agent.mjs`, document de type `bill`) ; il remplit seulement ce qui était vide (`aiFill` : n°, date non touchée,
HT / TVA / TTC) et la facture affiche « À vérifier » jusqu'à ce que Raphaël l'enregistre. Le lecteur a besoin que Claude Code soit
connecté sur le PC : jeton d'un an (`claude setup-token`, gardé dans `~/.secrets/claude-oauth-token`, jamais dans le dépôt),
créé ou renouvelé depuis le téléphone dans le poste de commande (Réglages › Claude › « Créer le jeton » : ouvrir la page
Claude, « Autoriser », coller le code) ; secours sur le PC : `scripts/crm/jeton-claude.ps1`. Le poste passe le même jeton à ses tâches. Vérifier une lecture sans base : `node scripts/crm/agent.mjs read-bill <fichier>`.
Vérification avant de pousser une modification du devis : `node scripts/crm/test-quote.mjs` (lien client avec lignes
libres et photo, devis sans TVA, aucun coût dans le devis ni le WhatsApp) et, après `build.ps1`,
`node scripts/crm/test-pro-pay.mjs` (paiement + preuve dans la fiche client et l'éditeur, icônes et résumé, tablette et téléphones, 3 langues ;
`node scripts/crm/test-pro-po.mjs` pour les bons fournisseur : sans prix par défaut, bon groupé, photos, envoyés / reçus ;
`node scripts/crm/test-pro-acct.mjs` pour les comptes fournisseurs (facture, paiement en deux fois, avance, suppression, fiche client) ;
navigateur réel, base simulée : aucune vraie donnée ; variable `PLAYWRIGHT` = dossier d'un paquet playwright s'il n'est pas
installé ici), en plus de `scripts/check-layout.ps1 -Quick`.
**Historique partagé (Supabase)** : projet `jarvis-assistant`, schéma `boutique` (tables `staff`, `suppliers`, `orders`, `clients`, `docs`, `agents`, `ledger`),
lu et écrit uniquement par les fonctions `public.boutique_*` (RLS activée, aucune politique, aucun accès direct aux
tables). `/pro/` > Réglages > Compte : connexion avec l'e-mail et le mot de passe du cockpit ; seuls les comptes listés
dans `boutique.staff` y ont accès (ajouter un vendeur = une ligne dans `boutique.staff`). Les demandes de devis du site
sont aussi enregistrées (`boutique_submit_request`, statut « vérification fournisseurs ») et apparaissent dans
l'historique avec le badge « Nouveau ». Sans connexion, `/pro/` garde tout sur l'appareil comme avant.
Noms des fournisseurs : colonne « ספק » du Sheet (nom) → table « ספקים » de l'onglet הגדרות (nom → code S1, S2…) →
colonne `sup` publiée ; le nom et le WhatsApp de chaque code sont dans `boutique.suppliers` (réglables dans `/pro/`).
Renommer un fournisseur : le changer dans הגדרות ET dans `/pro/` > Réglages.
Pour ajouter un paiement par carte plus tard (Grow/Meshulam, PayPlus, Tranzila…), il suffira de remplacer l'étape WhatsApp
de `/checkout/` par le lien de paiement du prestataire.

## Textes et traductions

- `data/content.json` (hébreu + français), `data/content-en.json` (anglais), `data/content-shop.json` (panier, demande de devis, pages légales, accessibilité), `data/content-pro.json` (devis, bons de commande, espace `/pro/`).
- Noms de produits : français dans `products.json` (`fr`), anglais généré par règles depuis l'hébreu (`data/he-en.json`) — on peut forcer un nom avec `"en"` dans `products.json`.
- Les pages légales sont des modèles : à faire relire (nom légal, numéro d'entreprise ע.מ/ח.פ, délais).

## Construire et prévisualiser en local (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File build.ps1 -SiteUrl http://localhost:8765
powershell -ExecutionPolicy Bypass -File scripts/serve.ps1
```

Puis ouvrez http://localhost:8765. Aucun Node/Python requis.

**Contrôle obligatoire après toute modification visuelle** (règle de Raphaël du 25/11/2026 : aucune
superposition, surtout avec les traductions plus longues comme le français) :

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check-layout.ps1
```

Il ouvre les pages principales en hébreu, anglais et français sur 4 écrans (téléphone court 384×700,
téléphone étroit 360×640, téléphone 390×844, ordinateur 1366×768) et signale tout texte passé sous
l'en-tête, coupé au bord de l'écran, ou des éléments d'en-tête qui se chevauchent ; capture dans `_check/`.
Sur l'accueil, il contrôle aussi la fin de l'animation 3D (logo HI en relief + nom) et signale si l'animation ne démarre pas.
`-Quick` = seulement les deux téléphones. `-Extra p/slat-sq16-series/,c/stone/` ajoute des pages au contrôle. On ne pousse pas tant qu'il signale un problème. `scripts/make-assets.ps1` régénère le logo et l'image de partage.

## Nom de domaine

1. Achetez un domaine (ex. `.co.il`), puis dans GitHub : *Settings → Pages → Custom domain*.
2. Chez le registraire, ajoutez l'enregistrement DNS indiqué par GitHub.
3. Mettez la nouvelle adresse dans `baseUrl` de `data/site.json`.

## Structure

```
build.ps1               générateur (PowerShell 5.1 / 7, ASCII uniquement)
data/                   products.json, content*.json, he-en.json, taxonomy.json, site.json
src/assets/             css/style.css, js/app.js (panier, commandes, données live), img/
scripts/                sync-sheet.ps1, process-images.ps1, ai-upscale.ps1, make-assets.ps1, serve.ps1
docs/SEO-strategie.md   mots-clés, plan de contenu, actions de référencement
.github/workflows/      deploy.yml (GitHub Pages), sync.yml (Sheet toutes les 10 min)
```

## Couleurs et images « dans une pièce »

- **Filtres couleur** : la couleur de chaque produit est lue sur sa photo (`scripts/detect-colors.ps1` → `data/colors.json`) ;
  le nom ne sert qu'à confirmer blanc/noir et à ajouter « doré ». Relancer le script après de nouvelles photos.
- **Vue « dans une pièce » des fiches produit** : `scripts/room-shots.ps1` pose chaque produit du studio mur sur une vraie pièce
  (`-Room r23` par défaut) et enregistre `src/assets/img/room/<id>.jpg` ; la fiche affiche alors cette seconde image.

## Prix barré (promo)

Un produit peut afficher un **prix de liste barré** devant son prix de vente, sur le site comme sur les devis.

- Champ `lp` dans `data/products.json` : prix de liste, **TVA comprise** (même base que `p`). Le site affiche
  `lp` barré puis `p` dès que `lp > p` ; sans `lp`, rien ne change.
- Le sync de la feuille (toutes les 10 minutes) **conserve** le `lp` déjà présent dans `products.json`, et
  l'écrase seulement si l'onglet publié contient une colonne `lp` (elle n'existe pas encore : la feuille `לאתר`
  est limitée à 13 colonnes, la valeur est donc tenue dans `products.json`).
- Devis : `/pro/` prend le prix de liste comme prix barré (`p0`), le prix de vente reste le prix catalogue, et
  une remise sur la ligne s'affiche sous le prix de liste barré. Le devis client du site (`/order/`) garde aussi
  le prix barré (`p0`).
- Aucun produit n'a de `lp` aujourd'hui : un prix barré public doit être un prix réellement pratiqué avant
  (sinon c'est une réduction fictive). Sur un devis, une remise sur le prix catalogue s'affiche toujours.
- Journal et règles de travail du dépôt : `docs/journal-de-bord.md`.

## Photos HD (sur le PC)

- `scripts/process-images.ps1` : repère les cadres rouges des photos sources, recadre le produit redressé en pleine résolution, corrige la lumière et génère : la photo réelle (`tex/`), le rendu « plaque entière + loupe » (`pack/`) et la vignette (`thumb/`).
- `scripts/ai-upscale.ps1` : rend nettes les photos trop petites avec l'IA Real-ESRGAN. Relancer ensuite `process-images.ps1` puis `build.ps1`.
- Les photos sources et l'outil IA sont dans `../tools-ext/` (non publiés).
- `scripts/supplier-photos.ps1 -List <liste.json>` : produits livrés avec des photos de catalogue finies (fournisseur S2 depuis le
  13/12/2026). Pour chaque produit, photo A = le panneau seul (`tex/`, `pack/` = vue principale de la fiche, `thumb/`, `products/`) et
  photo B = le panneau posé (`room/` = 2e vue « dans une pièce »). Les fichiers sont réencodés : aucune métadonnée (EXIF, GPS) ne passe.
  La liste et les photos d'origine restent dans `../tools-ext/s2/` (jamais dans le dépôt). Les produits traités sont listés dans
  `data/supplier-photos.json` : `process-images.ps1` et `render-packs.ps1` ne les refont pas, `detect-colors.ps1` garde leur couleur
  (réglée à la main dans `data/colors.json`, la photo montrant aussi le mur ou la table), et la fiche n'affiche pas la mention
  « simulation » sous une vraie photo.
- **Miroirs LED** (14/12/2026, `scripts/mirrors-render/`, voir son README) : les 8 miroirs n'existaient qu'en photos de magasin
  (coupées, pleines de reflets, une personne dedans). Ils sont redessinés à leur vraie taille (colonne `s`) : forme exacte (ronds,
  demi-lune, capsule) ou relevée sur la photo (formes organiques, proportions vérifiées à 2 % près), face miroir neutre, rétroéclairage
  LED allumé. Photo A = fond clair + cotes en cm, B = posé allumé sur un mur habillé de nos lames. Installés par
  `supplier-photos.ps1` ; la fiche d'un produit hors lames/plaques montre maintenant aussi la vue B quand elle existe (`room/`).
