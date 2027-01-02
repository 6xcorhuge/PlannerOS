# Musculation dans PlannerOS : cadrage

Validé le 1er janvier 2027. En cas d’écart, le code a raison.

## Besoin
Faire toute sa musculation (types `street` et `gym`) dans l'app, sans Hevy : créer ses routines, les placer dans sa semaine, faire sa séance, suivre sa progression. Les autres sports ne changent pas.

## L'onglet Sport
Bulle en bas au milieu, comme l'Agenda :
- **Calendrier** : la page actuelle, inchangée.
- **Entraînement** : la séance du jour. « Commencer » lance la routine prévue ; « Entraînement libre » démarre une séance qui n'était pas prévue.
- **Carnet d'entraînement**, 4 sous-onglets :
  - **Statistiques** : répartition musculaire et progression par exercice.
  - **Routines** : les créer et les modifier.
  - **Exercices** : toute la liste, favoris, exercices sur mesure.
  - **Mesures** : 17 mesures du corps, avec courbe et historique (détail plus bas).

**Le bouton + reste sur toutes les pages** : un appui long dessus ouvre la molette des onglets, seul moyen de changer d'onglet quand la barre d'onglets est masquée. Sur Entraînement il lance un entraînement libre ; sur Statistiques et Calendrier il ajoute une activité, comme aujourd'hui.

La bulle est là même sans Hevy ni Garmin relié (aujourd'hui l'onglet se réduit alors à deux cartes de connexion). Une page ou un sous-onglet n'apparaît que lorsqu'il sert à quelque chose.

## Les étapes
1. **Carnet : Routines et Exercices** (détaillé ici). La bulle montre Calendrier et Carnet.
2. Routine associée à un jour du planning.
3. **Entraînement** : séance prévue, séance libre, séance en direct. La page arrive dans la bulle.
4. **Carnet : Statistiques et Mesures**. Mesures ne dépend pas des séances, mais la médaille des tractions et des dips a besoin du poids : Mesures passe donc avant l'étape 3 (proposé).

Chaque étape est utilisable seule et se valide avant la suivante.

## Étape 1 : parcours
- **Carnet › Routines**
  - Vide : un seul bouton, « Créer une routine ».
  - [tap +] → ⤷ nouvelle routine.
  - [tap routine] → ⤷ Ma routine.
  - [glisser ←] → supprimer, puis « Annuler ».
  - [appui long] → barre d'actions : Dupliquer · Partager · Supprimer.
- **Carnet › Exercices**
  - Recherche, filtres Favoris et par muscle.
  - [tap étoile] → favori ou non.
  - [tap +] → ⤷ créer un exercice : nom, zone principale, zones secondaires (facultatif, plusieurs possibles, sans la zone principale ; un tiers de point chacune), et « répétitions » ou « temps ». Rangée des zones secondaires cachée si « Corps entier ». « Corps entier » compte un tiers de point dans chaque zone.
- **Ma routine** (grande feuille)
  - Nom modifiable sur place ; total d'exercices et de séries.
  - [tap « Ajouter des exercices »] → ⤷ catalogue.
  - [tap exercice] → ⤷ Séries et récup.
  - [glisser la poignée] → réordonner. [tap poignée] → monter ou descendre.
  - [glisser ←] → retirer l'exercice, puis « Annuler ».
  - [tap ⋯] → les mêmes actions que l'appui long.
  - [tap Enregistrer] → enregistre. Fermer avec des changements non enregistrés → question « Garder / Abandonner ».
- **Catalogue**
  - Recherche sans accents, par nom et par ancien nom ; filtres Favoris et par muscle ; plusieurs choix à la fois.
  - Rien trouvé → ⤷ « Créer … », avec le nom déjà rempli.
- **Séries et récup** (petite feuille)
  - Départ : 3 séries, 2 min. Séries de 1 à 10 ; récup de 0 à 10 min, par 15 s.
  - « Exercice suivant », « Appliquer à tous les exercices », corbeille pour retirer.
- **Partager** : lien `#routine=…`, comme pour les tâches. L'ami voit un aperçu, puis ajoute sa copie. Lien illisible → message court.

## Planning et routines : parcours (étape 2)
On garde la feuille « Planning d'entraînement » telle qu'elle est : jours, puis type de séance de chaque jour.
- [tap un jour] → la bulle s'ouvre avec les types de séance, comme aujourd'hui.
- [tap Salle ou Street workout] → le type s'allume dans la couleur de l'app. La bulle reste ouverte et **mes routines apparaissent juste en dessous** (aujourd'hui elle se ferme).
- [tap une routine] → elle s'allume dans la couleur complémentaire de celle de l'app, avec une coche. [retap] → plus de routine pour ce jour.
- [tap +] → ⤷ créer une routine, puis retour ici avec elle choisie. Aucune routine : seul ce bouton s'affiche.
- Bulle fermée : jour, type, puis nom de la routine dans cette couleur.
- Changer pour un autre sport retire la routine du jour ; passer de Salle à Street workout la garde.
- **Dans le Calendrier**, la séance prévue s'affiche comme dans le planning (choix de l'utilisateur) : icône et type dans la couleur de l'app, puis, juste à côté sur la même ligne, le nom de la routine dans une pastille de la couleur complémentaire. Un nom trop long est coupé, jamais le type. Sans routine, rien ne change.
- **Séance déplacée** : sa routine la suit (validé par l'utilisateur).
- **Couleur** : la complémentaire de la couleur choisie dans les réglages (choix de l'utilisateur), calculée, donc elle suit tout changement. Le texte est éclairci ou foncé juste assez pour rester lisible dans les deux thèmes (`inkOn` de `lib/contrast.ts`). Couleur d'app grise, blanche ou noire : pas de complémentaire, on garde la même teinte en plus clair ou plus foncé.
- Routine supprimée : le jour garde son type, sans routine. « Annuler » remet les deux.
- **Séance à venir, touchée dans le Calendrier** (demande de l'utilisateur) → ⤷ tout le détail : date, nom, total ; puis chaque exercice avec séries et récup. Pas de « dernière fois » : une seule valeur n'est pas indicative quand il y a plusieurs séries (choix de l'utilisateur) ; l'historique est dans la fiche de l'exercice.
  - Boutons : « Planifier » (comme aujourd'hui) ; « Commencer » le jour même, à partir de l'étape 3.
  - Séance manquée : même détail, avec « Replanifier ».
  - Sans routine : « Choisir une routine » et « Planifier ». Autres sports : comme aujourd'hui.
  - [tap un exercice] → ⤷ sa fiche, à partir de l'étape 4.
- **Données** : un élément par jour de semaine, `jour:<0-6>`, avec l'identifiant de la routine. `SportPlan` ne change pas, donc un appareil pas à jour garde son planning.
- **Onglet Agenda** (choix de l'utilisateur) : la tâche garde son titre, la routine n'est pas affichée dans la journée. [tap la tâche] → la fiche montre la routine, [tap] → ⤷ détail de la séance, et « Commencer la séance » à la place de l'actuel « Ouvrir Hevy ». Séance passée : « Voir performances », comme aujourd'hui.
- **Calendrier du Sport** : le nom de la routine reste affiché, même si une tâche d'agenda est liée (confirmé par l'utilisateur).
- **Autres sports** : même principe plus tard (course, vélo, natation…), livré après la musculation (validé par l'utilisateur). Une routine porte déjà son sport ; il faudra un formulaire propre (distance, durée, allure). D'ici là, ces types ne proposent pas de routine.

## Séance en direct : parcours (étape 3)
Modèle : la vidéo de l'utilisateur, dans le style de l'app. Les 9 fonctions de base et l'effort ressenti sont validés.
- **Page Entraînement** : séance du jour → [Commencer]. [Entraînement libre] → la même page de séance, sans exercice, avec « Ajouter un exercice ».
- **Séance** (plein écran, sans la bulle)
  - En haut : réduire, nom, Terminer ; durée, volume, séries faites ; barre d'avancement.
  - Une carte par exercice, sur une seule page : image, nom, repos, puis un tableau Série · Avant · kg · Réps · RPE · coche.
  - **Valeurs en gris** : celles de la dernière séance de cet exercice. Le poids tapé à une série se propose aux suivantes. Première fois : case vide.
  - [tap coche] → la série passe en vert avec les valeurs affichées, et le repos démarre. [retap] → annule. Sans répétitions, la coche ouvre la case à remplir.
  - **Poids** : au-dessus de zéro, c'est la charge ou le lest ; en dessous de zéro, c'est une assistance. Pas de réglage à part (choix de l'utilisateur).
  - **Clavier de l'app** : gros chiffres, virgule, effacer, case suivante ; + et − avancent de 2,5 kg ou d'une répétition ; « +/− Assistance » change le signe, pour le poids seulement.
  - **Effort ressenti (RPE)** : facultatif, de 6 à 10 par demi-point, avec une phrase (« Il te restait 2 répétitions »).
  - **Repos** en bas : temps restant, − 15, + 15, Passer. Il continue si on quitte l'écran : on garde l'heure de fin, pas un compteur. Il ne sonne pas si l'iPhone est verrouillé ; l'écran reste donc allumé pendant la séance, quand l'iPhone le permet.
  - [tap repos d'un exercice] → ⤷ changer sa durée. [⋯] → monter, descendre, retirer. [glisser une série ←] → supprimer, puis « Annuler ».
  - « Ajouter une série » sous chaque exercice ; « Ajouter un exercice » et « Abandonner » en bas de page.
  - **Exercice au temps** (gainage…) : une case Temps remplace les répétitions, et le bouton de droite devient lecture. [tap] → le chrono part ; [retap] → il s'arrête, note le temps, coche la série et lance le repos. [tap la case Temps] → saisie à la main. Le catalogue dit en coulisses lesquels le sont (13, validés par l'utilisateur : 8 au temps seul, 5 avec charge et temps, qui gardent aussi la case kg ; liste dans l'audit) ; un exercice sur mesure le demande à sa création.
- **Réduite** : une barre au-dessus de la bulle, dans tout l'onglet Sport, avec durée, repos et « Reprendre ».
- **Terminer** → ⤷ « Terminer la séance ? » : temps, volume, séries ; nombre de séries non cochées et d'exercices non faits (aucune série cochée), cachés s'ils sont à zéro ; liste des exercices effectués avec leurs séries. Pas de « progrès » (« + 5 kg ») : notion à revoir (choix de l'utilisateur). « Enregistrer la séance » ou « Continuer ». Seules les séries cochées sont gardées. Aucune série cochée → proposer d'abandonner. **Abandonner** → confirmation.
- **App fermée en pleine séance** : tout est enregistré au fur et à mesure ; on la retrouve réduite.
- **Volume** (choix de l'utilisateur, remplace toute règle précédente) : kilos notés × répétitions, séries cochées seulement. Le poids du corps n'entre pas dans ce volume affiché, seulement dans le calcul de la médaille (confirmé par l'utilisateur).
  - Sans kilos, ou avec une assistance : volume de 0, jamais négatif. Exercices au temps : pas de volume.
  - Haltères et exercices d'un seul côté : on note le poids d'un haltère et les répétitions d'un côté ; l'app ne double rien (validé par l'utilisateur). Dit une fois, dans la case kg.
  - Sans kilos, on écrit les répétitions au poids du corps (choix de l'utilisateur) : « 8 × PDC » pour une série, « 108 × PDC » pour une séance entière sans kilos, à la place de « 0 kg ». Exercices au temps : leur temps.
- **Séance oubliée** (validé par l'utilisateur) : après 3 h sans série cochée, l'app demande à l'ouverture « Ta séance est encore ouverte » → « Terminer » à l'heure de la dernière série, ou « Continuer ». Aucune série cochée → « Abandonner » à la place de « Terminer ».
- **Séance passée** (demande de l'utilisateur, parcours proposé)
  - Calendrier, [tap +] → « Ajouter une activité », comme aujourd'hui. Pour Salle ou Street workout, le choix d'une routine ou « Séance libre » s'ajoute ; jour, début, fin.
  - [Noter les séries] → ⤷ la même page qu'une séance en direct, sans chrono ni repos, avec les valeurs de la séance d'avant cette date en gris. « Tout cocher » accepte ces valeurs d'un coup. [Enregistrer].
  - [Ajouter sans les séries] → une activité simple, comme aujourd'hui.
  - Séance prévue mais manquée, touchée dans le Calendrier → « Je l'ai faite » ouvre la même page, routine et jour déjà remplis.
  - Une séance dans le futur est refusée, comme aujourd'hui.
- **Corriger une séance faite** (validé par l'utilisateur) : [⋯] dans la séance faite → barre d'actions.
  - « Modifier » → la même page que pour une séance passée, remplie. Médailles, courbes et records sont recalculés, aussi pour les séances suivantes.
  - « Supprimer » → s'applique, puis « Annuler ». La tâche d'agenda liée se décoche.
  - « En faire une routine » (validé par l'utilisateur), pour une séance libre seulement → ⤷ nouvelle routine, avec ses exercices, son nombre de séries et ses repos ; nom à donner. La séance faite ne change pas.
- **Lien avec la routine** (choix de l'utilisateur) : ajouter, remplacer ou retirer un exercice pendant la séance en fait une séance libre, détachée de la routine. La routine enregistrée ne change jamais.
  - Gardent le lien (validé par l'utilisateur) : changer les séries, les kilos, le repos ou l'ordre, ou ne pas finir un exercice.
  - Le lien se calcule sur les exercices présents : annuler le changement le rétablit.
  - Le jour prévu au planning compte quand même comme fait (validé par l'utilisateur).
- **Écartés** : séries d'échauffement, notes, calculateur de disques, minuteur et chronomètre libres, dessin des muscles, consignes, page de réglages, capteur, calculatrice d'échauffement.
- **Risque** : une séance faite avec la montre arrive aussi de Garmin ; les deux doivent se fondre en une seule, comme aujourd'hui avec Hevy.

## Statistiques : parcours (étape 4, musculation)
- **Carnet › Statistiques**
  - Carte « Répartition musculaire », avec la toile en petit. [tap] → ⤷ détail.
  - « Par exercice » : les favoris d'abord, puis tous les exercices qui ont des données, du plus récent au plus ancien. Un favori jamais fait est là, sans chiffre.
  - Ligne : image, nom, meilleure série de la dernière séance, petite courbe. [tap] → ⤷ fiche de l'exercice (4.4 et 4.5 de la maquette). Pas d'écart « + 5 kg ».
  - Vide : une phrase et un bouton vers Entraînement.
- **Fiche d'un exercice** (grande feuille), deux onglets. Aussi ouverte depuis Carnet › Exercices.
  - **Statistiques** : 3 mois · Année · Total ; valeur et date du point touché ; courbe qui va toujours jusqu'au mois en cours, même sans séance ce mois-ci ; choix de la mesure (poids max, volume, réps max, réps par séance ; temps pour le gainage) ; records avec leur date.
  - **Historique** : chaque séance, avec date, routine, et toutes les séries (kg × réps, RPE). [tap une séance] → ⤷ la séance entière.
- **Répartition musculaire** (grande feuille) : 7 jours · 30 jours · 3 mois · Année ; toile à 6 axes, période actuelle et période d'avant en pointillé ; séances et durée avec l'écart, volume et séries sans écart (validé par l'utilisateur).
- **Règle de la toile** (validée par l'utilisateur : 1 et un tiers), la même pour le « Split musculaire » d'une séance : on compte les séries cochées, pas les kilos.
  - 1 point par série pour la zone du muscle principal, un tiers de point pour chaque autre zone touchée par les muscles secondaires.
  - Exceptions validées par l'utilisateur, sans toucher à la base : Muscle Up, Front Lever Hold et Front Lever Raise ont Dos pour zone principale, Poirier a Épaules.
  - Autre exercice « Corps entier » : un tiers de point pour chaque zone de ses muscles secondaires.
  - 6 zones, celles de l'app (`MUSCLE_GROUPS`) : Dos (grand dorsal, haut et bas du dos, trapèzes), Pectoraux, Tronc (abdominaux), Épaules (et cou), Bras (biceps, triceps, avant-bras), Jambes (le reste).
  - La zone la plus travaillée des deux périodes touche le bord ; les autres sont à l'échelle.
- **Séance faite, touchée dans le Calendrier** (demande de l'utilisateur) → ⤷ les statistiques de cette séance seulement : temps, volume, séries ; montre ; split musculaire ; chaque exercice avec ses séries et le RPE. Pas d'écart « + 5 kg » par exercice : non indicatif (choix de l'utilisateur).
  - **Médaille** à côté d'une série (validé par l'utilisateur) : elle s'obtient en augmentant le volume. Une seule par exercice et par séance.
    - **Exercice avec charge** : kilos × répétitions dépasse le record.
    - **Exercice où on porte tout son poids** (les 12 ci-dessous ; choix de l'utilisateur) : (poids de la personne + kilos notés) × répétitions dépasse le record. L'assistance est en négatif. **Aucun poids dans les données : pas de médaille.**
      - Poids pris en compte : le dernier connu à la date de la séance, noté dans Mesures ou venu de Garmin ; à défaut, le premier noté ensuite. Il est relu à chaque calcul : noter son poids fait apparaître les médailles qui manquaient.
      - Le même poids sert pour la série et pour les anciennes séries auxquelles on la compare, sinon prendre 1 kg suffirait à battre un record (proposé).
      - Exemples à 75 kg : − 20 × 8 (440) puis − 10 × 8 (520) → médaille. − 20 × 8 (440) puis − 10 × 6 (390) → rien. − 20 × 10 (550) puis − 10 × 9 (585) → médaille. 12 sans lest (900) puis + 5 × 3 (240) → rien ; puis + 5 × 12 (960) → médaille.
      - Les 12 : Tractions, Tractions Supination, Tractions Larges, Tractions Sternum, Traction négative, Kipping Pull Up, Traction aux anneaux, Dips Pectoraux, Dips Triceps, Dips Anneaux, Muscle Up, Pompes en Poirier. Cette liste reste en coulisses et ne sert qu'à la médaille.
      - Aucun poids connu : une ligne dans la fiche de l'exercice, « Note ton poids pour gagner des médailles », qui ouvre Mesures (proposé).
    - **Autre exercice noté sans kilos ou avec une assistance** (pompes, crunchs… on n'y porte qu'une part inconnue de son poids) : plus de répétitions avec autant de kilos ou plus, ou plus de kilos avec autant de répétitions ou plus (proposé). Si l'un monte et l'autre descend, pas de médaille.
    - **Au temps** : record de temps. Charge et temps : plus de temps avec autant de kilos ou plus, ou plus de kilos avec autant de temps ou plus.
    - Il faut dépasser le record, pas l'égaler. Première fois sur un exercice : pas de médaille, il n'y a rien à comparer.
  - Pas de surbrillance vert, orange, rouge : reportée, à réfléchir (choix de l'utilisateur).
  - C'est la feuille actuelle, complétée. [tap un exercice] → ⤷ sa fiche.
- **Un exercice, touché dans le Carnet** → ⤷ sa fiche : ses statistiques et son historique, pour lui seul.
- **« Statistiques par exercice » quitte le Calendrier** quand le Carnet › Statistiques arrive (déduit de la réponse de l'utilisateur du 1er janv.). Course et vélo, qui y figurent aussi, passent dans la même liste du Carnet.
- **Calculs** : dans `src/sport/progress.ts`, qui sait déjà faire courbes, records et tendances.
- Au départ, seules les séances faites dans PlannerOS comptent. L'historique Hevy viendra plus tard, comme prévu.
- Pas repris de Hevy : instructions, force maximale estimée, partage.

## Mesures : parcours
- **Carnet › Mesures**, de haut en bas :
  - période : 3 mois · Année · Total ;
  - valeur et date du point choisi, puis la courbe ; [toucher la courbe] → autre point ;
  - choix de la mesure : seules celles déjà remplies s'affichent ;
  - historique de la mesure choisie, du plus récent au plus ancien. [tap une date] → ⤷ formulaire de ce jour, pour corriger. [glisser ←] → supprimer cette valeur, puis « Annuler ».
  - Vide : un seul bouton, « Ajouter des mesures ». Une seule valeur : un point, sans tendance.
- **[tap +] → formulaire** (grande feuille)
  - Date : aujourd'hui, ou un autre jour passé.
  - Corps : poids (kg), masse grasse (%), masse maigre (kg).
  - Buste, en cm : cou, épaules, poitrine, taille, abdomen, hanche.
  - Bras et jambes, en cm, gauche et droite : biceps, avant-bras, cuisse, mollet.
  - Tout est facultatif. [tap Enregistrer] → seules les cases remplies sont mises à jour à cette date, le reste ne bouge pas. Rien de rempli → bouton inactif.
  - Jour déjà rempli : ses valeurs sont affichées ; vider une case efface cette valeur.
- **Données** : un élément par jour, `mes:<date>`, avec seulement les valeurs remplies. Chiffré avant l'envoi, comme les réglages : ce sont des données de santé.
- **Poids de Garmin** : affiché dans la même courbe, sans être recopié. S'il y a aussi une saisie ce jour-là, la saisie gagne.
- **Style** : courbe, segments et feuille déjà dans l'app.

## Données
- **Catalogue** : 398 exercices, livrés avec l'app et chargés à l'ouverture du Carnet, disponibles hors ligne. Chaque exercice a un identifiant fixe, un nom, un muscle principal, des muscles secondaires et ses anciens noms. Un identifiant ne change et ne disparaît jamais. Des informations en coulisses disent lesquels se font au temps, et lesquels se font au poids du corps (pour la médaille). Source : `exercices-v6.xlsx`.
- **Images** : banque gratuite RepDB (choix de l'utilisateur), images exactes et proches.
  - 268 exercices ont leur image exacte, 108 une image proche, 22 gardent la lettre colorée, comme les exercices perso. Correspondance : `couverture-images.xlsx`, faite sur les noms ; à contrôler à l'œil avant de coder.
  - 290 images différentes, réduites à la taille des pastilles. Toutes téléchargées d'un coup avec l'app, en arrière-plan (voir « Hors ligne »).
  - Chaque exercice pointe vers son image par son identifiant : on peut changer de banque sans toucher aux routines.
- **Nouvelle table locale** (Dexie, version 6, les tables existantes sont reprises telles quelles) : un élément par ligne, avec `updatedAt`.
  - `ex:<id>` : exercice perso (nom, zone principale, zones secondaires, répétitions ou temps).
  - `fav:<id>` : exercice favori.
  - `rt:<id>` : routine (nom, sport, ordre, liste d'exercices avec séries prévues, récup et, plus tard, superset).
- Rien dans `SportPlan` ni dans `workouts` : le premier s'envoie d'un bloc, le second est vidé à chaque synchro Hevy ou Garmin.
- Un exercice perso supprimé se masque ; les routines qui l'utilisent le gardent.
- **Synchro** : `/api/budget/sync` avec `scope: 'sport'`, le plus récent gagne. Pas de nouvelle fonction Vercel. Le serveur doit refuser un `scope` inconnu : aujourd'hui il le range dans le budget.
- **Export, import, réinitialisation** : incluent les routines, les exercices perso et les favoris.

## Hors ligne dès le début (demande de l'utilisateur)
- Une seule connexion suffit : la première ouverture de l'app, ou de la mise à jour. Elle télécharge l'app, les 398 exercices et toutes les images en arrière-plan, sans bloquer l'écran.
- Poids des images : environ 1 Mo pour les 290 en 192 px (mesuré sur 43 images, 3,2 Ko en moyenne). Une image inchangée n'est pas retéléchargée à la mise à jour suivante.
- Moyen : ajouter les images au préchargement du service worker (`globPatterns` de `vite.config.ts`, qui ignore aujourd'hui le `webp`).
- Marche sans réseau : routines, exercices, planning, séance en direct et chronos, séance passée, corrections, statistiques, mesures, export.
- Attend le réseau, puis part tout seul : synchro entre appareils. Demande le réseau : Garmin, Hevy, ouverture d'un lien reçu si l'app n'est pas installée.

## Prévu pour la suite, sans le construire
- Étape 2 : voir « Planning et routines ».
- Étape 3 : la séance garde une copie des exercices, donc modifier une routine ne change pas le passé. Une séance = un élément (une année entière dépasserait la limite de 20 000 caractères), dans un groupe par année. Le serveur oublie un groupe un an après sa dernière **écriture** : le délai doit être prolongé à chaque lecture, sinon les vieilles années disparaissent.

## Ce qu'on ne fait pas maintenant
Planifier depuis une routine, superset, filtre par matériel, notes, durée estimée, objectif de répétitions, nouvelles figures de street, routines toutes faites, dossiers, photo de progression (peut-être plus tard, choix de l'utilisateur).

## Fichiers touchés
- **Nouveaux** : catalogue, magasin et partage des routines dans `src/sport/` ; écrans dans `src/components/sport/`.
- **Modifiés** : `SportScreen`, `BottomNav` (le + selon la page), `lib/db.ts`, `store/useAppStore.ts` (export, import, réinitialisation), `App.tsx` (lien reçu), `api/budget/sync.ts`.
- **Images** : un script dans `scripts/`, la commande `build` de `package.json`, `vite.config.ts` (préchargement), `.gitignore`, `README.md`. L'outil de réduction des images reste à choisir ; s'il faut une dépendance, elle sera proposée avant.

## Risques
- `api/budget/sync.ts` sert aussi au budget et aux réglages : vérifier que leurs échanges ne changent pas.
- Glisser à gauche, réordonner et défiler sur la même ligne : à essayer sur un vrai iPhone.
- La bulle apparaît dans l'onglet Sport : les vidéos d'aide du Sport seront à refaire.

## Images : ce qui est décidé
- Le dépôt reste public et ne contient aucune image RepDB, même réduite.
- Le build les télécharge, les réduit et les range dans le site. Si RepDB ne répond pas, le build reprend l'image déjà en ligne sur le site de l'app. Si elle manque aussi, l'app affiche la lettre ; la mise en ligne n'échoue pas pour autant.
- Crédit : une ligne dans le README (« Exercise data by RepDB (repdb.co) », avec le lien). Rien dans l'app.
- Pas d'images données à une IA générative.

## Livraisons
1. Carnet avec Routines et Exercices : catalogue, favoris, exercice sur mesure, création et modification d'une routine, export et import.
2. Synchro entre appareils.
3. Partage par lien.

## Ce sera bon si
1. Après une seule ouverture avec du réseau, puis en mode avion : les 398 exercices et toutes leurs images s'affichent, une routine de 6 exercices se crée et reste là après fermeture de l'app.
2. Elle apparaît sur un deuxième appareil avec ses séries et sa récup.
3. Supprimer puis « Annuler » la remet à l'identique.
4. Export, réinitialisation puis import la ramènent.
5. Budget, réglages et planning sport sont identiques avant et après.

## Audit du 1er janvier 2027
Lecture du code, du cadrage, des 22 écrans et de la base. Rien n'a été modifié dans le dépôt.

### Base d'exercices et Hevy
- Muscles : les 18 groupes de la base ont chacun leur équivalent chez Hevy, un pour un. Hevy a en plus « cardio » et « autre ».
- Noms : sur les 459 noms du fichier d'origine de l'utilisateur, 424 sont dans la v6 (nom ou ancien nom). Les 35 autres : 28 activités retirées exprès (cardio, yoga, échauffement…) et 7 noms génériques (Squat, Box Squat, Split Squat, Split Squat Bulgare, Fentes Croisées, Frog Pumps, Squat avec pause), dont les variantes précises sont là.
- Non vérifié : les séances réelles de l'utilisateur. Sa clé et ses données Hevy ne sont pas accessibles d'ici.
- Manque 1, **identifiant Hevy** : l'app reconnaît un exercice à son identifiant Hevy, pas à son nom. Sans correspondance, « Tractions » de Hevy et « Tractions » de PlannerOS seraient deux exercices, avec deux courbes. **Reporté : l'utilisateur n'a pas de clé Hevy.** On garde seulement la place : un champ facultatif `hevy` (liste d'identifiants) par exercice, vide au départ. Table à construire plus tard : plusieurs identifiants Hevy vers un exercice (normal, lesté, assisté). Elle se remplit avec les exercices que l'utilisateur a vraiment faits ; les noms douteux lui sont montrés.
- Manque 2, **mode de saisie** : la base ne dit pas quels exercices se font au temps. Validés par l'utilisateur, au temps : Gainage, Gainage Latéral, Gainage Inversé, Chaise, Dead Hang, L-Sit Hold, Front Lever Hold, Poirier ; et avec charge + temps : Marche du Fermier, Marche de la Valise, Tirage de Traîneau, Sled Push, Marche de l'Ours. Hevy mesure certains portés en mètres : pas repris, l'ancienne distance est gardée dans l'historique.
- Manque 3, poids du corps : sans objet, il ne compte plus dans le volume.
- Assistance : PlannerOS l'écrit en négatif, Hevy la range dans un type d'exercice à part. Signe exact à vérifier sur une vraie séance avant toute reprise.
- Exercices sur mesure de Hevy et activités cardio : à reprendre comme exercices perso, ou laissés dans l'historique seulement.

### À régler avant de coder l'étape concernée
1. (Étape 1) Le bouton + manquait sur deux écrans : corrigé dans la maquette.
2. (Étape 1) Le serveur range un `scope` inconnu dans le budget : le serveur doit être en ligne avant l'app qui l'utilise.
3. (Étape 2) Une séance liée à une tâche d'agenda affiche le titre de la tâche, qui masquerait la routine : dans le Calendrier du Sport, la pastille de la routine s'affiche toujours à côté. La tâche, elle, garde son propre titre dans l'Agenda.
4. (Étape 2) Un ancien appareil peut changer le type d'un jour sans connaître sa routine : elle n'est affichée que si le type est Salle ou Street workout.
5. (Étape 3) Les séances PlannerOS entrent avant le rapprochement avec la montre (`mergeWatch`), sinon doublon Garmin. Les activités ajoutées à la main n'y passent pas : ne pas copier ce chemin.
6. (Étape 3) Même séance notée dans Hevy et dans PlannerOS : si les horaires se chevauchent, celle de PlannerOS compte seule.
7. (Étape 3) La tâche d'agenda ne se coche toute seule que si Hevy ou Garmin est relié : à étendre aux séances PlannerOS.
8. (Étape 3) Le type d'une séance Hevy se devine à son titre, « Haut du corps » devient Salle : une séance PlannerOS enregistre son type.
9. (Étape 3) Les calculs ignorent l'assistance pour les records, et donneraient un volume négatif : `workoutStats` et `exerciseValues` à étendre ensemble.
10. (Étape 3) Les poids sont arrondis au kilo dans les records (77,5 devient 78) : à corriger.
11. (Étape 3) La fiche d'une séance montre « Ouvrir dans Hevy » et pas le RPE : à adapter aux séances PlannerOS.
12. (Étape 4) « Split musculaire » d'une séance compte aujourd'hui ½ par muscle secondaire, même dans la zone principale : il passe à la règle de la toile.
13. (Étape 4) Les statistiques du Carnet sans Hevy et les tuiles du Calendrier avec Hevy donneraient deux volumes différents pour la même semaine.
14. (Étape 4) « Statistiques par exercice », en bas du Calendrier, fait double emploi avec le Carnet, avec d'autres périodes et une baisse en rouge.

### Historique Hevy : risque de perte
Sans objet pour l'utilisateur aujourd'hui : il n'a pas de clé Hevy, donc rien à perdre de ce côté. Vaut pour toute personne reliée à Hevy.
- « Déconnecter » Hevy efface les séances du serveur et du téléphone.
- Les séances Hevy sont oubliées par le serveur un an après la dernière séance reçue, et la synchro vide alors aussi le téléphone.
- Donc : copier l'historique dans PlannerOS avant d'arrêter Hevy. L'étape de reprise doit venir avant.

### À améliorer
- Dans le Calendrier, toucher la séance du jour propose seulement de la planifier : détail complet et « Commencer » ajoutés au parcours et à la maquette.
- Images : carré arrondi partout, aussi dans le Sport actuel (validé par l'utilisateur).
- Filtre Favoris absent de l'ajout d'exercices : corrigé dans la maquette.
- Écrans manquants : dessinés (pages vides, création, exercice au temps, fin de séance, Agenda, thème clair, iPad). La maquette est rangée en 7 parties.
- Images : en `webp`, 192 px. L'app les télécharge toutes dès l'installation (choix de l'utilisateur, remplace l'idée d'un cache à part).

### Décisions de l'utilisateur depuis l'audit
1. Historique Hevy : plus tard, il n'a pas de clé Hevy. Les statistiques partent des séances faites dans PlannerOS.
2. Séance touchée dans le Calendrier : ses statistiques si elle est faite, tout son détail si elle est à venir. Exercice touché dans le Carnet : statistiques et historique de cet exercice.
3. Toile et split musculaire : 1 point par série pour la zone principale, un tiers pour les autres.
4. Calcul du volume : kilos notés × répétitions, sans le poids du corps. Écrans 2.7 et 2.9 validés.
5. Montre : une seule séance, séries de PlannerOS, cardio et calories de la montre.
6. La tâche d'agenda se coche quand on termine la séance dans PlannerOS, même sans Garmin ni Hevy.
7. Routine absente de la journée dans l'Agenda, visible en ouvrant la tâche ; affichée dans le Calendrier du Sport. Dans la tâche ouverte d'une séance de musculation (salle ou street) : pas de « Mode Focus » ni d'« Ajouter à la file » (choix de l'utilisateur), seulement « Commencer la séance ». Les autres tâches gardent ces deux boutons.
8. Images en carré arrondi partout.

## Dernier audit du 1er janvier 2027 (soir)
Cadrage relu en entier, tous les écrans regardés (rendus en local), code actuel comparé. Aucun fichier du dépôt modifié.

### Réponses de l'utilisateur
1. Corriger une séance enregistrée : oui. Ajouter aussi une séance passée : oui, à intégrer.
2. Séance oubliée : oui.
3. Alerte de poids : demandée, puis abandonnée, car le poids du corps ne compte plus dans le volume.
4. Séance libre transformée en routine, une fois faite : oui.
5. Surbrillances de couleur : retirées pour l'instant. Médaille : gardée.
6. Volume : kilos notés × répétitions, « × PDC » sans kilos. Médaille quand le volume augmente, avec le vrai poids de la personne pour les tractions, dips, muscle up… ; sans poids noté, pas de médaille sur ces exercices.
7. Un haltère, un côté, rien n'est doublé : oui.
8. Muscle Up et Front Lever en Dos, Poirier en Épaules, pour la toile : oui.
9. Écart retiré pour le volume et les séries en 5.3 : oui.

### Limites connues
- Repos : pas de sonnerie iPhone verrouillé, et Safari ne fait pas vibrer l'iPhone. À essayer en salle, avec musique.
- La séance en cours reste sur l'appareil où elle a commencé ; elle se synchronise une fois terminée.

### Décidé sans changer l'usage
- La séance faite (1.4), sa correction et l'ajout d'une séance passée arrivent dès l'étape 3 : sinon on termine une séance sans pouvoir la relire ni la corriger.
- « Commencer la séance » remplace « Ouvrir Hevy » seulement si le jour a une routine : les amis reliés à Hevy gardent leur bouton.
- Le lien de partage d'une routine contient ses exercices perso.
- Une séance passée ou corrigée vit avec les séances PlannerOS, pas dans `plan.manual` : celui-ci part d'un bloc avec le planning.

### Reprise de Hevy (2 janvier 2027)
- Correspondance : `src/sport/gym/hevyNames.ts` (nom anglais → exercice du catalogue). Un lien par exercice Hevy est enregistré (`hv:<id>`) ; les noms inconnus sont montrés à la personne, sinon créés tels quels.
- Hevy relié : les séances sont lues avec nos exercices (`hevyRead.ts`), sans rien copier. Assistance : kilos positifs chez Hevy, négatifs ici.
- Copie (`hevyMove.ts`) : séances, routines, photos. Une séance copiée garde l'identifiant de Hevy (rattrapages, regroupements et tâches restent justes). On peut la relancer ; une séance corrigée ici n'est plus modifiée par Hevy.
- Les vignettes des photos sont des éléments `ph:<id>` du sport, rangés en seize groupes côté serveur.
