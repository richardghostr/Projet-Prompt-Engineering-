# Présentation orale — DeFi Transaction Inspector

1er décembre 2026 · copie du doc partagé : https://claude.ai/artifact/4LcgZhxWW4BfMtfrgVXwyA

## Vue d'ensemble

La présentation dure 13 minutes, puis les questions. Chacun parle de ce qu'il a porté dans le projet, et la démo en direct couvre les deux exigences du guide : changer une entrée et montrer un cas de récupération.

| # | Partie | Qui parle | Durée |
| --- | --- | --- | --- |
| 1 | Le problème de Sam et les 7 états | Clément | 1 min 30 |
| 2 | Architecture : comment on lit le nœud | Richard | 2 min |
| 3 | Démo en direct | Clément à l'écran, Richard au terminal | 4 min |
| 4 | Prompt engineering : P1, puis P2 de la V1 à la V2 | Richard | 2 min |
| 5 | Vérifier l'IA : le code généré et la faille de sécurité (P3) | Oussama | 2 min 30 |
| 6 | Tests, limites et conclusion | Oussama, puis Clément | 1 min |
| | **Total** | | **13 min** |

Répartition du temps de parole : Richard 4 min (+ terminal pendant la démo), Oussama 3 min, Clément 2 min (+ écran pendant la démo).

## Version française

Ce sont des notes de parole, pas un texte à lire : chacun les reformule avec ses mots. Les chiffres viennent de nos tests et de nos mesures.

### 1. Le problème de Sam — Clément (1 min 30)

- Sam vient d'envoyer une transaction DeFi et n'a qu'un hash. Un hash prouve que la transaction a été signée et envoyée, pas qu'elle est dans un bloc, ni qu'elle a réussi.
- Notre application : on choisit un réseau, on colle le hash, et on obtient un des 7 états.
- Les 7 états : Pending, Confirmed Success, Confirmed Failure, Receipt unavailable, Unknown on this network, Lookup failed, Invalid input.
- Quand la transaction est dans un bloc, on affiche les frais réellement payés : gasUsed × effectiveGasPrice.

### 2. Architecture — Richard (2 min)

- Pas de smart contract à déployer : on lit directement le nœud en JSON-RPC, avec viem, depuis un backend Node 24 en TypeScript.
- L'ordre des vérifications : d'abord le format du hash (aucun appel au nœud si c'est invalide), puis le chain ID, puis le receipt, puis la transaction seulement si le receipt manque.
- Les deux cas qu'on confond facilement : Pending = la transaction n'a pas de bloc ; Receipt unavailable = elle a un bloc mais le nœud ne donne pas de receipt.
- Une transaction revertée paie quand même ses frais : le gas a été consommé jusqu'au revert.
- Les frais sont calculés en BigInt du début à la fin, puis envoyés au navigateur en chaînes décimales.

### 3. Démo en direct — Clément à l'écran, Richard au terminal (4 min)

1. Succès : Richard lance `scripts/fixtures.sh success`, Clément colle le hash. On montre Confirmed Success et les frais : 21 000 gas × 2 gwei = 0.000042 ETH.
2. Échec : `scripts/fixtures.sh revert`. Confirmed Failure, et des frais supérieurs à zéro.
3. Changer une entrée : `scripts/fixtures.sh pending`, on inspecte (Pending), Richard lance `scripts/fixtures.sh mine`, Clément clique sur Refresh : Confirmed Success.
4. Entrée invalide : Clément tape `0x1234`. Le message explique le format, aucun appel au nœud.
5. Cas de récupération : Richard arrête Anvil, Clément inspecte : Lookup failed. Richard relance Anvil, Clément clique sur Retry.

Attention au point 5 : un Anvil relancé repart de zéro, donc l'ancien hash donne Unknown on this network. Pour une récupération propre, Richard recrée une transaction avec `scripts/fixtures.sh success` et Clément la colle avant de cliquer sur Retry.

### 4. Prompt engineering — Richard (2 min)

- P1 : notre prompt de planification, très structuré (rôle, contexte, contraintes, 10 livrables). Il a produit la table de décision, le contrat d'API, les rôles et le planning.
- Ce qu'on a changé dans ce plan : TypeScript et une interface HTML/JS simple. Et on assume un écart : on avait écrit « ne développe pas tout en une seule fois », puis on a demandé de générer tous les fichiers d'un coup.
- P2 : on a demandé une table de décision à GPT-6. V1, un prompt naïf : 1 critère sur 6. Sa table n'avait aucune règle pour l'échec, alors que notre nœud renvoie bien status 0x0.
- V2, avec les vraies réponses de notre nœud Anvil et les 7 états nommés : 6 sur 6.
- Mais la V2 oubliait encore deux cas, que notre grille ne pouvait pas voir : le nœud sur une autre chaîne, et une transaction minée entre nos deux appels.
- On a gardé une de ses idées : si le receipt n'a pas les données de gas, on garde l'état et on n'affiche pas de frais.

### 5. Vérifier l'IA — Oussama (2 min 30)

- On a demandé à GPT-6 d'écrire la fonction à partir de la table corrigée, puis on a lancé nos 16 tests dessus : 8 passent.
- La cause : il renvoyait des bigint là où le prompt demandait des chaînes. En vrai, chaque transaction confirmée aurait donné une erreur 500. La logique était juste, une seule consigne ignorée cassait tout.
- P3, revue de sécurité : GPT-6 a trouvé seul qu'il n'y avait aucune limite de requêtes, alors que chaque inspection coûte jusqu'à 4 appels à un fournisseur RPC payant.
- Son test ne marchait pas : il utilisait le réseau « ethereum », que notre API refuse avant tout appel. On a donc mesuré nous-mêmes, avec un proxy qui compte les appels.
- Avant : 100 requêtes avec des hashes aléatoires = 201 appels RPC, jusqu'à 94 en même temps. Après notre correctif (10 requêtes par minute par IP, 5 en même temps) : 11 appels, 5 au maximum.

### 6. Tests, limites et conclusion — Oussama puis Clément (1 min)

- Oussama : 57 tests automatiques, plus 5 tests sur un vrai Anvil, lancés à chaque push par la CI GitHub.
- Clément, les limites : Receipt unavailable n'est testé que contre un nœud simulé, parce qu'Anvil fournit toujours un receipt ; Sepolia n'a pas été testé ; la limite par IP ne protège pas contre beaucoup d'IP différentes.
- Clément, la conclusion : l'IA a beaucoup produit, mais chaque fois qu'on a vérifié, on a trouvé quelque chose. Ce sont les tests et les mesures qui ont décidé.

## English version

Same split, same timing. Speaking notes, not a script: say them in your own words.

### 1. Sam's problem — Clément (1 min 30)

- Sam has just sent a DeFi transaction and only has its hash. A hash proves the transaction was signed and sent, not that it is in a block, nor that it succeeded.
- Our app: pick a network, paste the hash, get one of seven states.
- The seven states: Pending, Confirmed Success, Confirmed Failure, Receipt unavailable, Unknown on this network, Lookup failed, Invalid input.
- When the transaction is in a block, we show the fee actually paid: gasUsed × effectiveGasPrice.

### 2. Architecture — Richard (2 min)

- No smart contract to deploy: we read the node directly over JSON-RPC, with viem, from a Node 24 TypeScript backend.
- Order of checks: hash format first (no node call if it is invalid), then the chain ID, then the receipt, then the transaction only if the receipt is missing.
- The two states people mix up: Pending = no block yet; Receipt unavailable = in a block, but the node returns no receipt.
- A reverted transaction still pays its fee: the gas was used up to the revert.
- The fee is computed with BigInt end to end, then sent to the browser as decimal strings.

### 3. Live demo — Clément on screen, Richard at the terminal (4 min)

1. Success: Richard runs `scripts/fixtures.sh success`, Clément pastes the hash. Confirmed Success, fee 21,000 gas × 2 gwei = 0.000042 ETH.
2. Failure: `scripts/fixtures.sh revert`. Confirmed Failure, with a fee above zero.
3. Change an input: `scripts/fixtures.sh pending`, inspect (Pending), Richard runs `scripts/fixtures.sh mine`, Clément clicks Refresh: Confirmed Success.
4. Invalid input: Clément types `0x1234`. The message explains the format; no node call is made.
5. Recovery: Richard stops Anvil, Clément inspects: Lookup failed. Richard restarts Anvil, then creates a new transaction with `scripts/fixtures.sh success`; Clément pastes it and clicks Retry.

### 4. Prompt engineering — Richard (2 min)

- P1: our planning prompt, highly structured (role, context, constraints, ten deliverables). It produced the decision table, the API contract, the roles and the schedule.
- What we changed: TypeScript and a plain HTML/JS frontend. And one deviation we own: we wrote "don't build everything at once", then asked for all the files in one go.
- P2: we asked GPT-6 for a decision table. V1, a naive prompt: 1 criterion out of 6. Its table had no rule for failure, although our node returns status 0x0.
- V2, with our real Anvil answers and the seven states named: 6 out of 6.
- V2 still missed two cases our grid could not see: a node on another chain, and a transaction mined between our two calls.
- We kept one of its ideas: if the receipt lacks the gas data, keep the state and show no fee.

### 5. Checking the AI — Oussama (2 min 30)

- We asked GPT-6 to write the function from the corrected table, then ran our 16 tests on it: 8 pass.
- The cause: it returned bigint where the prompt asked for strings. In the real app, every confirmed transaction would have ended in an HTTP 500. The logic was right; one ignored instruction broke it.
- P3, security review: GPT-6 found on its own that there was no request limit, although each inspection costs up to four calls to a paid RPC provider.
- Its test would not have worked: it used the network "ethereum", which our API rejects before any call. So we measured it ourselves, with a proxy that counts the calls.
- Before: 100 requests with random hashes = 201 RPC calls, up to 94 at once. After our fix (10 requests per minute per IP, 5 at once): 11 calls, 5 at most.

### 6. Tests, limits and conclusion — Oussama, then Clément (1 min)

- Oussama: 57 automated tests plus 5 on a real Anvil node, run by GitHub CI on every push.
- Clément, limits: Receipt unavailable is only tested against a simulated node, because Anvil always returns a receipt; Sepolia was not tested; the per-IP limit does not stop many different IPs.
- Clément, conclusion: the AI produced a lot, but each time we checked, we found something. Tests and measurements made the decisions.

## Checklist de démo

Tout se prépare sur le PC de Richard, 10 minutes avant de passer. Trois fenêtres ouvertes : Anvil, le serveur, Git Bash pour les fixtures.

- [ ] `git pull`, puis `npm ci` et `npm test` : 57 tests au vert
- [ ] Terminal 1 : `anvil --chain-id 31337`, sans montrer les clés privées affichées au démarrage
- [ ] Terminal 2 : `npm start`, puis ouvrir http://127.0.0.1:3001
- [ ] Terminal 3 (Git Bash) : un `scripts/fixtures.sh success` d'essai pour vérifier que tout répond
- [ ] Zoom du navigateur à 125 % pour que la salle lise les frais et les états
- [ ] Onglet ouvert sur la CI GitHub verte et sur `docs/prompts/P3.md` (chiffres avant/après)

Bon à savoir pendant la démo :

- La protection de P3 limite à 10 inspections par minute et par IP. La démo en fait 6 ; si on répète juste avant, attendre une minute. Si un 429 apparaît quand même, c'est l'occasion de le montrer : c'est notre correctif.
- Relancer Anvil efface la chaîne : un ancien hash devient « Unknown on this network ». Toujours recréer la transaction après un redémarrage.

Plan B si quelque chose casse :

- L'interface ne répond plus : relancer `npm start`, puis Retry.
- Anvil refuse de démarrer : montrer `npm test` en direct (les 7 états sont couverts par le faux nœud) et la CI verte.
- Plus rien ne marche : les captures d'écran des états, faites pendant la répétition.

## Questions probables

Chacun répond sur sa partie ; les réponses s'appuient sur ce qu'on peut montrer.

| Question | Qui | Réponse courte |
| --- | --- | --- |
| Pourquoi une transaction revertée paie-t-elle des frais ? | Richard | Le gas est consommé jusqu'au revert. Le receipt donne gasUsed et effectiveGasPrice, on les multiplie. Démo : le revert affiche des frais supérieurs à zéro. |
| Quelle différence entre Pending et Receipt unavailable ? | Richard | Pending : la transaction n'a pas de bloc. Receipt unavailable : elle a un bloc, mais pas de receipt. Avant de l'annoncer, on relit le receipt une seconde fois. |
| Comment avez-vous testé Receipt unavailable ? | Oussama | Anvil fournit toujours un receipt. On a simulé un nœud JSON-RPC qui répond null au receipt, et on passe par le vrai client viem. C'est une limite qu'on assume. |
| Pourquoi BigInt et pas des nombres ? | Oussama | Un nombre JavaScript garde environ 16 chiffres exacts. Notre test avec 23 chiffres montre qu'un float perdrait la fin. |
| Le code a-t-il été écrit par l'IA ? | Richard | Oui, en grande partie, avec Claude Code. C'est écrit dans notre journal des prompts. Notre travail : décider, vérifier par les tests et les mesures, et corriger. |
| Comment savez-vous que l'IA s'est trompée ? | Oussama | Par nos tests, pas par relecture : 8 sur 16 pour le code généré, et un test de sécurité (réseau « ethereum ») qui n'aurait rien prouvé. |
| Et la prompt injection ? | Oussama | Aucun LLM ne tourne dans l'application. Le hash est validé par une expression régulière et n'est jamais interprété ; les réseaux sont limités à une liste ; les URL RPC restent sur le serveur. |
| Pourquoi ignorer X-Forwarded-For ? | Oussama | Le client peut l'écrire lui-même, donc changer d'IP à chaque requête. On prend l'adresse réelle de la connexion. |
| Pourquoi pas React ? | Clément | Un seul écran : du HTML/JS simple suffit, et le temps est allé aux tests. |
| Et Sepolia ? | Richard | Prévu dans le code, mais pas testé : il faut une URL RPC, qu'on n'a pas configurée. |
| Le projet est-il reproductible ? | Clément | `npm run package` construit le ZIP ; on l'a extrait et `npm ci` puis `npm test` passent depuis le dossier extrait. |
