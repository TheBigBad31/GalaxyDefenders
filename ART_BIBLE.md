# Bible Graphique Officielle — GalaxyDefenders

**Direction Artistique :** *Option B Maîtrisée — Rétro-Futuriste Synthwave / Vecteur Néon*  
**Cible moteur :** Canvas 2D (`800×600`, 60 FPS, `globalCompositeOperation = 'lighter'`) + UI React/Tailwind.  
**Référence visuelle maître :** `public/assets/ships/ship_bali.png` (Option B validée) + Vertical Slice combat.

---

## 1. Hiérarchie de Lisibilité en 4 Niveaux *(Règle d'Or Gameplay)*

Pour conserver un rendu néon spectaculaire **sans jamais nuire à l'esquive**, chaque couche de l'écran obéit strictement à son niveau de contraste :

| Niveau | Couche | Luminosité | Saturation | Bloom / Néon | Rôle visuel |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1 — Fond** | Espace, nébuleuses, parallaxe | Très basse (`5–15 %`) | Faible (`15–30 %`) | Aucun | Profondeur calme, zéro distraction |
| **2 — Ennemis** | Armada, tourelles, boss | Basse à moyenne (`15–35 %`) | Sobre (coque) / Vive (noyau) | **Restreint** (noyau + canons uniquement) | Menace lisible sans concurrencer les tirs |
| **3 — Joueur** | Vaisseau héros + bouclier | Moyenne à haute (`40–80 %`) | Forte sur panneaux d'armure | **Net & contrôlé** (liserés + cockpit) | Point focal instantané & lecture hitbox |
| **4 — Action** | Projectiles, lasers, impacts, power-ups | Maximale (`85–100 %`, **cœur blanc `#FFFFFF`**) | Maximale (`90–100 %`) | **Fort** (`lighter`) | Priorité absolue d'esquive & feedback |

---

## 2. Palette Chromatique Officielle

### Fond & Ambiance Spatiale *(Niveau 1)*
* **Vide spatial profond :** `#05020F` → `#0C0520` (dégradé vertical subtil)
* **Nébuleuses lointaines (opacité `0.20–0.30`) :** Indigo `#1B1040`, Violet nuit `#2B0F45`, Bleu abyssal `#0B2239`
* **Étoiles fines :** `#CBD5E1` (lointaines), `#BAE6FD` (rapides), `#F5D0FE` (accent)

### Matériaux de Structure Communs
* **Obsidienne / Châssis furtif (joueurs) :** `#14161F` → `#262B38` (reflets acier `#475569`)
* **Acier mat sombre (ennemis) :** `#12151C` → `#232730` (moins spéculaire que les joueurs)
* **Arêtes bronze / or éteint (ennemis) :** `#92703A` → `#C69C4E`
* **Blanc incandescent (cœurs d'énergie & tirs) :** `#FFFFFF`

### Codes Couleurs — Armes, Projectiles & Power-Ups *(Niveau 4)*
* **Player Beam :** `#22D3EE` (cyan électrique) + cœur `#FFFFFF`
* **Player Spread :** `#FACC15` (jaune solaire) + cœur `#FFFFFF`
* **Player Missile :** `#F87171` / `#EF4444` (rouge détonation) + traînée `#FACC15`
* **Player Flame :** `#FFFFFF` → `#FACC15` → `#F97316` → `#DC2626`
* **Player Sidewinder :** `#C084FC` (violet plasma) + cœur `#FFFFFF`
* **Shield / Repair :** `#06B6D4` (bouclier) / `#22C55E` (réparation)
* **Tirs ennemis :** Magenta `#EC4899`, Rouge cramoisi `#EF4444`, Vert acide `#4ADE80`, Ambre `#FBBF24`, Cyan UFO `#0EA5E9` — **toujours avec noyau central `#FFFFFF`** pour une lecture immédiate (y compris daltonisme via formes distinctes).

---

## 3. Règles de Style Universelles — Tous les Vaisseaux

* **Projection :** Vue top-down orthographique stricte à **90°** (aucune perspective 3/4, aucun raccourci caméra).
* **Symétrie :** Symétrie axiale gauche/droite rigoureuse.
* **Orientation :**
  * **Joueurs :** nez pointant strictement **vers le HAUT (`0°`)**.
  * **Ennemis (tous, sans exception) :** nez / canons pointant strictement **vers le BAS (`180°`)** *(corrige l'ancien bug de `enemy_fighter`)*.
* **Éclairage :** Source directionnelle principale **haut-gauche à 45°** + éclairage de bord (*rim light*) porté par les liserés néon et noyaux internes.
* **Trait & Détails :** Encrage sombre net, découpage lisible en grands panneaux d'armure (pas de micro-bruit illisible une fois réduit en `36×36` ou `64×64`).
* **Interdictions strictes sur les sprites :**
  * **Aucune flamme de réacteur figée**, aucune fumée, aucun jet de feu dans le PNG *(uniquement les tuyères métalliques + anneau interne lumineux discret ; les flammes sont animées en jeu par VFX)*.
  * **Aucun texte / lettrage** peint sur les coques *(suppression de `TOPHE`, `BOLTON`, `MICKA`)*.
  * **Aucune ombre portée** ni halo néon débordant sur les bords du canvas.
  * **Aucun fond opaque** (ni noir, ni blanc) : export final exclusivement en **PNG RGBA 32-bit transparent**.

---

## 4. Fiches Spécifiques — Flotte Joueur *(6 vaisseaux)*

Tous les joueurs combinent : **châssis obsidienne-chrome + panneaux d'armure couleur héros bien visibles + liserés néon fins + verrière/cœur holographique facetté**.

| Vaisseau | Rôle | Taille jeu / Export | Silhouette clé à préserver | Couleur armure | Conduits néon & Réacteur |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BALI** *(Maître)* | Galactic Star | `64×64` / `512×512` | Nez long à canards, ailes delta fuyantes, double nacelle | Or solaire `#F5C542` + Rouge sang `#C81E3A` | Néon or + conduits cramoisis / Réacteur `#EF4444` |
| **MATTEWS** | Demolition | `64×64` / `512×512` | Intercepteur lourd, double canon d'aile massif, 4 tuyères | Rouge cramoisi `#DC2626` + accents or `#EAB308` | Néon rouge/ambre + bobines cyan / Réacteur `#38BDF8` |
| **TOPHE** | Logistics | `64×64` / `512×512` | Croiseur hexagonal large, proue blindée, nacelles bouclier | Argent brossé `#E2E8F0` + Cyan `#06B6D4` | Néon cyan électrique + nœuds bouclier / Réacteur `#06B6D4` |
| **BOLTON** | Pyrotechnic | `64×64` / `512×512` | Delta triangulaire pointu, cœur thermique rond, double booster | Orange fusion `#F97316` + Ambre `#D97706` | Conduits anguleux plasma orange *(sans flammes cartoon)* / Réacteur `#F97316` |
| **JEFF** | Tactical | `64×64` / `512×512` | Furtif ultra-effilé nez aiguille, longues ailes fuyantes | Violet royal `#7E22CE` + Obsidienne `#1E1B4B` | Néon magenta électrique `#E879F9` / Réacteur `#A855F7` |
| **MICKA** | Tank / Cargo | `128×128` (`scale 2.0`) / `512×512` | Barge cargo rectangulaire massive, soutes latérales, cœur aimant géant | **Acier brossé clair `#64748B`–`#94A3B8`** *(pour bien ressortir)* | Conduits émeraude `#22C55E` + cœur aimant blanc-vert / Réacteur `#22C55E` |

---

## 5. Fiches Spécifiques — Armada Ennemie & Boss *(15 unités)*

**Règle d'inversion de contraste :** coques plus **mates et sombres** (`#12151C`–`#262B35`), arêtes bronze/acier discrètes, et **lueur concentrée** uniquement sur le cœur énergétique, l'œil capteur et les bouches de tir (jamais de quadrillage néon excessif sur toute la coque).

### Famille 1 — Éclaireurs & Assaut Rapide *(Export `256×256`)*
* **`SCOUT`** (`36×36`) : chasseur léger en pointe, coque sombre + noyau magenta `#D946EF`.
* **`FIGHTER`** (`36×36`) : delta agressif orienté **bas**, œil optique rouge `#EF4444`, arêtes bronze fines.
* **`KAMIKAZE`** (`20×20`) : ogive/drone compact très lisible malgré sa petite taille, cœur rouge-orangé clignotant `#FF3B30`.
* **`JELLYFISH`** (`36×36`) : biomécanique sombre à dôme blindé + filaments/tentacules énergétiques rouge-magenta `#F43F5E`.

### Famille 2 — Spécialistes Tactiques *(Export `256×256`)*
* **`ASSAULT`** (`36×36`) : corvette blindée robuste, panneaux vert acide sombre / noyau `#A3E635`.
* **`REFLECTOR`** (`36×36`) : châssis à plaques déflectrices acier-titane `#94A3B8` + émetteurs de bouclier cyan `#38BDF8`.
* **`GUNNER`** (`48×40`) : plateforme large à tourelles multiples, accents ambre/orange `#F97316`.
* **`SNIPER`** (`36×36`) : fuselage longiligne à canon rail central, optique laser pourpre/cramoisi `#F43F5E`.
* **`UFO`** (`60×30`) : soucoupe circulaire cybernétique, anneau externe cyan `#0EA5E9` + noyau d'arme central rouge `#EF4444`.

### Famille 3 — Lourds, Boss & Variantes Suprêmes *(Export `512×512`)*
* **`ARTILLERY`** (`60×50`) : frégate lourde à batteries latérales, blindage renforcé + canons rouge-orangé.
* **`ELITE`** (`64×64`) : intercepteur de commandement massif, arêtes or sombre + réacteurs cramoisis.
* **`BOSS`** (`120×100`) : dreadnought massif (référence Vertical Slice), colonne vertébrale de réacteurs rouges incandescents, tourelles latérales.
* **`MOTHERSHIP`** (`90×50`) : porte-vaisseaux lourd à baies de lancement lumineuses rouges latérales.
* **`SUPREME_ARTILLERY`** *(nouvel asset dédié)* : version sur-blindée et surchargée de `ARTILLERY`, plaques obsidienne + fissures/conduits d'énergie **rose-cramoisi `#F43F5E`** + couronne d'armes élargie.
* **`SUPREME_MOTHERSHIP`** *(nouvel asset dédié)* : version dreadnought impérial de `MOTHERSHIP`, double cœur **violet-magenta `#A855F7`**, silhouette plus imposante et baies suralimentées.

---

## 6. Projectiles, Power-Ups, VFX & Décors

* **Remplacement complet du Pixel Art ASCII** (`constants/sprites_lib/projectiles.ts`, `powerups.ts`) par un **atlas HD RGBA** aligné Option B :
  * **Tirs ennemis (9 variantes)** : formes uniques (orbe, losange rapide, obus lourd, aiguille sniper, mine destructible, spirale galaxie, capsule pod, tête chercheuse) + **cœur `#FFFFFF` obligatoire**.
  * **7 Power-Ups** : capsules hexagonales sombres cerclées de leur couleur néon + icône vectorielle blanche ultra-lisible au centre (lisible même en `24×24`).
* **VFX (Spritesheets PNG RGBA + Canvas `lighter`) :**
  * **Explosions** : 3 tailles (petite / moyenne / boss), 8–12 frames, anneau d'onde de choc + cœur blanc-or → orange → fumée sombre rapide.
  * **Réacteurs dynamiques** : cône lumineux + cœur blanc modulé par le mouvement/lean du joueur.
  * **Impacts & Bouclier** : flash blanc `source-atop` sur impact + dôme hexagonal cyan pulsant pour le bouclier.
* **Décors Parallaxe (3 plans) :**
  1. Fond nébuleuse peinte basse luminosité (2 à 3 palettes de secteurs qui changent avec les niveaux).
  2. Plan intermédiaire : poussières spatiales + silhouettes très sombres de débris/stations lointaines (`alpha < 0.25`).
  3. Plan proche : étoiles fines rapides + lignes de vitesse discrètes.

---

## 7. Spécifications Techniques & Pipeline de Production

* **Format :** PNG 32-bit RGBA natif (vrai canal alpha, **aucun JPEG renommé**).
* **Résolutions finales :**
  * Vaisseaux joueurs (`public/assets/ships/ship_*.png`) : **`512×512`** (centré, marge de sécurité `~6 %`, utilisé en HD dans `ShipSelection` et downscalé proprement en jeu).
  * Ennemis légers/moyens (`public/assets/enemies/enemy_*.png`) : **`256×256`**.
  * Ennemis lourds/boss/suprêmes : **`512×512`**.
* **Optimisation moteur à prévoir après intégration :** une fois tous les PNG en vrai RGBA, retirer le filtrage BFS runtime `getTransparentImageCanvas()` de `utils/graphics.ts` (chargement instantané, zéro artéfact de détourage).

---

## 8. Refonte HD — Power-Ups & Tirs Ennemis *(Stage 1A — Livrables pour Stage 2)*

Tous les nouveaux assets ci-dessous respectent strictement la Hiérarchie Niveau 4 (contraste maximal sur fond spatial `#05020F`, cœur incandescent `#FFFFFF`, zéro halo blanc résiduel, zéro allocation runtime requise).

### 8.1. Power-Ups HD (`public/assets/powerups/`) — 7 capsules RGBA natives

Famille visuelle unifiée : **capsule octogonale blindée obsidienne-acier (`#14161F`–`#262B38`)**, 4 loquets d'angle, anneau néon couleur signature et **icône centrale blanche incandescente sur cristal facetté** ultra-lisible à `48–54 px`.

| Clé `PowerUpType` / Sprite | Fichier | Dimensions & Format | Fusion Canvas | Couleur Glow (`getGlowSprite`) |
| :--- | :--- | :--- | :--- | :--- |
| `POWERUP_BEAM` | `/assets/powerups/powerup_beam.png` | `256×256` PNG 32-bit RGBA | `source-over` | `#22D3EE` (cyan électrique) |
| `POWERUP_SPREAD` | `/assets/powerups/powerup_spread.png` | `256×256` PNG 32-bit RGBA | `source-over` | `#FACC15` (jaune solaire) |
| `POWERUP_MISSILE` | `/assets/powerups/powerup_missile.png` | `256×256` PNG 32-bit RGBA | `source-over` | `#EF4444` (rouge détonation) |
| `POWERUP_FLAME` | `/assets/powerups/powerup_flame.png` | `256×256` PNG 32-bit RGBA | `source-over` | `#F97316` (orange fusion) |
| `POWERUP_SIDEWINDER` | `/assets/powerups/powerup_sidewinder.png` | `256×256` PNG 32-bit RGBA | `source-over` | `#C084FC` (violet plasma) |
| `POWERUP_REPAIR` | `/assets/powerups/powerup_repair.png` | `256×256` PNG 32-bit RGBA | `source-over` | `#22C55E` (vert émeraude) |
| `POWERUP_SHIELD` | `/assets/powerups/powerup_shield.png` | `256×256` PNG 32-bit RGBA | `source-over` | `#06B6D4` (cyan bouclier) |

**Recommandations d'animation Canvas (`systems/renderer.ts` → `renderPowerUps`) :**
* **Taille de rendu :** `48–54 px` (`drawSize = Math.round(Math.max(48, p.width * 1.3))`), pré-scalé via `getScaledSprite()` (pas de `getTransparentImageCanvas` nécessaire : alpha natif `0` sur les 4 coins).
* **Respiration & flottement :** `scale = 1.0 + Math.sin(gameTime * 0.12 + p.timeOffset) * 0.08`, légère oscillation de rotation `Math.sin(gameTime * 0.06 + p.timeOffset) * 0.08` (max ±4.5° pour garder l'icône parfaitement droite et lisible).
* **Halo d'arrière-plan :** `drawGlow(ctx, p.color, 0, 0, drawSize * 0.85 * glowPulse, 0.55)` en mode `lighter` **avant** le sprite, puis dessin du PNG HD en `source-over`.
* **Fallback :** conserver `drawCachedSprite(ctx, cache, spriteKey, ...)` tant que `!img.complete || img.naturalWidth === 0`.

---

### 8.2. Tirs Ennemis HD (`public/assets/bullets/`) — 6 sprites clés

| Variant `Bullet` | Fichier | Dimensions & Format | Fusion Canvas | Orientation & Animation Canvas recommandée |
| :--- | :--- | :--- | :--- | :--- |
| **`ENEMY_GALAXY`** *(Héros)* | `/assets/bullets/bullet_galaxy.png` | `512×512` PNG RGB fond noir `#000000` | **`lighter`** | **Vraie galaxie spirale cosmique vue de face (`0°`).** Remplace totalement les 3 courbes Bézier. Rotation fluide continue (`rot = b.rotation ?? gameTime * 0.065`) + **expansion progressive du volume ×2 à ×3 en avançant** (s'appuyer sur `b.width` / progression de trajet ; rayon visuel = `drawSize = b.width * 1.35` pour que les bras nébuleux débordent légèrement autour de la hitbox cœur). Doubler d'un `drawGlow(ctx, '#6366f1', cx, cy, drawSize * 0.65, 0.35)` + point chaud central `#ffffff` discret pour une lecture immédiate de la hitbox. |
| **`ENEMY_BOOMERANG`** | `/assets/bullets/bullet_boomerang.png` | `256×256` PNG RGB fond noir `#000000` | **`lighter`** | Chakram double-croissant solaire ambre/or. Rotation rapide continue (`rot = b.rotation ?? gameTime * 0.28`), `drawSize = Math.max(b.width, b.height) * 1.35`, halo `drawGlow('#f59e0b', ..., 0.45)`. |
| **`ENEMY_PLASMA_RING`** | `/assets/bullets/bullet_plasma_ring.png` | `256×256` PNG RGB fond noir `#000000` | **`lighter`** | Anneau plasma cramoisi-rose électrique. Respecter l'ellipse `b.width × b.height` (`drawImage` étiré ou légèrement pulsé `1 + Math.sin(gameTime * 0.35) * 0.08`) + légère rotation lente (`gameTime * 0.05`) pour animer les arcs électriques. |
| **`ENEMY_STASIS`** | `/assets/bullets/bullet_stasis.png` | `256×256` PNG RGB fond noir `#000000` | **`lighter`** | Chrono-orbe cyan/violet gyroscopique. Rotation lente hypnotique (`rot = b.rotation ?? gameTime * 0.09`), pulsation d'échelle `±6 %`, halo `drawGlow('#38bdf8', ..., 0.5)`. |
| **`ENEMY_POD`** | `/assets/bullets/bullet_pod.png` | `256×256` PNG 32-bit RGBA | **`source-over`** | Pod hexagonal blindé à 6 conduits violet-magenta. Rotation lente (`gameTime * 0.04`). Quand `b.lifeTime <= 20` (pré-détonation) : pulsation d'échelle `1.0 → 1.28`, halo `drawGlow('#e879f9', ..., 0.85)` + anneau d'alerte `#ffffff` clignotant. |
| **`ENEMY_HOMING`** | `/assets/bullets/bullet_homing.png` | `256×256` PNG 32-bit RGBA | **`source-over`** | Missile tête chercheuse orienté **nez vers le HAUT (`0°`)**. Aligner sur le vecteur vitesse : `ctx.rotate(Math.atan2(b.velocity, b.vx) + Math.PI / 2)`. Ajouter un petit cône de tuyère `#ec4899` + cœur `#ffffff` à l'arrière (`+drawSize * 0.42`) en mode `lighter`. |

---

### 8.3. Directives Canvas Procédurales — Autres Tirs Ennemis *(cohérence Niveau 4)*

Pour les projectiles ennemis rapides ou nombreux rendus en Canvas pur (aucune texture externe requise, coût CPU minimal à 60 FPS), appliquer systématiquement la recette **Halo `lighter` + Corps saturé + Cœur incandescent `#FFFFFF` + Traînée directionnelle** :

| Variant `Bullet` | Palette (Externe → Interne → Cœur) | Forme & Silhouette distincte | Animation & Effet Canvas recommandé |
| :--- | :--- | :--- | :--- |
| **`ENEMY_NORMAL`** | `#22C55E` → `#4ADE80` → `#FFFFFF` | Orbe plasma acide à double couronne | Remplacer le sprite ASCII par une sphère néon nette : `drawGlow('#4ade80', r*2.1, 0.55)`, anneau fin `#bbf7d0` (`lineWidth: 1.4`), cœur `#ffffff` (`r * 0.48`) + courte traînée comète le long de `(-vx, -velocity)`. |
| **`ENEMY_FAST`** | `#C026D3` → `#E879F9` → `#FFFFFF` | Losange / dard plasma allongé orienté vitesse | Aligner sur `atan2(velocity, vx)`. Losange effilé (`2.4×` longueur) + sillage néon magenta transparent en `lighter` + cœur losange `#ffffff`. |
| **`ENEMY_HEAVY`** | `#D97706` → `#FBBF24` → `#FFFFFF` | Obus énergétique octogonal cerclé d'énergie | Corps sombre `#451a03` cerclé d'un anneau épais `#fbbf24` + 2 arcs rotatifs `#fef08a` (`gameTime * 0.14`) + gros noyau `#ffffff` pulsant (`±10 %`). |
| **`ENEMY_WAVE`** | `#0D9488` → `#2DD4BF` → `#FFFFFF` | Goutte sinusoïdale cyan-turquoise | Conserver l'ellipse `#14b8a6`/`#99f6e4`, ajouter un sillage fantôme (2 échos décalés en `globalAlpha` décroissant `0.35` / `0.15` en `lighter`) pour souligner l'ondulation. |
| **`ENEMY_DESTRUCTIBLE`** | `#EA580C` → `#FB923C` → `#FFFFFF` | Mine à pointes plasma destructible | Cœur blindé sombre `#1e1b4b` + 6 pointes triangulaires `#f97316` en rotation lente (`gameTime * 0.08`) + noyau pulsant `#ffffff` (indique visuellement qu'on peut la détruire au tir). |
| **`BOSS`** | `#991B1B` → `#EF4444` → `#FFFFFF` | Orbe dreadnought cramoisi haute menace | Double halo `drawGlow('#ef4444', r*2.6, 0.72)`, couronne énergétique rotative en tirets `#fda4af` (`setLineDash([4, 4])`), anneau interne `#ef4444` et cœur `#ffffff` large (`r * 0.55`). |
| **`ENEMY_SNIPER`** | `#E11D48` → `#F43F5E` → `#FFFFFF` | Aiguille railgun hyper-véloce | Conserver le tracé vectoriel actuel (déjà conforme Niveau 4) en renforçant le flash de pointe avant (`arc` blanc `r = 3.2` en `lighter`). |

### 8.4. Contraintes Performance 60 FPS (Stage 2)
* Précharger les 13 PNG une seule fois au démarrage dans `utils/graphics.ts` (`HD_POWERUPS`, `HD_BULLETS`).
* **Zéro `shadowBlur`**, **zéro `createRadialGradient` par frame**, **zéro `getImageData` runtime** sur ces 13 assets (les 9 PNG RGBA ont déjà un canal alpha natif propre ; les 4 PNG additifs ont un fond `#000000` pur garanti sur les bords et s'affichent directement en `globalCompositeOperation = 'lighter'`).

