# Dorok — jeu de tactique isométrique au tour par tour (v1)

**Date :** 2026-08-20 (révision 2), §10 tranché et §5.1 réécrit le 2026-08-24
**Statut :** **validée** — les questions du §10 sont tranchées, le plan du lot 1-2 est écrit
**Dépôt :** `git@github.com:Suissehide/Dorok.git` (vide)
**Portée :** v1 — le jeu solo complet, jouable en ligne, déployé

> **Révision 2.** La révision 1 faisait de l'aspiration une arme (les gobelins
> mouraient écrasés les uns contre les autres) sur une grille carrée vue de face,
> en survie sans fin, avec trois types d'ennemis. Cette révision change quatre
> choses : **rendu isométrique**, **l'aspiration ne fait que placer**, **on tue au
> contact et la mort repousse les voisins**, **un seul type d'ennemi** et une
> progression en **niveaux découpés en vagues**. Le §3 a été entièrement réécrit et
> revérifié au prototype (§3.10) ; l'architecture (§6) et le déploiement (§8) sont
> inchangés.

---

## 1. Contexte

### 1.1 D'où vient l'idée

Le point de départ est le combat **Bolgrot** de Dofus : une arène en cases, un
personnage, des créatures qui avancent d'une case vers lui à chaque tour, et pour
toute réponse des sorts de déplacement. Ce combat est mémorable parce qu'il retire
au joueur l'outil qu'il croit être le jeu — l'attaque à distance, les dégâts, les
statistiques — et le remplace par une seule compétence : **le placement**.

Dorok en extrait le noyau : la grille, les tours, la poursuite implacable,
l'attraction comme outil de manœuvre. Il y ajoute la seule chose que Bolgrot
n'a pas, une raison d'avancer plutôt que de fuir — **une lame**, qui ne porte qu'à
une case et ne frappe qu'une fois par tour.

### 1.2 Objectifs, par ordre de priorité

1. **Une boucle courte et relançable.** Une partie dure quelques minutes et se
   termine sur une erreur qu'on comprend. « Rejouer » doit être un réflexe.
2. **Des règles qui tiennent sur un carton.** Trois actions, un type d'ennemi, une
   condition de défaite. Tout le reste est de la conséquence.
3. **Une base extensible en données.** Ajouter une arène, un palier, plus tard un
   deuxième type d'ennemi, ne doit toucher aucun système.

### 1.3 Ce que la v1 ne contient pas

| Version | Périmètre | Statut |
|---|---|---|
| **v1** | Jeu solo complet : règles, rendu iso, UI, menus, i18n, déploiement | **Cette spec** |
| v2 | Leaderboard en ligne (Fastify + Postgres), score revalidé par rejeu | Hors périmètre — la v1 en pose la condition technique (§6.2) |
| v3 | Deuxième et troisième types d'ennemis, arènes déblocables, modes | Hors périmètre — les données sont prêtes à les accueillir |

### 1.4 Ce dont on hérite

**InkPoint** donne l'architecture : un jeu web déjà déployé, avec une séparation
dure entre simulation pure et rendu PixiJS, un RNG à graine, des tests de rejeu,
une i18n FR/EN, et une chaîne Docker/nginx/Traefik/Dokploy qui tourne. Dorok
reprend cette forme presque telle quelle — même racine npm workspaces, même alias
`@sim`, même Biome, même Dockerfile front.

**Gachapon** ne sert pas de modèle ici : son architecture (Fastify + Prisma +
Awilix + React/TanStack) répond à un problème — application métier avec comptes et
base — que Dorok v1 n'a pas.

**Différence assumée avec InkPoint : pas de bitECS.** InkPoint fait tourner
plusieurs centaines d'entités à 60 pas par seconde ; Dorok en fait tourner une
dizaine, quelques fois par minute. Un ECS n'apporterait ici que de l'indirection,
et il coûterait la propriété la plus utile du projet : un état de jeu **clonable en
une ligne**, dont le §5.4 fait dépendre toute la prévisualisation des actions. La
simulation de Dorok est un réducteur pur sur une structure de données ordinaire.

---

## 2. Le jeu

### 2.1 En une phrase

Vous tenez une clairière isométrique contre des gobelins qui avancent d'une case
chaque fois que vous jouez ; votre lame ne porte qu'au contact, et votre seul
autre outil est un vortex qui ne blesse personne — il déplace.

### 2.2 La boucle

```
Titre ──▶ Niveau 1 ──▶ Vague 1 ──▶ Vague 2 ──▶ … ──▶ Niveau 2 ──▶ … ──▶ ∞
                          │                              (nouvelle arène)
                          └── un gobelin vous touche ──▶ Score ──▶ [Espace] ──┐
  ▲                                                                           │
  └───────────────────────────────────────────────────────────────────────────┘
```

Trois échelles emboîtées :

| Échelle | Ce que c'est | Comment ça se termine |
|---|---|---|
| **Le tour** | Une action du joueur, puis un pas de tous les gobelins | Toujours, en un clic |
| **La vague** | Un groupe de gobelins qui apparaît d'un coup | Quand le dernier est mort |
| **Le niveau** | Une arène et ses vagues | Quand la dernière vague est nettoyée |

Le jeu **n'a pas de fin** : les niveaux s'enchaînent, l'arène change, les vagues
grossissent. Le score cumule sur toute la partie et la mort y met un terme.

### 2.3 La tension centrale

Trois faits, dont la combinaison est tout le jeu :

- **Tuer exige le contact.** Un gobelin ne meurt que si vous le frappez, et vous ne
  frappez qu'à une case.
- **Le contact tue.** Un gobelin adjacent à la fin de votre tour vous marche dessus.
- **Vous n'êtes pas plus lent qu'eux.** Fuir marche indéfiniment — et ne rapporte
  rien.

Il faut donc **laisser venir un gobelin, exactement un**, le tuer, et recommencer.
L'aspiration n'aide pas à tuer : elle sert à décider **qui arrive, et quand**. C'est
la file d'attente que vous organisez, pas le combat.

---

## 3. Les règles

Section normative. C'est elle que les tests unitaires du §7 vérifient.

### 3.1 Le plateau

- Grille **9 × 9**, rendue en **isométrie 2:1** (§4). Coordonnées `(x, y)`,
  `x, y ∈ [0,8]`.
- Le joueur démarre au centre, en **(4, 4)**, à chaque nouveau niveau.
- **Distance = distance de Manhattan** : `|dx| + |dy|`. Pas de diagonale dans ce
  jeu — ni pour se déplacer, ni pour mesurer, ni pour menacer, ni pour pousser.
- Le plateau est **fixe** : pas de défilement, pas de caméra à piloter. Une grille
  de 9 × 9 en isométrie tient entièrement à l'écran (§4.2), ce qui n'est pas un
  hasard mais une contrainte de choix : dans un jeu où l'on compte les cases, tout
  doit être visible d'un coup d'œil.

**9 × 9 et non un rectangle** : en isométrie, une grille carrée se rend comme un
losange régulier, sans axe long ni axe court. Un rectangle donnerait un losange
étiré où « trois cases » n'a pas la même allure selon la direction — exactement ce
qu'il ne faut pas dans un jeu de distance de Manhattan.

#### Les obstacles

Chaque niveau place **4 à 8 obstacles** (rochers, souches, buissons) sur des cases
du plateau. Un obstacle est **infranchissable** : ni le joueur, ni les gobelins ne
peuvent s'y arrêter, et une poussée qui y mène est simplement annulée (§3.5).

Les obstacles sont le vrai contenu du plateau. Ils créent les goulets où l'on
n'affronte qu'un gobelin à la fois, les angles morts où l'on se fait piéger, et
les murs contre lesquels une poussée ne sert à rien.

**Les dispositions sont écrites à la main**, pas générées : au moins **huit**
agencements dans `sim/data/arenas.ts`, parcourus dans l'ordre puis recyclés,
décalés par la graine. Un générateur produirait tôt ou tard une carte injouable ou
une carte sans intérêt, deux défauts invisibles en test.

Contraintes vérifiées par un test sur chaque disposition :

- aucun obstacle à une distance ≤ 2 de la case de départ (4, 4) ;
- les cases libres forment **une seule région connexe** en 4-connexité ;
- aucune case libre n'a ses 4 voisins bloqués ;
- au moins 12 cases libres à une distance de 3 à 5 du centre (de quoi faire
  apparaître une vague, §3.7).

### 3.2 La structure d'un tour

Un tour est déclenché par **une** action du joueur et se résout intégralement avant
que la main lui revienne. L'ordre est figé.

```
1. Action du joueur            — Pas / Frapper, Bond ou Aspiration (§3.3)
2. Onde de choc si un gobelin est mort (§3.5)
3. Ardeur : −1 si aucun gobelin n'est mort ce tour-ci (§3.6)
4. Décrément des cooldowns
5. Déplacement des gobelins    — dans l'ordre des identifiants (§3.4)
6. Test de défaite             — un gobelin a-t-il atteint la case du joueur ?
7. Éclosion                    — les braises de la vague deviennent des gobelins ;
                                 elles ne bougent pas ce tour-ci
8. tour += 1
9. Renforts si la vague dépasse son par (§3.7)
10. Si le plateau est vide : vague suivante, ou niveau suivant (§3.7)
```

**Le décrément des cooldowns est en 4, après l'action.** Une action à cooldown 3
utilisée au tour *t* revient donc au tour *t+4*. Si le décrément passait avant, le
nombre affiché sur le bouton mentirait d'une unité pendant tout le tour où il
compte le plus.

**L'éclosion est en 7, après le déplacement.** Un gobelin qui éclôt ne joue pas le
tour de son éclosion : il apparaît, immobile, et le joueur a un tour plein pour en
tenir compte.

### 3.3 Les trois actions

Le joueur en joue exactement une par tour. Pas de points d'action, pas
d'enchaînement.

#### Pas / Frapper — gratuit, toujours disponible

Une seule action, qui fait l'un ou l'autre selon ce qu'il y a sur la case
orthogonale visée :

| Contenu de la case visée | Effet |
|---|---|
| Libre | Le joueur s'y déplace |
| **Un gobelin** | **Le joueur le tue sans bouger** (§3.5) |
| Un obstacle, une braise, hors plateau | Action refusée, le tour n'est pas consommé |

**Le joueur ne se déplace pas quand il frappe.** C'est ce qui rend le calcul de
survie simple : après une attaque, la seule chose qui a changé autour de vous,
c'est qu'un gobelin a disparu — vous ne vous êtes pas avancé dans les autres.

**Attendre** est un Pas de zéro case : action légale, gratuite, sans cooldown. Elle
ne fait rien gagner — les gobelins avancent quand même — mais elle évite la seule
injustice possible du système (un joueur acculé forcé de se jeter sur un gobelin) et
elle a un usage tactique réel : décaler d'un tour la parité des poursuivants pour
qu'ils arrivent un par un plutôt qu'ensemble.

#### Bond — cooldown 3 tours

Se déplacer de **deux cases en ligne droite** dans une des quatre directions.

- La case **survolée** peut contenir n'importe quoi — gobelin, obstacle. On saute
  par-dessus.
- La case **d'arrivée** doit être dans le plateau, libre d'obstacle, de braise et
  de gobelin.
- Le Bond **ne frappe pas** et ne provoque rien. Il déplace le joueur, point.

C'est l'outil de rupture. Quand deux gobelins ont refermé la nasse et qu'aucun Pas
ne sort de la zone menacée, le Bond passe au-dessus.

#### Aspiration — cooldown 3 tours, **ne tue jamais**

Désigner une **case cible** à une distance ≤ **3** du joueur. Un vortex s'y ouvre
et tire d'une case tout ce qui l'entoure.

Résolution, dans cet ordre exact :

1. Constituer la liste des gobelins à une distance ≤ **2** de la case cible. Un
   gobelin **sur** la case cible n'en fait pas partie.
2. Trier par distance croissante à la cible ; à distance égale, par identifiant
   croissant. **Les plus proches sont tirés en premier** — sans quoi un gobelin
   lointain viendrait heurter une case que le gobelin proche allait libérer, et
   l'ordre de création des entités changerait le résultat.
3. Pour chaque gobelin, dans l'ordre : sa destination est **une case en direction de
   la cible**, sur l'axe où l'écart est le plus grand ; à égalité, sur l'axe donné
   par son champ `bias` (§3.4).
4. Si la destination est libre, il s'y déplace. **Si elle est occupée par quoi que
   ce soit — obstacle, autre gobelin, braise, le joueur, hors plateau — il ne bouge
   pas.** Il ne meurt pas, il n'est pas étourdi, il ne se passe rien.

**L'aspiration est une action de placement, et rien d'autre.** C'est la décision de
conception centrale de cette révision, et elle a une conséquence qu'il faut
accepter franchement : une aspiration ne rapporte **jamais** de points directement.
Elle en rapporte tous indirectement, parce qu'elle est le seul moyen de faire
arriver les gobelins dans l'ordre et au rythme où l'on peut les tuer — et c'est le
rythme, via l'Ardeur (§3.6), qui fait le score.

**L'aspiration peut vous tuer.** Rien n'interdit de tirer un gobelin sur la case
adjacente à la vôtre : il ne meurt pas, et à l'étape 5 du même tour il vous marche
dessus. C'est une conséquence normale des règles, vérifiée au prototype — et c'est
le piège que le joueur ne verra jamais venir seul, d'où l'avertissement obligatoire
du §5.4.

**La zone d'effet est un losange de rayon 2** (13 cases), la zone de visée un
losange de rayon 3 (25 cases). L'aspiration atteint donc au plus loin un gobelin à
5 cases — de quoi agir bien avant que la menace soit dangereuse, ce qui est
indispensable puisque lancer une aspiration signifie ne pas reculer ce tour-là.

#### Récapitulatif

| Action | Portée | Cooldown | Tue | Touche (§5.1) |
|---|---|---|---|---|
| Pas / Frapper | 1 case orthogonale (ou 0) | — | **oui, au contact** | flèches / `WASD` directement, ou `1` |
| Bond | 2 cases en ligne droite | 3 tours | non | `2` puis case |
| Aspiration | cible ≤ 3, effet ≤ 2 autour | 3 tours | **non** | `3` puis case |

Les cooldowns sont **remis à zéro au début de chaque niveau**, pas entre deux
vagues. Une vague héritée d'un Bond dépensé se joue avec ce qu'il reste.

### 3.4 Le gobelin

**Un seul type en v1.** Les données sont dans `sim/data/enemies.ts` et le champ
`kind` existe dès le premier jour, mais une seule valeur est définie. Ajouter un
type doit rester un ajout de données ; ce sera l'objet de la v3.

À l'étape 5 du tour, **dans l'ordre croissant des identifiants** (donc
d'ancienneté), chaque gobelin avance d'**une case** vers le joueur :

```
dx = joueur.x - gobelin.x
dy = joueur.y - gobelin.y

axe préféré = celui dont |écart| est le plus grand
              si |dx| == |dy|, l'axe donné par gobelin.bias (0 = horizontal, 1 = vertical)
              si un des deux écarts est nul, l'autre axe obligatoirement

1. tenter la case sur l'axe préféré
2. si elle est bloquée (bord, obstacle, gobelin, braise), tenter l'autre axe
3. si elle est bloquée aussi, ne pas bouger
```

`bias` est tiré une fois par la graine à l'apparition et ne change jamais. Sans
lui, tous les gobelins à distance égale en diagonale se comporteraient
identiquement et arriveraient en file indienne — plus facile *et* plus artificiel.

**Un gobelin qui entre sur la case du joueur met fin à la partie.** Pas de points
de vie, pas d'invulnérabilité, pas de seconde chance.

Corollaire, et c'est *toute* la difficulté du jeu : **terminer son tour à distance
1 d'un gobelin vivant, c'est mourir** — sauf si le chemin lui est bloqué. On ne
joue pas contre les gobelins présents, on joue contre leur position au tour
suivant.

Corollaire du corollaire, tout aussi important : **avoir un gobelin adjacent au
*début* de son tour est une occasion, pas un danger.** On le tue et il n'y a plus
rien. C'est quand ils sont **deux** que ça devient mortel : on n'en tue qu'un par
tour, et l'autre entre.

#### L'apparition en deux temps

Aucun gobelin n'apparaît directement. Chaque apparition passe par une **braise** :

| Étape | Durée | Apparence | Occupe la case | Danger |
|---|---|---|---|---|
| **Braise** | 1 tour | Une flamme au sol qui pulse | **oui** | aucun |
| **Gobelin** | — | Le sprite complet, animé | oui | mortel au contact |

La braise occupe la case : ni le joueur, ni un gobelin, ni une poussée, ni une
aspiration ne peuvent l'y déloger, et une seconde braise ne peut s'y poser. Sans
cela, un gobelin pourrait éclore sous un autre — ou sous le joueur.

Une braise se pose sur une case tirée uniformément parmi les cases libres à une
distance de **3 à 5** du joueur. Si l'ensemble est vide, élargir à « toute case
libre à distance ≥ 3 ». S'il est encore vide, ne rien poser et **le consigner dans
les événements** — ce cas doit se voir en test plutôt que disparaître en silence.

### 3.5 Tuer, et l'onde de choc

Frapper un gobelin adjacent le tue. Sa mort produit une **onde de choc** :

> Les **quatre voisins orthogonaux** de la case du mort sont repoussés d'**une
> case, en s'éloignant du mort**. Un gobelin dont la case d'arrivée est occupée par
> quoi que ce soit — obstacle, autre gobelin, braise, bord du plateau, le joueur —
> **ne bouge pas**. Il ne meurt pas, il n'est pas étourdi.

L'onde ne se propage pas en chaîne : elle se résout en une passe, sur les voisins
immédiats du mort et eux seuls.

**Ce que l'onde vous achète.** Les gobelins repoussés étaient à distance 2 de vous
(un voisin du mort, qui est lui-même adjacent à vous) et se retrouvent à distance 3.
C'est exactement **un tour de répit**, sur jusqu'à trois gobelins à la fois, et il
est proportionnel à votre placement : plus vous avez groupé, plus l'onde nettoie.
C'est aussi ce qui empêche la mêlée d'être une simple file — chaque mort réorganise
le terrain autour d'elle.

**L'onde ne peut pas vous atteindre.** Toute case atteinte par une poussée est à
distance 2 du mort ; le joueur, lui, est à distance 1 puisqu'il vient de frapper au
contact. Vérifié exhaustivement sur les 81 cases du plateau et les quatre
directions : **zéro configuration** où une poussée arrive sur le joueur. C'est
délibéré et tranché : les trois variantes qui rendraient l'onde dangereuse pour le
joueur ont été examinées puis écartées (§10.1).

### 3.6 L'Ardeur et le score

Le jeu n'a qu'une seule ressource visible en dehors des cooldowns, et elle est
purement offensive.

> **Ardeur** — un entier, de 0 à 9, affiché en gros dans le HUD.
> **+1** à chaque gobelin tué. **−1** à chaque tour qui se termine sans avoir tué.
> Plancher 0, plafond 9.

| Événement | Points |
|---|---|
| Tuer un gobelin | **10 × Ardeur** (calculée *après* l'incrément) |
| Nettoyer une vague | **25 + 10 × (par − tours utilisés)**, jamais négatif |
| Nettoyer un niveau | **100 × numéro du niveau** |

Le premier gobelin d'une série vaut 10, le deuxième 20, le troisième 30. Une série
de cinq vaut 150, contre 50 pour cinq meurtres espacés. **C'est là qu'est tout
l'écart entre un joueur et un autre**, et c'est ce qui donne à l'aspiration sa
raison d'être malgré le fait qu'elle ne tue personne : elle sert à ce que le
prochain gobelin soit là au bon moment.

La décroissance à −1 par tour, et non une remise à zéro, est délibérée : elle laisse
**un tour de manœuvre gratuit** entre deux meurtres. Une aspiration, un
repositionnement, un Bond — vous perdez un point d'Ardeur, pas votre série. C'est
exactement la marge dont le jeu a besoin pour que l'outil de placement reste
jouable.

### 3.7 Vagues, niveaux, et le *par*

#### Composition

```
vagues(niveau)          = min(2 + (niveau − 1) ÷ 2, 5)          [division entière]
gobelins(niveau, vague) = min(1 + niveau ÷ 2 + vague, 10)       [division entière]
```

| Niveau | Vagues | Gobelins par vague | Total |
|---|---|---|---|
| 1 | 2 | 2, 3 | 5 |
| 2 | 2 | 3, 4 | 7 |
| 3 | 3 | 3, 4, 5 | 12 |
| 5 | 4 | 4, 5, 6, 7 | 22 |
| 8 | 5 | 6, 7, 8, 9, 10 | 40 |
| 12 | 5 | 8, 9, 10, 10, 10 | 47 |
| 16+ | 5 | plafonné à 10 partout | 50 |

**Les deux formules font foi, pas le tableau.** Ce sont elles qui vivent dans
`sim/data/difficulty.ts` et elles seules ; le tableau n'est qu'une lecture. La
révision 2 y portait une ligne « 12+ : plafonné à 10, total 50 » qui était une
erreur d'arithmétique de ma part : au niveau 12 la première vague vaut
`1 + 12÷2 + 1 = 8`, et le plafond de 10 ne s'applique qu'aux trois dernières. Il ne
mord sur les cinq vagues qu'à partir du **niveau 16**. Corrigé le 2026-08-24, après
qu'un test l'a fait tomber à l'implémentation.

**Ce sont des hypothèses**, calibrées au prototype (§3.10) et destinées à être
révisées au lot 10.

#### Le *par*, et les renforts

C'est le mécanisme qui empêche le jeu de se transformer en promenade — et sans lui,
il s'y transforme vraiment ; le §3.10 le mesure.

> Chaque vague de *n* gobelins reçoit un **par** de **4 n + 6 tours**.
> Tant que la vague n'est pas nettoyée **au-delà du par**, un gobelin de renfort
> apparaît **tous les 6 tours**.

Le par a deux effets, et c'est pour ça qu'il est le bon outil :

1. **Il paie.** Rester sous le par rapporte 10 points par tour économisé (§3.6),
   donc jouer vite est un choix rentable, pas une contrainte.
2. **Il pousse.** Le dépasser trop longtemps fait grossir la vague indéfiniment.
   Il n'y a donc pas de plateau où camper.

Un joueur qui fuit sans jamais frapper ne « perd » pas : il gagne 0 point, sa vague
grossit d'un gobelin toutes les six tours, et il meurt quand le plateau se referme.

#### Passage de vague, passage de niveau

- **Vague nettoyée** quand il ne reste ni gobelin ni braise. La vague suivante
  apparaît **au tour suivant**, avec un court bandeau « Vague 2 / 3 ».
- **Niveau nettoyé** quand la dernière vague l'est. Le niveau suivant :
  - charge une **nouvelle disposition d'obstacles** ;
  - **replace le joueur au centre (4, 4)** ;
  - **remet les deux cooldowns à zéro** ;
  - **conserve l'Ardeur** — c'est le seul fil qui traverse un changement de niveau,
    et ça récompense d'enchaîner la première vague du niveau suivant ;
  - joue un interlude de deux secondes, sautable.

### 3.8 La défaite

La partie se termine à l'étape 6 d'un tour, quand un gobelin entre sur la case du
joueur. L'écran de fin affiche : le score, le niveau et la vague atteints, le
nombre de tours, le nombre de gobelins tués, **la meilleure Ardeur atteinte**, et
le meilleur score enregistré.

Il n'y a **pas** de condition de victoire. Le jeu se termine toujours par une
défaite ; ce qui varie, c'est quand et à quel prix.

### 3.9 Récapitulatif des interactions

Un seul tableau, à garder sous les yeux pendant l'implémentation. « Bloqué » veut
dire : hors plateau, obstacle, braise, gobelin, ou joueur.

| Ce qui pousse | Sur qui | De combien | Si bloqué | Peut tuer ? |
|---|---|---|---|---|
| **Aspiration** | gobelins à ≤ 2 de la cible | 1 case, **vers** la cible | ne bouge pas | **non** (mais peut vous exposer) |
| **Onde de choc** | les 4 voisins du mort | 1 case, **loin** du mort | ne bouge pas | **non** |
| **Déplacement du gobelin** | lui-même | 1 case, vers le joueur | essaie l'autre axe, sinon reste | **oui — vous** |
| **Frapper** | — | — | — | **oui — lui** |

### 3.10 Ce que le prototype dit déjà des règles

Les règles des §3.1 à §3.8 ont été implémentées telles quelles dans un prototype
jetable (≈ 200 lignes, sans rendu) et exécutées avec un joueur automatique à **un
coup d'anticipation** : il évalue chaque action légale, la joue sur un clone, et
compte ce qu'il lui resterait de coups sûrs au tour suivant.

**Trois versions des règles ont été mesurées**, et c'est la comparaison qui compte
plus que les valeurs absolues.

| Réglage | Niveau atteint (méd. / max) | Tours | Score médian | Morts |
|---|---|---|---|---|
| **Sans par ni renfort** | 3 / 5 | plafond de 400 atteint | 1 110 | **3 sur 8** |
| Par 3 n, renfort tous les 3 tours | 1 / 1 | 24 – 330 | 240 | 10 sur 10 |
| **Par 4 n + 6, renfort tous les 6 tours** | **5 / 6** | 204 | **3 102** | **8 sur 8** |

Trois enseignements, tous acquis avant d'écrire une ligne de vrai code :

1. **Sans pression, le jeu est une impasse.** Avec des vagues finies et des vitesses
   égales, le joueur n'est jamais obligé d'engager : il tourne, les gobelins le
   suivent à distance 2, et rien ne se passe. Le bot a passé 400 tours à franchir
   deux niveaux, et n'est mort que dans trois parties sur huit. **C'est le par qui
   fait exister le jeu**, pas la difficulté des ennemis.
2. **Une pression trop forte détruit la structure.** Avec un par serré et un renfort
   tous les 3 tours, aucune partie sur dix n'a franchi la **première vague du
   premier niveau** — 104 kills et toujours au niveau 1. Les niveaux n'existaient
   plus que sur le papier ; on était revenu à la survie sans fin.
3. **Le réglage retenu tient.** Niveau 5 de médiane, mortalité de 100 %, score
   médian de 3 102 avec un écart de 1 à 5 entre les graines. Une partie de 204 tours
   représente cinq à sept minutes de jeu réel — la borne haute de ce qu'on visait ;
   à surveiller au lot 10.

Un quatrième enseignement, sur la **méthode d'évaluation** plutôt que sur les
règles, mérite d'être noté parce qu'il piègera aussi bien un joueur humain qu'un
bot : la première version du joueur automatique pénalisait toute adjacence, et ne
tuait donc presque jamais — elle fuyait précisément la situation qui permet de
frapper. **Un gobelin adjacent en début de tour est une occasion.** Tant que
l'interface ne le fait pas comprendre, le jeu paraîtra injuste.

Les règles délicates ont par ailleurs été vérifiées une à une :

| Vérification | Résultat |
|---|---|
| Frapper tue et le joueur ne bouge pas | conforme |
| Onde de choc : les 3 autres voisins partent à distance 2 du mort | conforme |
| Voisin bloqué par un obstacle : reste sur place, vivant | conforme |
| Une poussée peut-elle atteindre le joueur ? | **0 cas sur 324 configurations** — impossible |
| L'aspiration peut amener un gobelin au contact | confirmé — d'où l'avertissement du §5.4 |
| Deux gobelins adjacents en début de tour | mort, comme prévu |

**Ce prototype n'est pas un livrable.** Il ne sert qu'à ce paragraphe. Mais il a
corrigé trois erreurs de conception avant qu'elles ne coûtent une semaine, ce qui
est un bon rapport pour deux cents lignes.

---

## 4. Direction artistique

### 4.1 Le pack

Tout le visuel vient de **Tiny Swords** (Pixel Frog). Aucun asset à dessiner en v1.
**Créditer l'auteur sur l'écran « À propos »** et vérifier les termes de la licence
avant la mise en ligne.

### 4.2 L'isométrie, et le problème qu'elle pose

Tiny Swords est un pack **à tuiles carrées de 64 px, en vue de dessus 3/4**. Son
tileset de sol (`Tilemap_Flat.png`, un autotile 4 × 4 par terrain) **ne peut donc
pas servir tel quel** pour une grille en losanges : le transformer produirait des
contours en escalier et des pixels resamplés, c'est-à-dire l'inverse de ce qui fait
la qualité du pack.

**La solution est de ne pas utiliser de tileset du tout.** Le plateau ne défile
jamais et fait toujours 9 × 9 : le sol est donc **une seule image pré-cuite**, la
même pour tous les niveaux.

> `tools/bake-ground.mjs` produit `front/public/assets/ground.png` : le losange de
> l'île, rempli d'un aplat vert échantillonné dans `Tilemap_Flat.png`, moucheté d'un
> bruit continu et de touffes horizontales à la manière du pack, cerné d'un contour
> sombre de 4 px, et posé sur une falaise de 26 px de haut en deux tons. Un script,
> lancé une fois, versionné dans le dépôt avec son résultat.

Ce qui varie d'un niveau à l'autre — les obstacles — sont des **sprites** posés par
dessus, pas des tuiles. Il n'y a donc aucune logique d'autotile à écrire, aucun
atlas de sol, et aucune perte de netteté.

**Ce choix a été validé sur maquette** avant d'être écrit ici : `docs/specs/
2026-08-20-dorok-iso-mockup.png` est un rendu réel, généré à partir des fichiers
Tiny Swords, du plateau 9 × 9, du joueur, de cinq gobelins, des obstacles et des
surlignages.

### 4.3 Géométrie

| Grandeur | Valeur |
|---|---|
| Losange d'une case | **128 × 64** (rapport 2:1) |
| Grille | 9 × 9 |
| Emprise du plateau | 9 × 128 = **1 152 px** de large, 9 × 64 = **576 px** de haut |
| Falaise sous le plateau | 26 px |
| Ancre des sprites | **(0,5 ; 0,72)** de leur cadre de 192 × 192 |

```
Case → écran     sx = OX + (x − y) × 64
                 sy = OY + (x + y) × 32

Écran → case     x = ((sx − OX) / 64 + (sy − OY) / 32) / 2   puis floor
                 y = ((sy − OY) / 32 − (sx − OX) / 64) / 2   puis floor
```

**Tri en profondeur : par `x + y` croissant**, puis par `x` pour départager. C'est
l'ordre iso standard et il suffit ici puisque rien ne vole et que rien n'occupe
plusieurs cases.

**Échelle entière uniquement** (×1, ×2), choisie d'après le viewport, avec
`TextureSource.defaultOptions.scaleMode = 'nearest'` et `roundPixels`. Un ×1,5
produit des pixels de tailles inégales, immédiatement visible sur les contours
noirs épais du pack.

### 4.4 Deux problèmes que la maquette a révélés

**L'occlusion.** Un sprite de 192 px sur un losange de 128 × 64 déborde largement
vers le haut : sur la maquette, un arbre masque complètement le gobelin situé
derrière lui. Dans un jeu où l'on compte les cases, c'est inacceptable. Deux règles
en découlent :

- **Les obstacles sont bas** — rochers, souches, buissons — et jamais des arbres
  pleine hauteur, quoi qu'en dise l'envie. Le pack en fournit assez.
- **Tout sprite qui recouvre un acteur situé derrière lui passe à 55 %
  d'opacité**, en fondu de 120 ms. C'est le comportement standard des jeux iso et
  il n'y a pas de raison de s'en priver.

**La concurrence des surlignages.** La maquette superposait la portée d'aspiration
(bleu) et les cases menacées (rouge) : le bleu devenait illisible. Règle : **la
portée de visée ne s'affiche qu'en mode de visée**, et pendant ce temps le rouge
des menaces passe en simple liseré, sans remplissage.

### 4.5 Lisibilité — avant toute considération de beauté

- **Les cases menacées sont surlignées en permanence.** Toute case sur laquelle un
  gobelin peut arriver au prochain tour porte un remplissage rouge léger. Le joueur
  doit pouvoir jouer en ne regardant que ça. C'est calculé par la simulation, pas
  approximé par le rendu (§5.4).
- **Le gobelin adjacent est marqué comme une cible, pas comme un danger** — un
  liseré doré et un léger halo sur sa case, cohérents avec le curseur du joueur.
  C'est le §3.10 qui l'exige : sans ça, le joueur fuit la seule situation où il peut
  marquer des points.
- **Aucun élément d'interface n'est rouge** en dehors de la menace. « Rouge = ça me
  tue » doit devenir un réflexe, pas une information à décoder.
- **L'accessibilité ne repose jamais sur la seule couleur** : les cases menacées
  portent aussi un motif hachuré, et la case cible d'une aspiration une flèche.

### 4.6 Casting

| Rôle | Sprite Tiny Swords |
|---|---|
| Le joueur | `Units/Blue Units/Warrior` — Idle, Run, Attack1, Attack2 |
| Le gobelin | `Factions/Goblins/Troops/Torch/Red` — 192 × 192, planche 7 × 5 |
| Obstacles | `Terrain/Water/Rocks/Rocks_0*`, souches et buissons de `Deco/` |
| Décor hors plateau | `Deco/`, `Resources/Trees` (là, la hauteur ne gêne personne) |
| Eau autour de l'île | `Terrain/Water/Water.png` + `Foam/Foam.png` (8 images) |
| FX | `Effects/Explosion/Explosions.png` (9 images), `Particle FX/Dust_0*` |
| UI | `UI/Buttons/*` en 9-slices, `UI Elements/UI Elements/*` |

### 4.7 Le *juice*

| Événement | Réaction |
|---|---|
| Pas | Déplacement en 140 ms, `easeOutQuad`, animation Run, orientation du sprite |
| Frapper | Attack1, **hitstop de 90 ms**, éclat blanc sur le gobelin, secousse courte |
| Onde de choc | Anneau de poussière qui s'étend d'une case, les poussés glissent en 160 ms |
| Bond | Arc en 220 ms avec élévation en Y, poussière à l'arrivée |
| Aspiration | Vortex qui s'ouvre en 120 ms, gobelins tirés en 180 ms, ondes concentriques |
| Ardeur qui monte | Le compteur enfle et vire vers l'or ; à partir de 5, une aura sur le joueur |
| Ardeur qui retombe | Le compteur grisonne d'un cran — visible, jamais spectaculaire |
| Vague nettoyée | Bandeau, bonus de rapidité qui s'égrène chiffre par chiffre |
| Niveau nettoyé | L'île se recompose, les obstacles se posent, deux secondes, sautable |
| Défaite | Ralenti, désaturation, l'écran de score monte |

**Un tour dure environ 500 ms** de restitution. L'entrée suivante est acceptée et
mise en file dès la fin de l'action, mais résolue à la fin de l'animation : un
joueur rapide ne tape jamais dans le vide, et un joueur qui martèle ne joue jamais
un tour qu'il n'a pas vu. Option **« animations rapides »** (×2) dans les réglages,
sans aucun effet sur la simulation.

---

## 5. Contrôles et interface

### 5.1 Entrées

Les trois actions sont sur **`1`, `2`, `3`** — un chiffre par action, dans l'ordre
de portée croissante :

| Touche | Action | Portée affichée quand elle est armée |
|---|---|---|
| `1` | Pas / Frapper | les 4 cases orthogonales, plus la sienne (attendre) |
| `2` | Bond | les 4 arrivées à deux cases en ligne droite |
| `3` | Aspiration | le losange de rayon 3 |

| Action | Clavier | Souris / tactile |
|---|---|---|
| Armer une action | `1`, `2`, `3` | Clic sur le bouton du HUD |
| Déplacer la visée | flèches ou `WASD` | Survol |
| Confirmer | `Entrée` ou `Espace` | Clic sur la case visée |
| Attendre | `1` puis `Entrée` sur sa case | Clic sur sa propre case |
| Annuler | `Échap` | Clic hors portée, ou re-clic sur le bouton |
| Pause | `Échap` hors visée | Bouton du HUD |

**Le Pas ne demande pas qu'on l'arme.** C'est l'action gratuite de chaque tour :
une flèche hors mode déplace directement, un clic sur une case adjacente aussi.
`1` n'existe que pour afficher sa portée à qui la cherche, et pour donner aux trois
actions la même grammaire.

#### Les flèches sur un losange

C'est le point que la révision 1 avait laissé faux. Avec la transformée du §4.3, les
quatre voisins d'une case tombent sur les quatre **diagonales** de l'écran, et les
deux voisins « du haut » sont exactement à la même hauteur : **il n'existe pas de
case visuellement en haut.** Les flèches suivent donc l'écran, par une rotation de
45° — chaque flèche prend la diagonale immédiatement à sa droite.

| Touche | Case de la grille | À l'écran |
|---|---|---|
| `↑` / `W` | `(x, y−1)` | monte vers la droite |
| `→` / `D` | `(x+1, y)` | descend vers la droite |
| `↓` / `S` | `(x, y+1)` | descend vers la gauche |
| `←` / `A` | `(x−1, y)` | monte vers la gauche |

Le joueur pense en pixels, jamais en `(x, y)`. La table de correspondance vit dans
`render/iso.ts`, avec le reste de ce qui traduit la grille en écran ; `sim/` continue
d'ignorer qu'un écran existe (§6.2).

`ZQSD` est **abandonné**. Sur un losange il n'apporte rien qu'`WASD` n'apporte, et
il coûte deux collisions : `q` et `a` désignent tous deux « gauche » selon la
disposition, et l'ancien schéma leur donnait en plus une commande.

**Le jeu est intégralement jouable au clavier seul, et intégralement jouable à la
souris seule.** Les deux pilotent **une seule sélection** : survoler une case y
déplace le curseur clavier. Deux sélections parallèles, et plus personne ne sait ce
qu'`Entrée` va déclencher.

En isométrie, le survol se calcule par la transformée inverse du §4.3, puis se
**valide contre le losange** de la case trouvée — l'arrondi seul se trompe près des
arêtes, et près des arêtes est exactement là où le joueur vise.

### 5.2 Armer, puis confirmer

Armer une action **affiche sa portée et ne consomme rien**. Le tour ne part qu'à la
confirmation, et `Échap` sort sans coût. Bond et Aspiration sont sous cooldown : un
clic malheureux qui brûle une aspiration serait une punition sans rapport avec la
faute.

**La touche arme toujours, elle ne lance jamais** — y compris quand la souris
survole déjà une case valide. Une même touche qui ferait deux choses selon l'endroit
où la souris traîne est précisément l'accident que ce paragraphe existe pour
empêcher.

**Sauf si le joueur demande le contraire.** Un réglage **« lancement rapide »**
(§5.5, désactivé par défaut) change `2` et `3` en : *si la case survolée est une
cible valide, lancer immédiatement ; sinon, armer comme d'habitude*. C'est le
*quick cast* des jeux à sorts, et comme eux, on le livre en option et pas en
défaut — il fait gagner un geste par tour à qui connaît le jeu, et coûte une
aspiration par partie à qui ne le connaît pas.

La prévisualisation du §5.4 s'affiche **au survol, avant toute confirmation**, dans
les deux modes. C'est ce qui rend le lancement rapide défendable : même en le
lançant d'une touche, le joueur a vu ce qu'il allait faire.

### 5.3 Le HUD

```
┌────────────────────────────────────────────────────────────────┐
│ NIVEAU 3   VAGUE 2/3   TOUR 41 / par 22      ARDEUR ×3   1 240 │
├────────────────────────────────────────────────────────────────┤
│                                                                │
│                        [ le plateau ]                          │
│                                                                │
├────────────────────────────────────────────────────────────────┤
│  ① PAS / FRAPPER        ② BOND ••○        ③ ASPIRATION ✓       │
└────────────────────────────────────────────────────────────────┘
```

- **L'Ardeur est l'élément le plus gros du HUD.** C'est la seule chose qui distingue
  un bon joueur d'un joueur qui survit, et un compteur discret la rendrait
  invisible.
- **Le compteur de tours affiche le par**, et passe à l'orange quand il est dépassé
  — le moment exact où les renforts commencent.
- Les cooldowns s'affichent en **pastilles** : trois points dont deux éteints se
  lisent sans compter. Le nombre reste, en petit.
- **Chaque bouton porte son chiffre** (§5.1). C'est ce qui fait passer le joueur de
  la souris au clavier sans avoir à lire un écran d'aide : il voit `③` sur le bouton
  qu'il clique, et il finit par appuyer sur `3`.
- Le bouton d'une action **armée** est enfoncé, et sa portée est allumée sur le
  plateau. Il n'y a jamais deux actions armées.

### 5.4 La prévisualisation — la fonctionnalité qui fait le jeu

En mode Aspiration, **survoler une case montre exactement ce qui va se passer** :
les gobelins concernés, leur case d'arrivée en fantôme, ceux qui resteront bloqués
en gris, et la nouvelle carte des cases menacées.

Ce n'est pas une aide facultative. Sans elle, le joueur devine — et un jeu de
placement où l'on devine n'est pas un jeu de placement. Avec elle, chaque mort est
une erreur de plan et jamais une erreur de calcul mental, la seule sorte de mort
qui donne envie de relancer.

**L'avertissement est obligatoire.** Si le résultat prévisualisé place la case du
joueur parmi les cases menacées, la cible passe au rouge barré et un bandeau
l'annonce. Le coup reste jouable — on ne bloque pas un joueur qui sait ce qu'il
fait — mais il n'est plus jouable par accident. C'est la contrepartie directe du
§3.3 : l'aspiration ne tue pas les gobelins, mais elle peut vous tuer, vous.

Techniquement, tout cela est `applyAction(structuredClone(state), action)` dont on
lit les événements sans jamais valider l'état — possible seulement parce que la
simulation est un réducteur pur sur une structure ordinaire (§1.4). Avec un ECS, il
aurait fallu réécrire la résolution de l'aspiration pour l'affichage, et cette copie
aurait dérivé.

Le même mécanisme alimente le **surlignage permanent des cases menacées** (§4.5) :
on rejoue l'étape 5 sur un clone après une action « attendre », et on marque les
cases d'arrivée.

### 5.5 Écrans

| Écran | Contenu |
|---|---|
| **Titre** | Logo, Jouer, Réglages, À propos, meilleur score |
| **Apprentissage** | Cinq panneaux au premier lancement : les trois actions ; « finir son tour à côté d'un gobelin, c'est mourir » ; **« un gobelin adjacent en début de tour, c'est un point à prendre »** ; l'Ardeur ; le par. Rejouable depuis les réglages, jamais imposé deux fois. |
| **Jeu** | Le plateau et le HUD |
| **Interlude** | Bandeau de vague / de niveau, deux secondes, sautable |
| **Pause** | Reprendre, Réglages, Abandonner |
| **Fin** | Score, niveau, vague, tours, gobelins tués, meilleure Ardeur, record ; `Espace` relance |
| **Réglages** | Langue (FR/EN), volume musique, volume effets, secousse d'écran, animations rapides, transparence des obstacles, **lancement rapide** (§5.2, désactivé par défaut) |
| **À propos** | Crédits, dont Pixel Frog pour Tiny Swords |

Langues : **FR et EN**, mêmes clés, test de parité comme dans InkPoint.
Persistance : `localStorage` — meilleur score, réglages, apprentissage déjà vu.
Aucun compte, aucun réseau.

**Le plateau étant presque carré à l'écran** (1 152 × 576 plus la falaise et les
marges), le jeu tient aussi bien en paysage qu'en portrait et n'a pas besoin de la
rotation forcée d'InkPoint. Le HUD se réagence : barre en bas en portrait, panneau
latéral en paysage.

---

## 6. Architecture

### 6.1 Structure du dépôt

Calquée sur InkPoint, back en moins.

```
Dorok/
├─ package.json          racine, npm workspaces — sert aussi de racine de
│                        résolution à sim/, qui n'a pas de package.json
├─ biome.json            lint + format, une seule config pour tout
├─ sim/                  LA SIMULATION — pure, testable, sans DOM ni Pixi
│  ├─ state.ts           le type GameState et son constructeur
│  ├─ apply.ts           applyAction(state, action) → { state, events }
│  ├─ rules/
│  │  ├─ step.ts         le Pas et l'attaque au contact
│  │  ├─ leap.ts         le Bond
│  │  ├─ vortex.ts       l'Aspiration (placement seul)
│  │  ├─ shockwave.ts    l'onde de choc
│  │  ├─ enemies.ts      le déplacement des gobelins
│  │  ├─ waves.ts        vagues, niveaux, par, renforts, éclosion
│  │  └─ scoring.ts      l'Ardeur et le score
│  ├─ data/
│  │  ├─ arenas.ts       les 8+ dispositions d'obstacles
│  │  ├─ enemies.ts      le type de gobelin (un seul en v1)
│  │  └─ difficulty.ts   vagues, effectifs, par, cadence des renforts
│  ├─ grid.ts            distance, voisins, bornes, occupation
│  ├─ rng.ts             mulberry32, repris tel quel d'InkPoint
│  ├─ events.ts          le type SimEvent
│  ├─ replay/            enregistrement et rejeu d'une partie (§10.7)
│  ├─ scripts/
│  │  ├─ gen-version.ts  calcule l'empreinte des règles (§10.7)
│  │  └─ gen-golden.ts   produit la partie de référence du §7
│  └─ version.generated.ts  l'empreinte, committée, vérifiée en CI
├─ assets/tiny-swords/   LE PACK COMPLET (§11) — source, jamais servi
├─ front/
│  ├─ src/
│  │  ├─ main.ts
│  │  ├─ app/            états d'écran, entrées, file d'actions, stockage
│  │  ├─ render/
│  │  │  ├─ iso.ts       case ↔ écran, tri en profondeur, test du losange
│  │  │  ├─ board.ts     sol pré-cuit, grille, surlignages
│  │  │  ├─ actors.ts    sprites, animations, occlusion
│  │  │  ├─ timeline.ts  événements de simulation → chronologie d'animation
│  │  │  └─ fx.ts        poussière, explosions, secousse, hitstop
│  │  ├─ ui/             écrans DOM sur Tailwind, par-dessus le canvas
│  │  ├─ audio/          moteur WebAudio + sons
│  │  └─ i18n/           fr.json, en.json
│  └─ public/assets/     ground.png (pré-cuit) + les PNG Tiny Swords retenus
├─ tools/bake-ground.mjs le script qui produit ground.png (§4.2)
└─ deploy/               Dockerfile, nginx.conf, compose.yaml, dokploy/
```

Alias `@/*` → `front/src/*` et `@sim/*` → `sim/*`, déclarés dans
`front/vite.config.ts` et `front/tsconfig.json`, exactement comme InkPoint.

### 6.2 La frontière dure

**`sim/` ne connaît rien du monde extérieur.** Pas de Pixi, pas de DOM, pas de
`Math.random()`, pas d'horloge, pas de `Date`, **et pas une seule coordonnée
écran** — l'isométrie est une affaire de rendu, la simulation ne connaît que
`(x, y)` sur une grille. Toute la variabilité passe par `rng.ts`, un mulberry32 à
graine.

Cette contrainte achète trois choses :

1. **La prévisualisation** (§5.4), qui est la fonctionnalité centrale de l'UI.
2. **Le rejeu.** Une partie s'enregistre en `{ v, rules, seed, actions[] }` —
   quelques dizaines d'entiers plus l'empreinte des règles (§10.7). Le rejeu
   recalcule l'état et le score, ce qui permettra à un serveur (v2) de **revalider**
   un score au lieu de croire le client. Pour un jeu au tour par tour le coût est
   quasi nul : contrairement à InkPoint, il n'y a ni flottants, ni pas de temps fixe,
   ni divergence possible entre moteurs JavaScript — tout est entier.
3. **Des tests de règles sans harnais.** Construire un état, appliquer une action,
   vérifier le résultat. Pas de canvas, pas de navigateur.

Une règle Biome interdit tout import de `pixi.js` ou d'API DOM depuis `sim/`, et un
`purity.test.ts` interdit `Math.random` et `Date.now` — repris d'InkPoint.

### 6.3 Le rendu suit, il ne décide pas

`applyAction` renvoie un état **et une liste d'événements** :

```ts
type SimEvent =
  | { t: 'player-move';   from: Cell; to: Cell; kind: 'step' | 'leap' | 'wait' }
  | { t: 'strike';        target: Cell }
  | { t: 'enemy-die';     id: number; at: Cell }
  | { t: 'shockwave';     at: Cell; pushed: { id: number; from: Cell; to: Cell }[]
                        ; blocked: number[] }
  | { t: 'vortex';        target: Cell }
  | { t: 'enemy-pull';    id: number; from: Cell; to: Cell }
  | { t: 'pull-blocked';  id: number; at: Cell }
  | { t: 'enemy-move';    id: number; from: Cell; to: Cell }
  | { t: 'ember';         id: number; at: Cell; reason: 'wave' | 'reinforcement' }
  | { t: 'no-spawn-room'; wanted: number }
  | { t: 'hatch';         id: number; at: Cell }
  | { t: 'ardeur';        from: number; to: number }
  | { t: 'score';         amount: number; at: Cell | null; reason: ScoreReason }
  | { t: 'wave-clear';    wave: number; turnsUsed: number; par: number }
  | { t: 'level-clear';   level: number }
  | { t: 'defeat';        at: Cell }
```

Le rendu transforme cette liste en **chronologie d'animation** : chaque type
d'événement a une durée et un décalage, et la restitution se joue en temps réel
pendant que l'état est déjà à sa valeur finale. Le rendu ne lit jamais l'état en
cours de route, ne l'écrit jamais, et n'a aucun droit de décider quoi que ce soit —
une mort qui n'existe pas dans les événements ne peut pas s'afficher.

Corollaire pratique : le jeu reste **entièrement jouable sans rendu**, ce dont les
tests de rejeu se servent.

`pull-blocked`, `no-spawn-room` et la liste `blocked` de l'onde de choc existent
pour la même raison : ce sont des non-événements, et sans eux le rendu ne peut pas
montrer qu'un gobelin **n'a pas** bougé — or c'est précisément l'information dont
le joueur a besoin pour comprendre pourquoi son aspiration n'a rien donné.

### 6.4 État du jeu

```ts
interface GameState {
  seed: number
  level: number
  wave: number
  turn: number                   // depuis le début de la partie
  turnInWave: number
  par: number
  score: number
  ardeur: number                 // 0..9
  arena: number                  // index dans data/arenas
  obstacles: readonly Cell[]     // figé pour le niveau
  player: Cell
  cooldowns: { leap: number; vortex: number }
  enemies: Enemy[]               // trié par id croissant, invariant
  embers: Ember[]
  nextId: number
  rngState: number               // la graine avance avec l'état — clonable
  over: boolean
  stats: { kills: number; bestArdeur: number; reinforcements: number }
}

interface Enemy { id: number; kind: EnemyKind; cell: Cell; bias: 0 | 1 }
```

`rngState` **dans l'état** et non dans un objet à part : c'est ce qui rend
`structuredClone(state)` suffisant pour une prévisualisation exacte, y compris pour
une action qui consomme du hasard.

### 6.5 Pile technique

| Couche | Choix | Pourquoi |
|---|---|---|
| Build | Vite 6 | Identique à InkPoint |
| Langage | TypeScript strict, `noUncheckedIndexedAccess` | Identique à InkPoint |
| Rendu | PixiJS v8 (WebGL) | Identique à InkPoint ; l'iso est du tri de sprites, pas un moteur |
| UI | DOM + Tailwind v4 par-dessus le canvas | Identique à InkPoint |
| Audio | WebAudio, moteur repris d'InkPoint | — |
| Lint / format | Biome 2.4 | Identique à InkPoint |
| Tests | Vitest | Identique à InkPoint |
| Simulation | TypeScript pur, aucune dépendance | Voir §1.4 |

**Pas de bitECS, pas de moteur de jeu iso, pas de React.** L'isométrie tient en une
transformée affine et un `sort()` ; importer un moteur pour ça coûterait plus qu'il
ne rapporte, et l'occlusion du §4.4 se code de toute façon à la main.

### 6.6 Chargement des sprites

Pas d'outil d'atlas en v1. Chaque planche Tiny Swords est une grille régulière de
192 × 192, donc un manifeste suffit :

```ts
// front/src/render/assets.ts
export const SHEETS = {
  goblin: {
    url: '/assets/goblins/Torch_Red.png',
    frame: [192, 192], grid: [7, 5],
    anims: { idle: { frames: [0, 6],  fps: 8 },
             run:  { frames: [7, 12], fps: 10 } },
  },
  // …
} as const
```

`Assets.load` charge les PNG, un utilitaire découpe les `Texture` par rectangle. Si
le nombre de planches devient un problème au chargement, on ajoutera une étape de
build qui produit un atlas — pas avant d'avoir mesuré.

---

## 7. Tests

| Niveau | Objet | Outil |
|---|---|---|
| **Règles** | Chaque règle du §3 : Pas bloqué, attaque au contact sans déplacement, Bond au-dessus d'un gobelin, ordre de traction de l'aspiration, aspiration bloquée qui ne tue pas, onde de choc et ses blocages, décrément des cooldowns, Ardeur qui monte et redescend, par et renforts, passage de vague et de niveau | Vitest, `sim/` seul |
| **Le tableau du §3.9** | Un test par ligne, formulé exactement comme le tableau | Vitest |
| **Invariants** | Deux gobelins ne partagent jamais une case ; la liste reste triée par id ; le joueur n'est jamais sur un obstacle ; aucune braise sur une case occupée ; l'Ardeur reste dans [0, 9] | Tests sur états générés |
| **Impossibilité de l'auto-poussée** | Exhaustif sur les 81 cases × 4 directions : aucune poussée n'atteint le joueur (§3.5) | Vitest |
| **Arènes** | Les 4 contraintes du §3.1 sur toutes les dispositions | Vitest |
| **Pureté** | Aucun `Math.random`, `Date`, `pixi.js`, API DOM **ni coordonnée écran** dans `sim/` | `purity.test.ts` + règle Biome |
| **Isométrie** | `screenToCell(cellToScreen(c)) === c` pour les 81 cases ; le test du losange départage correctement les arêtes | Vitest |
| **Rejeu** | Une partie de référence rejouée produit exactement le même score et le même état final | `golden.json` versionné |
| **Empreinte des règles** | Un replay dont `rules` ne correspond pas est **refusé**, pas rejoué (§10.7) ; `sim/version.generated.ts` régénéré ne produit aucun diff | Vitest + `git diff --exit-code` en CI |
| **i18n** | `fr.json` et `en.json` ont exactement les mêmes clés | `parity.test.ts` |

**Un test de non-régression de conception** mérite d'exister : rejouer une partie
scriptée et vérifier que le niveau atteint et le nombre de renforts déclenchés
restent dans une fourchette. Il ne teste pas une exactitude — il alerte quand un
réglage de `difficulty.ts` casse silencieusement l'équilibre, ce que le §3.10 a
montré être très facile à faire.

CI GitHub Actions, un seul workflow : `gen-version` → `git diff --exit-code
sim/version.generated.ts` → `biome check` → `tsc --noEmit` → `vitest run` →
`vite build`. L'empreinte passe **en premier** : c'est la vérification la moins
chère et celle qui signale la faute la plus facile à commettre (§10.7).

---

## 8. Déploiement

Repris d'InkPoint, simplifié : **ni back ni base** en v1.

- `deploy/Dockerfile` — build Node 22 alpine multi-étapes, sortie servie par
  `nginx:alpine`.
- `deploy/nginx.conf` — repris tel quel : `charset utf-8`, gzip, cache long sur
  `/assets/`, `no-cache` sur `index.html`, `try_files … =404` (le jeu n'a aucune
  route côté client, le repli SPA répondrait 200 à n'importe quelle URL),
  `404.html` en `internal`.
- `deploy/compose.yaml` — un seul service `front`, labels Traefik, réseau `proxy`
  externe.
- `deploy/dokploy/docker-compose.dokploy.yml` — même chose pour Dokploy.
- Domaine proposé : **`dorok.qwetle.fr`**, dans la continuité d'`inkpoint.qwetle.fr`.

Aucune variable `VITE_*` n'est nécessaire en v1 — donc aucun des pièges documentés
dans le Dockerfile d'InkPoint. Ils reviendront avec la v2 ; le commentaire d'InkPoint
sur le défaut d'`ARG` vide devra alors être recopié tel quel, il a été payé cher.

Husky + commitlint, Conventional Commits, comme les deux autres projets.

---

## 9. Découpage en lots

Chaque lot est jouable ou vérifiable à la fin. Aucun ne dépend d'un lot ultérieur.

| # | Lot | Contenu | Fin quand |
|---|---|---|---|
| 1 | **Squelette** | Workspaces, Biome, Vitest, Vite, tsconfig, CI, coquille Pixi, pack Tiny Swords versionné (§11), `gen-version` et son garde-fou de CI (§10.7) | `npm run build` et la CI passent au vert |
| 2 | **Les règles** | `sim/` complet : état, Pas/Frapper, Bond, Aspiration, onde de choc, gobelins, braises, Ardeur, score, vagues, niveaux, par, renforts — plus l'enregistrement / rejeu versionné et tous les tests du §7 | Une partie complète se joue en console, sans rendu |
| 3 | **L'isométrie** | `iso.ts`, `bake-ground.mjs`, sol, falaise, eau, grille, obstacles, échelle entière, test du losange | Le plateau s'affiche, net, aux deux échelles, et le clic tombe sur la bonne case |
| 4 | **Les acteurs** | Sprites, animations, tri en profondeur, occlusion, chronologie d'événements, jeu au clavier | **Le jeu est jouable de bout en bout** |
| 5 | **La visée** | Armement par `1`/`2`/`3`, portées, flèches en rotation de 45°, prévisualisation, avertissement d'auto-mise-en-danger, cases menacées, cible dorée, souris et tactile, option de lancement rapide | On joue sans jamais avoir à deviner |
| 6 | **Le juice** | Frappe, onde de choc, hitstop, secousse, poussière, Ardeur, bandeaux de vague et de niveau | Une série de trois meurtres fait plaisir |
| 7 | **L'habillage** | Titre, pause, fin, réglages, à propos, HUD Tiny Swords, i18n, apprentissage en cinq panneaux, textes « Dorok = le héros » (§10.3) | Le jeu est complet |
| 8 | **Le son** | Moteur audio, sons de frappe, d'onde, d'éclosion, montée d'Ardeur, ambiance | — |
| 9 | **La mise en ligne** | Dockerfile, nginx, compose, Dokploy, favicons, métadonnées de partage, **vérification de la licence Tiny Swords** (§11) | `dorok.qwetle.fr` répond |
| 10 | **Le réglage** | Playtest, ajustement de `difficulty.ts`, du par, de la cadence des renforts, des cooldowns, des portées | Une partie moyenne dure 3 à 5 minutes et atteint le niveau 4 ou 5 |

Le lot 10 n'est pas une finition, c'est le lot le plus important. Le §3.10 a montré
qu'un écart de réglage sur le par fait passer le jeu d'une promenade sans fin à un
mur infranchissable au premier niveau. Les valeurs de cette spec sont des
hypothèses ; c'est là qu'elles deviennent des décisions.

---

## 10. Décisions

Les sept questions laissées ouvertes par la révision 2 ont été tranchées le
2026-08-24. Elles sont consignées ici avec leur raison ; les sections normatives
correspondantes ont été mises à jour.

### 10.1 L'onde de choc reste centrée sur le mort — **inchangée**

Les trois variantes proposées (onde partant du joueur, portée 2, frappe qui fait
avancer) sont **écartées**. Le §3.5 s'applique tel qu'il est écrit : les quatre
voisins du mort sont repoussés en s'éloignant de lui, et **aucune poussée ne peut
atteindre le joueur**.

C'est le seul des trois réglages qui ait été mesuré (§3.10) : niveau 5 de médiane,
mortalité de 100 %, score médian de 3 102. Les deux premières variantes changeaient
l'équilibre — « l'onde part de vous » désamorce en particulier la règle « deux
gobelins adjacents = mort », qui est le cœur de la difficulté. La troisième cassait
le §3.3 (« le joueur ne se déplace pas quand il frappe »), dont dépend la simplicité
du calcul de survie.

### 10.2 Un gobelin poussé contre un obstacle ne meurt toujours pas

Confirmé. L'aspiration reste purement positionnelle. **C'est la première manette à
tourner au lot 10** si le jeu manque de récompense — mais on ne la touche pas avant
d'avoir joué.

### 10.3 « Dorok » est **le héros**

Le guerrier bleu que vous incarnez s'appelle Dorok. Conséquences, limitées aux
textes :

| Écran | Ton |
|---|---|
| Titre | `DOROK` — « Une lame, un vortex, aucune issue. » |
| Apprentissage | Formulé à la troisième personne : « Dorok ne frappe qu'au contact. » |
| Fin | « Dorok est tombé au niveau 5. » |

Un héros dont chaque partie se termine par une mort est un choix assumé : le jeu n'a
pas de condition de victoire (§3.8), et les textes ne doivent pas en promettre une.
Les clés i18n de ces textes vivent dans `fr.json` / `en.json` comme les autres ; le
nom propre ne se traduit pas.

### 10.4 Le joueur est un **Warrior bleu**

Confirmé (§4.6). Le Monk aurait mieux collé à l'aspiration, mais l'action principale
est la frappe au contact et le Warrior est le seul à avoir `Attack1` / `Attack2`.

### 10.5 Le cadre du plateau est de l'**eau animée**

Confirmé (§4.6) : `Terrain/Water/Water.png` et les 8 images de `Foam/Foam.png`.
L'eau lit mieux la limite « on ne sort pas » qu'un vide sombre.

### 10.6 La durée de partie se règle au lot 10

204 tours de médiane est la borne haute de ce qu'on visait. Si le playtest confirme
cinq à sept minutes, **réduire d'abord les effectifs de vague, jamais le par** : le
§3.10 montre que le par est ce qui fait exister le jeu.

### 10.7 Le format d'enregistrement est **versionné dès la v1**

Une partie enregistrée porte un numéro de format et une **empreinte des règles** :

```ts
interface Replay {
  v: 1                  // version du format lui-même
  rules: string         // empreinte de sim/, générée
  seed: number
  actions: number[]
}
```

Le mécanisme est repris tel quel d'InkPoint :

- `sim/scripts/gen-version.ts` calcule une empreinte du contenu de `sim/` et écrit
  `sim/version.generated.ts`, **committé** ;
- la CI régénère puis fait `git diff --exit-code sim/version.generated.ts` — si
  quelqu'un modifie une règle sans régénérer, la CI échoue ;
- le rejeu refuse un replay dont l'empreinte diffère, au lieu de le rejouer
  silencieusement sous d'autres règles et d'annoncer un autre score.

Dix lignes payées maintenant plutôt que le jour où le leaderboard v2 arrive — et le
lot 10 va justement changer `difficulty.ts`, donc le cas se produira dès cette
version.

### 10.8 Les contrôles passent à « chiffre puis case »

Ajouté le 2026-08-24, après coup : la révision 2 avait gardé le schéma d'entrées de
la révision 1 — `ZQSD` pour se déplacer, `E` et `A` pour ouvrir un mode — alors
qu'elle venait de faire passer le plateau en isométrie. Sur un losange, ce schéma ne
tient pas : les quatre voisins d'une case tombent sur les quatre **diagonales** de
l'écran, et les deux voisins « du haut » sont à la même hauteur, donc « haut » ne
désigne aucune direction de jeu.

Le §5.1 est réécrit : **`1`, `2`, `3` arment une action et allument sa portée ; une
case la confirme.** Les flèches et `WASD` suivent l'écran par une rotation de 45°,
`ZQSD` est abandonné.

Deux points valent d'être notés parce qu'ils étaient tentants et ont été écartés :

- **La touche ne lance pas, même quand la souris survole une case valide.** Ce
  serait une touche qui fait deux choses selon où la souris traîne, c'est-à-dire
  exactement l'accident que le §5.2 existe pour empêcher. Le comportement est
  disponible en option — « lancement rapide », désactivé par défaut.
- **Le Pas ne demande pas qu'on l'arme.** C'est l'action gratuite de chaque tour ;
  lui imposer deux gestes la punirait sans raison. `1` n'existe que pour afficher sa
  portée et pour donner aux trois actions la même grammaire.

**Aucun impact sur `sim/`.** Une `Action` porte une case et non une direction, ce
que le §6.2 imposait déjà : la simulation ignore et doit ignorer par quelle touche
la case a été désignée.

---

## 11. Les assets

**Le pack Tiny Swords est versionné en entier dans le dépôt**, à la racine, dans
`assets/tiny-swords/` : 741 PNG, 13 Mo. Aucun aller-retour vers un dossier de
téléchargement quand une envie de sprite arrive en cours d'implémentation.

**Ce n'est pas le répertoire que le jeu sert.** Vite ne copie que `front/public/`
dans le build : n'y sont recopiés que les fichiers effectivement retenus par le
§4.6, soit environ 220 Ko. L'image Docker et le téléchargement du joueur ne portent
donc pas les 13 Mo.

```
assets/tiny-swords/        le pack complet, versionné, source de vérité
   └─ …741 PNG…            jamais servi tel quel

front/public/assets/       ce que le jeu charge — ~220 Ko
   ├─ ground.png           produit par tools/bake-ground.mjs
   ├─ goblins/Torch_Red.png
   ├─ units/Warrior_{Idle,Run,Attack1,Attack2}.png
   ├─ terrain/{Water,Foam}.png
   ├─ obstacles/{Rock1..4,Bushe1..4}.png
   ├─ fx/{Explosions,Dust_01,Dust_02}.png
   └─ ui/…
```

`tools/bake-ground.mjs` lit `assets/tiny-swords/Terrain/Ground/Tilemap_Flat.png` —
la source, pas la copie servie.

**Pas de MinIO en v1.** Gachapon s'en sert parce qu'il a un back Fastify et des
médias téléversés par les utilisateurs ; Dorok v1 n'a ni back ni réseau (§5.5), et
220 Ko de PNG statiques. Un stockage externe ajouterait une origine à configurer, du
CORS, une dépendance pour la CI et le dev local, et casserait le fonctionnement hors
ligne — pour rien.

**Licence.** Vérifier les termes de Tiny Swords (Pixel Frog) avant la mise en ligne,
et créditer l'auteur sur l'écran « À propos » (§4.1). C'est une tâche du lot 9, pas
une formalité : versionner 13 Mo du pack dans un dépôt suppose que la licence
l'autorise.
