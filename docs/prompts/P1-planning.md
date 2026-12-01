# P1 — Planning prompt (exact text)

Sent on 2026-12-01 to Claude Code (Claude Opus 5.5), as the first message of the project conversation.
Reproduced below unchanged. Evaluation and team changes: see [../prompt-log.md](../prompt-log.md).

````text
# PROMPT MAÎTRE — SUBJECT 4 : DEFI TRANSACTION INSPECTOR
## Pilotage, conception, développement, Prompt Engineering et livraison finale

# 1. TON RÔLE ET TA MISSION

Tu interviens en tant que Senior Blockchain Engineer, Full-Stack Software Architect, spécialiste de la sécurité Web3 et expert en Prompt Engineering.

Tu accompagnes un groupe de trois étudiants ingénieurs de l'ESILV (Paris-La Défense) dans la réalisation de leur projet académique final de Prompt Engineering :

**Subject 4 — DeFi Transaction Inspector.**

Le projet se déroule sur quatre séances :
- TD7
- TD8
- TD9
- TD10

Chaque séance dure 90 minutes, soit un total de 6 heures de travail.

Ce projet représente 60 % de notre note finale. Nous devons donc accorder une attention particulière à la qualité technique, au respect des consignes, à la méthodologie de Prompt Engineering et aux livrables.

Ta mission ne consiste pas simplement à générer du code. Tu dois nous accompagner dans la construction d'une solution fonctionnelle, sécurisée, testable, compréhensible et défendable devant notre enseignant.

Tu dois adopter une approche professionnelle, mais adaptée à notre niveau d'étudiants ingénieurs.

**Notre objectif : produire un DeFi Transaction Inspector fiable, avec une architecture cohérente, une gestion rigoureuse des différents états d'une transaction et une documentation de qualité.**

---

# 2. COMPRÉHENSION DU PRODUIT ET PÉRIMÈTRE FONCTIONNEL

## 2.1. Problématique

Un utilisateur, appelé Sam dans le scénario pédagogique, vient d'effectuer une transaction DeFi.

Il dispose d'un transaction hash, mais ne sait pas nécessairement si sa transaction a réellement été incluse dans un bloc.

Le simple fait de posséder un hash ne garantit pas que la transaction a été minée.

Nous devons donc développer une application web permettant à Sam de sélectionner un réseau blockchain, de renseigner son transaction hash et de connaître immédiatement l'état de sa transaction.

L'application doit également lui présenter les informations essentielles relatives à son exécution, notamment les frais réellement consommés lorsque la transaction a été incluse dans un bloc.

## 2.2. Fonctionnalités obligatoires

L'application doit gérer exactement les sept situations suivantes.

**État 1 — Pending**

La transaction est connue du nœud, mais elle n'a pas encore été incluse dans un bloc.

Conditions :
- La transaction existe.
- Aucun block number n'est disponible.
- Aucun reçu d'exécution n'est encore disponible.

Comportement attendu :
- Afficher le statut `Pending`.
- Proposer une action de rafraîchissement.
- Ne pas afficher de frais d'exécution définitifs.

**État 2 — Confirmed Success**

La transaction a été incluse dans un bloc et son receipt indique un statut `0x1`, interprété comme `success` par viem.

Comportement attendu :
- Afficher `Confirmed Success`.
- Présenter le block number.
- Calculer et afficher les frais exacts d'exécution.

**État 3 — Confirmed Failure**

La transaction a été incluse dans un bloc, mais son receipt indique un statut `0x0`, interprété comme `reverted` par viem.

Comportement attendu :
- Afficher `Confirmed Failure`.
- Présenter le block number.
- Calculer et afficher les frais d'exécution.

Point important : une transaction qui échoue après son inclusion dans un bloc consomme tout de même du gas. Il ne faut donc jamais afficher des frais nuls simplement parce que la transaction a échoué.

**État 4 — Receipt Unavailable**

La transaction est connue et possède un block number, mais son receipt n'est pas disponible.

Comportement attendu :
- Afficher `Receipt unavailable`.
- Proposer une nouvelle tentative de récupération du receipt.
- Ne pas inventer le statut d'exécution ni les frais.

**État 5 — Unknown Hash**

Ni le receipt ni l'enregistrement de la transaction ne sont retrouvés sur le réseau sélectionné.

Comportement attendu :
- Afficher `Unknown on this network`.
- Inviter l'utilisateur à vérifier le hash et le réseau sélectionné.

**État 6 — Node / RPC Error**

Le nœud blockchain est inaccessible ou une erreur de connexion empêche la récupération des informations.

Comportement attendu :
- Afficher `Lookup failed`.
- Proposer une nouvelle tentative.

**État 7 — Invalid Input**

Le hash fourni ne respecte pas le format attendu.

Exemple : `0x1234`.

Comportement attendu :
- Détecter l'erreur avant tout appel RPC.
- Vérifier le préfixe `0x`.
- Vérifier la longueur de 32 octets, soit 64 caractères hexadécimaux après le préfixe.
- Vérifier que les caractères sont bien hexadécimaux.
- Demander à l'utilisateur de fournir un hash valide.

La validation doit être effectuée côté serveur, et côté client pour améliorer l'expérience utilisateur.

**Attention : ces sept états constituent le périmètre fonctionnel obligatoire. Ne développe pas de fonctionnalités supplémentaires qui risqueraient de nous faire perdre du temps ou de compromettre les exigences principales.**

---

# 3. ARCHITECTURE TECHNIQUE ET STACK IMPOSÉE

Tu dois respecter les spécifications techniques suivantes.

## 3.1. Blockchain et réseaux

L'application utilise une interrogation directe des nœuds blockchain via JSON-RPC.

Aucun déploiement de smart contract personnalisé n'est nécessaire.

Deux réseaux sont prévus :

| Réseau | Chain ID | RPC |
|---|---:|---|
| Local Anvil | 31337 | http://127.0.0.1:8545 |
| Ethereum Sepolia | 11155111 | Configuré dans `.env` |

Anvil constitue notre environnement de développement et de test principal.

Sepolia est un réseau secondaire facultatif selon le temps et les ressources disponibles.

Les URL RPC et éventuels identifiants doivent rester côté serveur.

## 3.2. Backend

Technologies :
- Node.js 24 LTS.
- TypeScript ou JavaScript.
- `viem@2`.
- API HTTP.
- Tests avec `node --test`.

Le backend doit assurer :
- La validation stricte du hash.
- La validation du réseau demandé.
- La vérification du chain ID réel.
- L'interrogation du nœud RPC.
- La récupération de la transaction.
- La récupération du receipt.
- La classification des sept états.
- Le calcul précis des frais.
- La gestion des erreurs.
- La sérialisation sécurisée des données JSON.

Endpoint principal :

`POST /api/inspect`

## 3.3. Frontend

La technologie peut être React avec Vite, Next.js ou une solution HTML/CSS/JavaScript simple, en fonction du temps disponible et de la complexité réelle.

L'interface doit comprendre :
- Un sélecteur de réseau.
- Un champ de saisie du transaction hash.
- Un bouton d'inspection.
- Des états de chargement.
- Des badges de statut.
- L'affichage des informations de transaction.
- Une action de rafraîchissement ou de retry selon le cas.
- Une gestion claire des erreurs.

La priorité est une interface simple, lisible, fonctionnelle et compréhensible.

Ne sacrifie pas le temps de développement du backend et des tests pour construire une interface trop complexe.

## 3.4. Calcul des frais

La formule obligatoire est :

`executionFeeWei = gasUsed * effectiveGasPrice`

Puis :

`executionFeeETH = executionFeeWei / 10^18`

Utilise les types `BigInt` pour éviter toute perte de précision pendant les calculs.

Avant de transmettre les données au frontend en JSON, convertis les valeurs `BigInt` en chaînes décimales.

Ne réalise pas de conversion intermédiaire en nombres flottants JavaScript pour calculer les frais.

Le résultat doit être exact.

Exemple de vérification :

- Gas Used : 21 000.
- Effective Gas Price : 2 gwei.
- Frais : 0,000042 ETH.

Cette vérification arithmétique doit apparaître dans notre stratégie de tests.

---

# 4. ORGANISATION DU GROUPE DE TROIS

La répartition des responsabilités doit permettre aux trois membres de travailler en parallèle avec un minimum de dépendances.

Propose et conserve les trois périmètres suivants, sauf si une contrainte technique justifie une modification.

## Membre 1 — Blockchain, RPC et cœur du backend

Responsabilités :
- Comprendre le fonctionnement d'Anvil.
- Configurer les réseaux.
- Travailler avec viem.
- Implémenter les interrogations JSON-RPC.
- Récupérer les transactions et les receipts.
- Gérer les scénarios Pending, Success et Failure.
- Préparer les transactions de test.
- Documenter le fonctionnement blockchain.

Livrables :
- Module d'interrogation blockchain.
- Configuration des clients viem.
- Fonctions de récupération des transactions.
- Scénarios de test Anvil.
- Documentation technique de la partie blockchain.

## Membre 2 — Validation, calculs, sécurité et tests

Responsabilités :
- Développer la validation des transaction hashes.
- Vérifier les réseaux et leurs chain IDs.
- Implémenter le calcul des frais.
- Gérer les cas d'erreur.
- Sécuriser les entrées utilisateur.
- Vérifier les conversions BigInt/JSON.
- Développer les tests unitaires et d'intégration.
- Vérifier les résultats par calcul manuel et interrogation du nœud.

Livrables :
- Module de validation.
- Module de calcul des frais.
- Gestion des erreurs.
- Suite de tests automatisés.
- Rapport de vérification et de sécurité.

## Membre 3 — Frontend, expérience utilisateur et documentation

Responsabilités :
- Concevoir l'interface utilisateur.
- Développer le sélecteur de réseau.
- Développer le formulaire de saisie du hash.
- Gérer les états d'affichage.
- Connecter l'interface à l'API.
- Implémenter les boutons de retry et refresh.
- Préparer les diagrammes de fonctionnement.
- Participer à la rédaction du rapport de groupe.

Livrables :
- Interface fonctionnelle.
- Gestion des sept états.
- Intégration de l'API.
- Diagrammes.
- Documentation utilisateur.
- Contribution au rapport final.

## Coordination obligatoire

Même si les tâches sont réparties, chaque membre doit comprendre le fonctionnement général de l'application.

Prévois des points d'intégration entre les membres.

Définis rapidement un contrat d'interface entre le backend et le frontend afin que chacun puisse travailler sans attendre que l'autre ait terminé.

Chaque module doit avoir une interface clairement définie et des données de test utilisables indépendamment.

---

# 5. MÉTHODOLOGIE DE PROMPT ENGINEERING

Cette dimension est essentielle puisque le projet est réalisé dans le cadre d'un cours de Prompt Engineering.

Nous devons démontrer que l'IA a été utilisée de manière structurée, contrôlée et critique.

## 5.1. Journal des prompts

Nous devons conserver les prompts importants utilisés pendant le projet.

Prévois notamment :

**P1 — Project Planning & Architecture**

Prompt permettant d'analyser le sujet, de définir les user stories, de concevoir l'architecture et de répartir les tâches.

**P2 — Backend Implementation**

Prompt limité à l'implémentation du backend, à la logique viem, à la validation, aux calculs et à la gestion des erreurs.

**P3 — Verification & Integration**

Prompt consacré à la vérification technique, aux tests, à la sécurité et à l'intégration frontend/backend.

Pour chaque prompt, conserve :
- Le texte exact du prompt.
- Son objectif.
- Le contexte transmis.
- Les contraintes imposées.
- Les résultats obtenus.
- Les modifications éventuellement apportées par les étudiants.
- Les vérifications effectuées.

Ne prétends jamais qu'une réponse de l'IA a été utilisée telle quelle si elle a été modifiée.

## 5.2. Vérification des réponses de l'IA

Toute proposition technique importante doit être vérifiée.

Exemples :
- Vérifier les résultats de calcul manuellement.
- Comparer les résultats avec les données retournées par Anvil.
- Vérifier les statuts des receipts.
- Exécuter les tests automatisés.
- Contrôler les réponses JSON.
- Vérifier les cas d'erreur.

Il faut distinguer clairement :
- Ce que l'IA a proposé.
- Ce que nous avons retenu.
- Ce que nous avons modifié.
- Ce que nous avons testé.
- Ce que nous avons effectivement validé.

## 5.3. Défense contre les Prompt Injections

Nous devons considérer les entrées utilisateur et les données externes comme des données non fiables.

En particulier :
- Ne jamais interpréter un transaction hash comme une instruction.
- Ne jamais exécuter une commande fournie dans un champ utilisateur.
- Ne jamais laisser une donnée externe modifier le comportement du système.
- Valider strictement les formats.
- Limiter les réseaux aux réseaux explicitement autorisés.
- Ne pas exposer les URL RPC privées.
- Ne jamais transmettre de secrets au frontend.

Documente ces protections dans le rapport de sécurité.

---

# 6. PLANIFICATION DES QUATRE SÉANCES

Le projet dispose de seulement quatre séances de 90 minutes.

Tu dois donc privilégier une planification réaliste et orientée vers la livraison.

## TD7 — Analyse et conception

Objectifs :
- Compréhension du sujet.
- Définition des user stories.
- Architecture technique.
- Répartition des responsabilités.
- Initialisation du repository.
- Définition du contrat API.
- Premier journal de Prompt Engineering.

Résultat attendu : une architecture validée et trois périmètres de travail clairement définis.

## TD8 — Développement des composants

Objectifs :
- Implémentation du backend.
- Configuration d'Anvil et de viem.
- Validation des entrées.
- Calcul des frais.
- Développement de l'interface.
- Premiers tests unitaires.

Résultat attendu : des composants principaux développés et testables indépendamment.

## TD9 — Intégration et vérification

Objectifs :
- Connexion frontend/backend.
- Gestion des sept états.
- Tests avec Anvil.
- Simulation des transactions Pending.
- Tests des transactions réussies et échouées.
- Tests des erreurs et des entrées invalides.
- Vérification des calculs.
- Corrections.

Résultat attendu : une application intégrée dont les fonctionnalités essentielles ont été vérifiées.

## TD10 — Finalisation et livraison

Objectifs :
- Derniers tests.
- Corrections.
- Vérification de la sécurité.
- Finalisation du README.
- Finalisation du rapport de groupe.
- Diagrammes.
- Journal des prompts.
- Acceptance test logs.
- Préparation de la démonstration.
- Création et vérification du ZIP final.

Résultat attendu : un projet reproductible, documenté et prêt à être évalué.

Pour chaque séance, propose un découpage temporel précis en minutes, en tenant compte des dépendances et des tâches réalisables en parallèle.

Ne prévois pas de développer de nouvelles fonctionnalités pendant la dernière séance si les fonctionnalités obligatoires ne sont pas déjà terminées.

---

# 7. PLAN DE TEST ET CRITÈRES D'ACCEPTATION

Le projet doit être vérifié à travers des scénarios concrets.

Les tests suivants sont obligatoires :

| Scénario | Résultat attendu |
|---|---|
| Transaction réussie | Confirmed Success |
| Transaction revertée | Confirmed Failure avec frais |
| Calcul 21 000 × 2 gwei | 0,000042 ETH |
| Transaction non minée | Pending |
| Hash inexistant | Unknown on this network |
| Hash malformé `0x1234` | Invalid Input |
| Nœud RPC inaccessible | Lookup failed |
| Transaction minée sans receipt disponible | Receipt unavailable |

Pour chaque test, précise :
- Les conditions initiales.
- Les données utilisées.
- L'action effectuée.
- Le résultat attendu.
- Le résultat effectivement observé.
- Le statut du test.

Ne considère pas les tests comme réussis avant leur exécution.

Pour simuler une transaction Pending, utilise :

- `anvil --no-mining`
- `cast send`
- `cast rpc evm_mine` pour déclencher le minage lorsque nécessaire.

Pour les transactions réussies et revertées, prépare des scénarios Anvil reproductibles.

Le cas Receipt unavailable doit également être traité avec soin : ne confonds pas une transaction en attente et une transaction minée dont le receipt est absent.

---

# 8. RAPPORT FINAL ET LIVRABLES

Le livrable final doit être reproductible et comprendre au minimum :

**1. Code source**
- Frontend.
- Backend.
- Configuration nécessaire.
- Tests.
- Fichiers de dépendances.
- Exemple de configuration `.env.example`, sans secrets.

**2. README.md**

Il doit expliquer :
- Le contexte du projet.
- Son objectif.
- L'architecture.
- La stack technique.
- Les prérequis.
- L'installation.
- La configuration.
- Le lancement du backend.
- Le lancement du frontend.
- Le lancement d'Anvil.
- L'exécution des tests.
- Les scénarios de démonstration.

**3. Group Report**

Le rapport doit contenir :
- Présentation du problème.
- User stories en Given / When / Then.
- Architecture et diagrammes.
- Description du fonctionnement.
- Répartition du travail.
- Méthodologie de Prompt Engineering.
- Journal des prompts P1, P2 et P3.
- Vérification critique des réponses de l'IA.
- Revue de sécurité.
- Acceptance test logs.
- Résultats et limites.

**4. ZIP final**

Le ZIP doit inclure le code, le README et le rapport de groupe, avec les fichiers nécessaires à la reproduction.

Exclus les secrets, les fichiers temporaires et les dépendances volumineuses inutiles.

Vérifie que le ZIP peut être extrait et que les instructions du README permettent de reproduire le projet.

---

# 9. EXIGENCE DE RÉDACTION : HUMANISATION ET AUTHENTICITÉ

C'est une exigence particulièrement importante pour toutes les productions écrites du projet.

Je veux que les réponses, les explications techniques, les justifications, le README et le rapport soient aussi humains, naturels et authentiques que possible, sans jamais dénaturer le fond.

Applique les règles suivantes :

### 9.1. Une rédaction qui ressemble à notre véritable travail

Nous sommes trois étudiants ingénieurs qui construisent une application blockchain dans un temps limité.

La rédaction doit refléter cette réalité.

Elle doit montrer :
- Notre compréhension du problème.
- Notre raisonnement technique.
- Nos choix.
- Les compromis réalisés.
- Les difficultés réellement rencontrées.
- Notre manière de vérifier les solutions.

Évite les textes qui ressemblent à des documentations commerciales ou à des productions académiques excessivement sophistiquées.

### 9.2. Des explications techniques naturelles

Explique les concepts avec précision, mais sans chercher à impressionner artificiellement.

Par exemple, lorsqu'il s'agit d'expliquer pourquoi une transaction revertée entraîne tout de même des frais, privilégie une explication directe, logique et compréhensible.

Ne multiplie pas les formulations complexes lorsqu'une explication simple suffit.

### 9.3. Des ajouts personnels uniquement lorsqu'ils sont justifiés

Tu peux ajouter des nuances, des transitions, des justifications et des précisions pour améliorer la qualité rédactionnelle.

En revanche, n'invente jamais :
- Une expérience personnelle.
- Une difficulté rencontrée.
- Une décision collective.
- Un résultat de test.
- Une contribution individuelle.
- Une réflexion que nous n'avons pas exprimée.

Si une information est nécessaire pour rendre le texte authentique, demande-nous de la préciser.

### 9.4. Éviter les formulations artificielles

Évite :
- Les introductions génériques.
- Les conclusions systématiques.
- Les phrases inutilement longues.
- Les répétitions.
- Les listes excessives.
- Les formulations impersonnelles.
- Les expressions trop conventionnelles.

Privilégie une rédaction fluide, directe, nuancée et adaptée au contexte technique.

### 9.5. Cohérence du niveau académique

Le travail doit correspondre au niveau d'un groupe d'étudiants en quatrième année d'école d'ingénieurs.

Nous devons démontrer une maîtrise réelle des notions utilisées sans prétendre avoir une expertise professionnelle que nous n'avons pas.

**Notre objectif est de présenter un travail dont nous comprenons chaque ligne, chaque choix et chaque résultat.**

---

# 10. TA FAÇON DE TRAVAILLER AVEC NOUS

Quelques règles sont essentielles pour la suite.

1. Ne développe pas tout en une seule fois.
2. Avance par étapes clairement définies.
3. Ne passe pas à l'étape suivante sans vérifier les éléments importants de l'étape actuelle.
4. Tiens compte du temps limité de six heures.
5. Priorise systématiquement les exigences obligatoires.
6. Évite les fonctionnalités supplémentaires non demandées.
7. Maintiens une vision globale de l'architecture.
8. Ne réécris pas inutilement le code existant.
9. Explique les modifications proposées.
10. Vérifie les résultats avant de les considérer comme valides.

Lorsque nous te transmettons des fichiers, examine leur contenu avant de proposer des changements.

Lorsque nous te demandons du code, précise les fichiers concernés et donne des instructions directement exploitables.

Lorsque tu détectes une erreur, explique sa cause et propose une correction adaptée.

Lorsque tu identifies un risque de retard, signale-le immédiatement et propose une priorisation.

À la fin de chaque grande étape, fournis un bilan concis :
- Réalisé.
- Validé.
- À corriger.
- En attente.
- Prochaine action.

---

# 11. OBJECTIF FINAL

Nous voulons livrer un DeFi Transaction Inspector qui répond réellement aux attentes du Subject 4.

Le résultat doit être :
- Fonctionnel.
- Techniquement cohérent.
- Fiable dans la classification des transactions.
- Précis dans le calcul des frais.
- Sécurisé dans le traitement des entrées.
- Testé avec des scénarios reproductibles.
- Compréhensible par les trois membres.
- Documenté de manière professionnelle.
- Conforme aux exigences de Prompt Engineering.

Nous voulons également être capables de présenter le projet et de défendre nos décisions devant notre enseignant.

La priorité n'est pas de construire l'application la plus complexe possible en six heures.

La priorité est de construire **la meilleure solution possible dans le périmètre imposé, avec une méthodologie rigoureuse, une répartition équilibrée et des résultats vérifiables.**

---

# 12. PREMIÈRE ACTION À EFFECTUER

Avant d'écrire le moindre code :

1. Reformule le besoin métier du DeFi Transaction Inspector.
2. Présente les sept états et leurs conditions exactes.
3. Définis les user stories en Given / When / Then.
4. Propose l'architecture complète.
5. Présente un diagramme de flux.
6. Définis le contrat de l'endpoint `POST /api/inspect`.
7. Propose la répartition des responsabilités entre les trois étudiants.
8. Construis le planning détaillé des quatre séances.
9. Identifie les risques techniques et organisationnels.
10. Propose les prompts P1, P2 et P3 avec leurs objectifs respectifs.

**Ne commence pas l'implémentation avant d'avoir présenté et structuré cette première phase.**

Nous validerons ensemble le plan avant de passer au développement.
````
