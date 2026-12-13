# rooms-sam : repasser les masques des pièces préparées (détecteur + SAM 2)

Outil hors ligne, lancé sur un PC, jamais servi par le site. Il améliore `src/assets/exp/rooms/<id>/mask.png` en partant
du masque existant (les murs, les quads de `room.json` et les coupes faites à la main restent).

1. `python scripts/rooms-sam/serve.py 8790` (sert cette page + les pièces, enregistre les résultats dans `out/`).
2. Ouvrir dans Chrome :
   `http://localhost:8790/harness.html?rooms=r24,n20&model=onnx-community/sam2.1-hiera-large-ONNX&dtype=q8&device=wasm&tag=essai`
   (premier passage : ≈ 470 Mo de modèles téléchargés une fois, puis ≈ 2 min par pièce sur 8 cœurs).
3. Regarder `out/essai/<id>/compare.jpg` (gauche : masque actuel, droite : nouveau, cadres du détecteur en bleu) et les
   `zoom*.jpg`. Si c'est mieux : copier `out/essai/<id>/mask.png` dans `src/assets/exp/rooms/<id>/`.

Réglages par l'adresse : `labels` (groupes de mots séparés par `|`, chaque groupe = une question au détecteur ; une
longue liste d'un coup fait rater des objets), `bt` (seuil du détecteur, 0.25), `gd` (modèle du détecteur).

Règles appliquées (dans `harness.html`) :
- un masque SAM qui est surtout du mur couleur mur est ignoré (le détecteur voit parfois un « rideau » sur un mur nu) ;
- mur -> objet : pixel dans un objet découpé, couleur éloignée du mur local ET plus proche de l'objet que du mur ;
- objet -> mur : pixel à moins d'une bande d'un objet découpé, hors de lui, couleur proche du mur local et deux fois plus
  proche du mur que de l'objet ;
- plantes, fleurs, vases, paniers, tables, chaises, étagères, bureaux : seulement objet -> mur.

Note : onnxruntime-node 1.30 plante sous Node 26 sur Windows, d'où le passage par le navigateur.
