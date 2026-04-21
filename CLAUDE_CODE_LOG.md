# Claude Code — Journal des interventions

Ce fichier consigne toutes les actions, modifications, audits et recommandations effectués par Claude Code sur le projet TaskFlow.

Il sert de point de référence unique pour suivre l'évolution technique du projet et faciliter la communication avec l'équipe (Romain, son binôme, et Claude web utilisé comme chef de projet technique).

---

## Convention de format

Chaque intervention est une section datée avec :
- **Date & heure** de l'intervention
- **Demande reçue** (résumé du prompt)
- **Actions effectuées** (fichiers créés / modifiés / supprimés, avec chemins complets)
- **Problèmes identifiés** (le cas échéant, avec gravité : 🔴 haute / 🟡 moyenne / 🟢 mineure)
- **Recommandations** pour la suite
- **Rapport final** (synthèse)

---

## Historique des interventions

---

## 2026-04-21 — Session 1 : Audit & mise en place de la structure documentaire

### Demande reçue

Audit du projet TaskFlow + création de la structure documentaire (README, JOURNAL, CHANGELOG, .env.example, .gitignore, dossiers `docs/`).

### Actions effectuées

**Fichiers créés :**
- `README.md` — Description complète du projet (archi ASCII, stack, structure, install, déploiement, variables d'env, fonctions exposées, licence pédagogique).
- `JOURNAL.md` — Journal de bord structuré en 6 phases + bonus. Phase 4 (Azure Functions) pré-remplie avec les éléments connus (compte Azure for Students, blocages provider Storage, blocage région `westeurope`/`francecentral` → `swedencentral`, conflit de nom `stgtaskflow` → `stgtaskflowrm2026`, adaptation syntaxe v3 → v4). Toutes les autres phases laissées avec sections vides à remplir.
- `CHANGELOG.md` — Format Keep a Changelog v1.1.0 + SemVer, section `[Unreleased]` initialisée.
- `.env.example` — Template documenté des variables attendues : `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, `RESEND_API_KEY`, `UPLOADTHING_SECRET`, `UPLOADTHING_APP_ID`.
- `docs/.gitkeep` et `docs/screenshots/.gitkeep` — Création des dossiers documentaires pour les captures du `JOURNAL.md`.

**Fichiers modifiés :**
- `.gitignore` — Réécriture complète pour un projet Node.js + Azure Functions. Sections claires : Node, secrets/env, Azure Functions, build, IDE, système, tests. Exception explicite `!.env.example` pour préserver le template.

**Fichiers audités (sans modification) :**
- `package.json`, `host.json`, `local.settings.json`, `.funcignore`, `src/functions/notify-assigned.js`.

### Problèmes identifiés

Dans `src/functions/notify-assigned.js` :

1. 🟡 **`getUserInfo` ne vérifie pas `userRes.ok`** ([notify-assigned.js:12](src/functions/notify-assigned.js#L12)) — Si l'admin API Supabase renvoie une erreur, `user.email` sera `undefined` et l'appel Resend échouera avec un message peu clair.
2. 🔴 **`insertNotification` ne vérifie pas le status de la réponse** ([notify-assigned.js:24](src/functions/notify-assigned.js#L24)) — En cas d'échec d'insertion, la fonction renvoie `{ ok: true }` quand même → bug silencieux en prod.
3. 🟡 **Destructuring `const [profile] = await profileRes.json()`** ([notify-assigned.js:18](src/functions/notify-assigned.js#L18)) — Plante si la réponse n'est pas un tableau (cas erreur Supabase = objet `{ message, code, ... }`).
4. 🟢 **`@supabase/supabase-js` et `dotenv` installés mais non utilisés** ([package.json:12-13](package.json#L12-L13)) — Dépendances inutilisées (les appels REST se font via `fetch` natif, et Azure Functions charge automatiquement les variables d'env).
5. 🟢 **`name` et `description` vides dans `package.json`** ([package.json:2](package.json#L2)).

**Risque sécurité (à anticiper avant Phase 6) :** L'endpoint `notify-assigned` est en `authLevel: 'anonymous'`. N'importe qui peut POST un faux payload et déclencher des emails. À sécuriser via un secret Supabase (header custom validé côté fonction).

### Recommandations

Pour clôturer la **Phase 4** :
1. Configurer les App Settings sur Azure (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `RESEND_API_KEY`).
2. Déployer : `func azure functionapp publish fn-taskflow-rm2026`.
3. Créer le Database Webhook côté Supabase sur la table `tasks`, événement `UPDATE`, POST vers l'endpoint.
4. Tester de bout en bout (UPDATE manuel → réception mail → ligne en `notifications`).
5. Vérifier les logs Application Insights pour traquer les erreurs silencieuses.

**Avant déploiement :** corriger les 3 points de robustesse de `notify-assigned.js` listés ci-dessus.

### Rapport final

Structure documentaire conforme aux exigences du TP en place. 6 fichiers créés, 1 fichier modifié, 0 fichier touché côté code applicatif. Prêt pour la phase de corrections + déploiement.

---

## 2026-04-21 — Session 2 : Mise en place du logging + corrections de robustesse

### Demande reçue

1. Créer `CLAUDE_CODE_LOG.md` comme source unique de vérité des interventions.
2. Mentionner ce fichier dans `README.md`.
3. Appliquer 3 corrections ciblées de robustesse dans `src/functions/notify-assigned.js` (vérif `userRes.ok`, vérif `profileRes.ok` + safe destructuring, vérif `res.ok` dans `insertNotification`).
4. Mettre à jour `CHANGELOG.md` (section Fixed) et `JOURNAL.md` (sous-section Phase 4 "Corrections de robustesse post-audit").

### Actions effectuées

**Fichiers créés :**
- `CLAUDE_CODE_LOG.md` — Ce journal d'interventions. Première entrée rétroactive (Session 1 ci-dessus) + entrée de cette session.

**Fichiers modifiés :**

- `src/functions/notify-assigned.js` — 3 corrections ciblées :

  - **Correction 1 — `getUserInfo`, après l'appel `fetch` à `/auth/v1/admin/users/${userId}` :**
    ```javascript
    // Ajout entre la ligne fetch et `const user = await userRes.json()`
    if (!userRes.ok) {
      const errText = await userRes.text()
      throw new Error(`Supabase admin users API failed (${userRes.status}): ${errText.slice(0, 200)}`)
    }
    ```

  - **Correction 2 — `getUserInfo`, remplacement du destructuring profile :**
    ```javascript
    // Avant
    const [profile] = await profileRes.json()

    // Après
    if (!profileRes.ok) {
      const errText = await profileRes.text()
      throw new Error(`Supabase profiles API failed (${profileRes.status}): ${errText.slice(0, 200)}`)
    }
    const profileData = await profileRes.json()
    const profile = Array.isArray(profileData) ? profileData[0] : null
    ```

  - **Correction 3 — `insertNotification`, capture de la réponse + vérification `res.ok` :**
    ```javascript
    // Avant : await fetch(...)
    // Après :
    const res = await fetch(...)
    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`Supabase notifications insert failed (${res.status}): ${errText.slice(0, 200)}`)
    }
    ```

  Aucune dépendance ajoutée. Style CommonJS conservé. Signature et format de réponse HTTP inchangés. Logique métier intacte.

- `README.md` — Ajout de `CLAUDE_CODE_LOG.md` dans la section "Structure du projet" et dans le sommaire.

- `CHANGELOG.md` — Ajout de 4 entrées sous `### Fixed` de la section `[Unreleased]` (3 vérifications de status HTTP + 1 sécurisation du destructuring).

- `JOURNAL.md` — Phase 4 : nouvelle sous-section **"Corrections de robustesse post-audit"** avec liste des 3 corrections et leur raisonnement (éviter les bugs silencieux en prod où la fonction renvoyait 200 alors qu'aucun mail/notification n'avait été créé).

### Problèmes identifiés

*(rien de nouveau — toutes les actions sont des corrections planifiées)*

### Recommandations

- **Tester localement** la fonction après corrections avec un payload qui déclenche volontairement une erreur Supabase (ex: `assigned_to` à un UUID inexistant) pour valider que les nouveaux `throw` remontent bien et que le handler renvoie un 500 propre via le `catch` existant.
- **Phase 4 — prochaine étape immédiate** : configurer les App Settings sur Azure puis déployer (cf. recommandations Session 1).
- **Sécurité webhook** : avant la Phase 6, ajouter une vérification d'un header secret partagé entre Supabase et la fonction (sinon endpoint anonyme = porte ouverte aux abus emails).

### Rapport final

3 corrections ciblées appliquées sans régression de signature, documentation synchronisée sur les 3 axes (CHANGELOG, JOURNAL, CLAUDE_CODE_LOG). Code prêt pour un déploiement Azure plus robuste.

---

## 2026-04-21 — Session 3 : Clôture de la Phase 4

### Demande reçue

Marquer la Phase 4 comme ✅ Terminée dans `JOURNAL.md`. Documenter le test bout en bout validé (UPDATE SQL sur `147dfb82-0837-423b-b9a1-011935e09334` → email reçu sur `r.marcelli31@gmail.com` + ligne insérée dans `notifications`), la commande SQL utilisée, la liste des captures d'écran à déposer, et les blocages supplémentaires rencontrés pendant le déploiement.

### Actions effectuées

**Fichiers modifiés :**

- `JOURNAL.md` — Phase 4 :
  - Statut : `🔄 En cours` → `✅ Terminée`
  - Date de réalisation : `*à compléter (en cours)*` → `2026-04-21`
  - Section "Ce qui a marché" : ajout de 4 puces (config App Settings, déploiement réussi, webhook Supabase créé, test E2E validé avec détails — UUID tâche, email destinataire, vérif logs App Insights).
  - Section "Ce qui a bloqué" : extension du tableau de 4 à 6 lignes, ajout des blocages :
    - Providers `Microsoft.Web` et `Microsoft.Insights` (en plus de `Microsoft.Storage` déjà listé).
    - Azure CLI disparu du `PATH` dans PS VS Code → contournement via terminal CMD Windows.
    - `func azure functionapp publish` renvoyant `Unable to connect to Azure` → résolu via `az login --use-device-code`.
  - Section "Commandes ou code clés" : ajout des commandes de config App Settings, de déploiement, et de la requête SQL de test sur la tâche `147dfb82-0837-423b-b9a1-011935e09334`.
  - Section "Reste à faire" renommée en "Étapes de clôture" avec les 5 cases à cocher passées en `[x]`.
  - Section "Captures d'écran" : remplacement du placeholder par un tableau listant les 4 fichiers attendus dans `docs/screenshots/` (`email_resend.png`, `notification_table.png`, `webhook_supabase.png`, `function_app_azure.png`) avec description du contenu de chacun.

- `CLAUDE_CODE_LOG.md` — Cette nouvelle section.

**Fichiers non touchés (rappel) :** aucun fichier de code applicatif modifié dans cette session — uniquement de la documentation.

### Problèmes identifiés

*(aucun nouveau problème — session de documentation pure)*

### Recommandations

- **Captures d'écran** : à déposer rapidement dans `docs/screenshots/` pour figer la preuve du test E2E avant de passer à la Phase 5 (utile pour le rendu final au prof).
- **UUID de Romain dans la commande SQL** : remplacer le placeholder `<uuid-de-romain>` par la vraie valeur dans `JOURNAL.md` quand tu auras un moment, pour rendre la commande rejouable.
- **Phase 5** : peut démarrer dès maintenant. Penser à la sécurisation du webhook (header secret partagé Supabase ↔ Function) avant la Phase 6 d'intégration.
- **Sécurité ajoutée à la TODO Phase 6** : actuellement l'endpoint reste en `authLevel: 'anonymous'` — le test E2E a marché précisément parce que personne ne connaît l'URL, mais ce n'est pas une protection.

### Rapport final

Phase 4 officiellement clôturée et documentée. JOURNAL synchronisé avec la réalité du déploiement (incluant les 2 blocages CLI/auth résolus). 4 emplacements de captures d'écran réservés pour les preuves visuelles du test E2E.

---

## 2026-04-21 — Session 4 : Audit du travail du binôme (Phases 1, 2, 3)

### Demande reçue

Audit complet et structuré du code livré par le binôme dans `taskflow-client/` (Phases 1, 2, 3 du TP). Vérifier : structure du code, bugs/incohérences, cohérence avec le schéma SQL, compatibilité avec mes Azure Functions (Phase 4), config & dépendances, état du JOURNAL côté binôme. Aucune modification — audit en lecture seule.

### État du repo

**Présent :**
- `taskflow-client/` créé à la racine (cohérent avec ce qui était attendu).
- 14 fichiers JS (5 modules + 6 scripts utilitaires/tests + `integration.js`) + 5 fichiers SQL + `package.json` + `.env.example` + `package-lock.json`.
- Nouveau dossier `img/` à la racine du projet (origine inconnue, probablement assets pour le rendu — non auditė).

**Modifications côté racine apparemment dues au merge :**
- 🔴 **Conflit de merge non résolu dans `README.md`** (ligne 27 : `<<<<<<< HEAD` visible dans le bloc "Architecture"). À résoudre avant tout commit.
- `CHANGELOG.md` réécrit : remplace le format Keep a Changelog par un format simple "version — date — changements". Versions `0.1.0`/`0.2.0`/`0.3.0` ajoutées par le binôme pour ses 3 phases. Les `Fixed` notés en Session 2 ont été perdus dans la réécriture.

### Résumé fichier par fichier

#### Modules SDK (correspondance PDF pages 6-11)

| Fichier                      | Statut | Notes |
|------------------------------|--------|-------|
| `taskflow-client/client.js`  | ✅ OK  | Triple export propre : `supabase` (anon), `supabaseAdmin` (service role nullable si clé absente), `createUserClient()` (utile pour multi-comptes en parallèle). Validation des env vars au boot. |
| `taskflow-client/auth.js`    | ⚠️ À revoir | `signUp` insère manuellement dans `profiles` après le `signUp` Supabase. Workaround du code 23505 (duplicate). Préférable : un trigger SQL `on auth.users insert` côté DB. Fonctionne, mais expose un risque de race condition. |
| `taskflow-client/tasks.js`   | ✅ OK  | 7 fonctions exportées : `getProjectTasks` (avec filtres + jointures profiles/comments count), `createTask`, `updateTaskStatus` (avec validation côté client), `assignTask`, `addComment`, `deleteTask`, `getTask`. Constante `VALID_STATUSES` bien placée. |
| `taskflow-client/realtime.js`| ⚠️ À revoir | `subscribeToProject` couvre tasks+comments+presence. **Problème admis dans le commentaire** : le filtre Realtime sur `comments` n'a pas de `project_id` (le schéma ne propage pas la FK), donc tous les commentaires de tous les projets remontent à tous les abonnés. Le binôme renvoie le filtrage à l'app cliente — fragile pour la Phase 6. |
| `taskflow-client/upload.js`  | ✅ OK  | Double usage propre : `uploadRouter` (FileRouter Uploadthing pour une éventuelle UI) + `uploadFile()`/`deleteFile()` (helpers Node pour scripts). Lazy-init de `UTApi` correct. |

#### Scripts utilitaires & tests

| Fichier                              | Statut | Notes |
|--------------------------------------|--------|-------|
| `taskflow-client/setup-users.js`     | ✅ OK  | Crée alice/bob via admin API (idempotent via `listUsers`). |
| `taskflow-client/seed-members.js`    | ✅ OK  | Upsert profiles + project_members + 2 tâches conditionnelles. |
| `taskflow-client/test-rls.js`        | ✅ OK  | 4 tests (anon → 0 row ; Alice voit ses tâches ; Alice ne peut pas modifier celle de Bob ; notifs isolées). Bien fait. |
| `taskflow-client/alice-watch.js`     | ✅ OK  | Terminal observateur Realtime. SIGINT propre. |
| `taskflow-client/bob-actions.js`     | ✅ OK  | Terminal acteur (createTask → in_progress → addComment → done). Le commentaire `Bob s'auto-assigne` est important : c'est ce qui contourne la policy `tasks_update`. |
| `taskflow-client/inspect-db.js`      | ✅ OK  | Mini-rapport row count par table. |
| `taskflow-client/debug-rls.js`       | 🟢 Mineur | Deux imports séparés depuis le même module (`supabase` et `supabaseAdmin`). Cosmétique. |
| `taskflow-client/integration.js`     | 🔴 Bloquant pour Phase 5 | Script de Phase 6 qui appelle 3 Azure Functions **non encore écrites** : `validate-task`, `project-stats`, `manage-members`. C'est de l'anticipation côté binôme, mais ça veut dire que la Phase 5 (Romain) doit livrer exactement ces 3 endpoints avec ces noms et contrats. Voir détails dans Recommandations. |

#### SQL

| Fichier                          | Statut | Notes |
|----------------------------------|--------|-------|
| `sql/001_schema.sql`             | ✅ OK | 6 tables conformes au PDF, contraintes CHECK propres, trigger `updated_at` sur `tasks`. Tout idempotent (`IF NOT EXISTS`). |
| `sql/002_rls.sql`                | ⚠️ À revoir | Anti-récursion bien pensée et documentée (members_read se limite à `user_id = auth.uid()`). Mais : (a) `tasks_update` permet à un assigné de tout modifier **y compris `assigned_to`** → un assigné peut se réassigner à un autre user, ce qui peut leak des emails via le webhook `notify-assigned`. (b) Pas de policy INSERT sur `notifications` (intentionnel : seul `service_role` insère via Functions — cohérent avec ma Phase 4). |
| `sql/003_seed.sql`               | ✅ OK | Seed propre, lit les UUIDs depuis `auth.users`, ON CONFLICT partout. Suppose qu'alice/bob ont été créés à la main dans le dashboard Supabase ; `setup-users.js` automatise ça via l'admin API. |
| `sql/004_realtime.sql`           | ✅ OK | Active `tasks`/`comments`/`notifications` dans la publication `supabase_realtime` + `REPLICA IDENTITY FULL`. Idempotent. |
| `sql/000_all.sql`                | (non lu) | Vraisemblablement un agrégateur des 4 fichiers ci-dessus. |

### Cohérence avec le schéma SQL

| Vérification | Résultat |
|--------------|----------|
| Statuts `tasks.status` ∈ `{todo, in_progress, review, done}` | ✅ Code et schéma alignés (constante `VALID_STATUSES` dans `tasks.js`). |
| Priorités `tasks.priority` ∈ `{low, medium, high, urgent}` | ✅ Aligné (default `medium` côté code et SQL). |
| Rôles `project_members.role` ∈ `{owner, admin, member}` | ✅ Aligné. |
| Champs utilisés en JS présents dans le schéma | ✅ `title, description, priority, assigned_to, due_date, file_url, file_name, created_by, project_id` — tous existent. |
| Tables référencées en JS | ✅ `profiles, projects, project_members, tasks, comments, notifications` — toutes existent. |

### Compatibilité avec Azure Functions (Phase 4)

Ma fonction `notify-assigned` (rappel) :
1. Lit `auth.users` via admin API → ✅ couvert par `service_role`, RLS bypass.
2. Lit `profiles?id=eq.{uuid}&select=username,full_name` → ✅ colonnes existent.
3. Insère dans `notifications` via REST PostgREST → ✅ colonnes attendues présentes (`user_id, type, title, body, metadata`). Champ `read` (default false) non renseigné = OK.
4. Reçoit un webhook UPDATE sur `tasks` avec `record.assigned_to` → ✅ `REPLICA IDENTITY FULL` activé sur `tasks`, donc `old_record.assigned_to` sera bien présent (sans ça, le `if (newAssignee === oldAssignee)` aurait échoué car `oldAssignee` aurait été `null` en permanence).

**Aucun conflit de schéma. La compat Phase 4 ↔ Phases 1-3 est totale.**

### État du `JOURNAL.md` côté binôme

🔴 **Le binôme n'a RIEN rempli dans `JOURNAL.md`** pour ses Phases 1, 2, 3. Toutes les sections affichent encore `*à compléter*`.

Manquent :
- **Phase 1** : URL projet Supabase, ID projet, choix techniques (gen_random_uuid vs uuid-ossp, etc.), commandes SQL clés, captures (dashboard Supabase, table editor avec les 6 tables, vue ERD).
- **Phase 2** : choix d'architecture RLS (anti-récursion documentée dans le SQL mais pas dans le journal), méthode de test (`test-rls.js`), captures (panneau Auth users, panneau RLS policies, sortie de `test-rls.js`).
- **Phase 3** : choix Uploadthing vs Supabase Storage, gestion du Realtime, captures (Realtime config, sortie alice-watch + bob-actions, dashboard Uploadthing).

Le `CHANGELOG.md` reformaté donne un peu de matière mais reste très synthétique.

### Problèmes identifiés

| # | Gravité | Problème | Localisation |
|---|---------|----------|--------------|
| 1 | 🔴 | Conflit de merge non résolu (`<<<<<<< HEAD`) | `README.md:27` |
| 2 | 🔴 | `integration.js` référence 3 Azure Functions inexistantes (`validate-task`, `project-stats`, `manage-members`) — bloque la Phase 6 tant que Romain n'a pas livré la Phase 5 avec ces noms exacts | `taskflow-client/integration.js` |
| 3 | 🔴 | `JOURNAL.md` Phases 1-3 entièrement vides (rendu pédagogique attendu par le prof) | `JOURNAL.md` |
| 4 | 🟡 | `AZURE_FUNCTIONS_BASE_URL` du `.env.example` binôme = `fn-taskflow.azurewebsites.net` au lieu de `fn-taskflow-rm2026.azurewebsites.net` | `taskflow-client/.env.example:15` |
| 5 | 🟡 | Policy `tasks_update` permet à l'assigné de réécrire `assigned_to` → risque de réassignment évasif déclenchant des emails non désirés via `notify-assigned` | `taskflow-client/sql/002_rls.sql:71-80` |
| 6 | 🟡 | `auth.js signUp` : insertion manuelle dans `profiles` côté client = race possible. Préférable : trigger SQL `on auth.users insert` | `taskflow-client/auth.js:13-18` |
| 7 | 🟡 | `realtime.js` : filtre Realtime sur `comments` ne peut pas inclure `project_id` (FK manquante) → tous les commentaires de tous les projets remontent. Filtrage côté client requis. | `taskflow-client/realtime.js:26-30` |
| 8 | 🟡 | `CHANGELOG.md` racine réécrit : les entrées `Fixed` de la Session 2 (corrections `notify-assigned`) ont été perdues lors du merge | `CHANGELOG.md` |
| 9 | 🟢 | `debug-rls.js` : deux imports séparés depuis `./client.js` (cosmétique) | `taskflow-client/debug-rls.js:3-4` |
| 10 | 🟢 | Policy `members_read` ne montre que ses propres lignes → impossible de lister les membres d'un projet côté client (admis par le binôme, à régler via endpoint serveur en Phase 5) | `taskflow-client/sql/002_rls.sql:47-48` |

### Recommandations

**À faire avant la Phase 5 (Romain) :**
- Résoudre le conflit `README.md` (problème 🔴 #1).
- Lire `integration.js` en détail pour aligner les contrats de la Phase 5 — la Phase 5 doit produire **exactement** ces 3 endpoints :
  - `POST /api/validate-task` — body `{ project_id, title, priority }`, retour `{ valid: bool, task: {...} }`. Doit insérer la tâche après validation.
  - `POST /api/manage-members` — body `{ action, project_id, target_user_id, role }`, requiert un `Authorization: Bearer <token>` Supabase. Doit utiliser le `service_role` côté Function pour bypass RLS sur `members_insert`.
  - `GET /api/project-stats?project_id=...` — retour `{ total_tasks, completion_rate, by_status, overdue_count, active_members }`. Pas d'auth dans le code d'intégration, donc anonyme — à challenger.
- Restaurer les entrées `Fixed` du `CHANGELOG.md` (problème 🟡 #8) ou les fusionner dans une nouvelle section de version.

**À demander au binôme :**
- Remplir les sections Phases 1-3 du `JOURNAL.md` (problème 🔴 #3) — bloquant pour le rendu prof.
- Corriger l'URL dans `taskflow-client/.env.example` (#4).
- Décider du sort de la policy `tasks_update` (#5) : soit ajouter une `WITH CHECK` qui empêche de modifier `assigned_to`, soit expliquer dans le journal que c'est intentionnel.
- (Optionnel) Migrer `signUp` vers un trigger SQL (#6).

**À garder pour la Phase 6 :**
- Le filtrage des comments par projet en Realtime (#7) — soit ajouter `project_id` dénormalisé sur `comments` via trigger, soit accepter le filtrage client.
- La policy `members_read` (#10) — implique que **toute liste de membres dans l'UI doit passer par `manage-members`** ou un nouvel endpoint Function.

### Rapport final

Le binôme a livré un code globalement **propre, bien commenté en français, avec des scripts de test pratiques**. Le SQL est solide (idempotent, anti-récursion documentée), le SDK client couvre toutes les opérations attendues par le PDF. Trois bloquants pour la suite : le **conflit de merge** dans `README.md`, le `JOURNAL.md` **vide pour les Phases 1-3** (rendu prof), et le fait que `integration.js` **dicte le contrat de la Phase 5** en référençant 3 Azure Functions précises (`validate-task`, `project-stats`, `manage-members`). La compatibilité avec ma Phase 4 (`notify-assigned`) est confirmée à 100 % côté schéma et RLS — aucun conflit côté lectures/écritures.

---

## 2026-04-21 — Session 5 : Résolution des bloquants pré-Phase 5

### Demande reçue

Avant d'attaquer le code de la Phase 5, traiter 3 des bloquants identifiés en Session 4 :
1. Résoudre le conflit de merge `README.md`.
2. Restaurer les entrées `Fixed` perdues dans `CHANGELOG.md`.
3. Figer les contrats des 3 endpoints Phase 5 (extraits depuis `taskflow-client/integration.js`) dans un document de référence.

Mettre à jour `JOURNAL.md` (Phase 5 : statut + contrats) et logger dans `CLAUDE_CODE_LOG.md`. Ne pas toucher au code du binôme ni aux policies SQL.

### Actions effectuées

**Fichiers créés :**

- `docs/PHASE_5_CONTRATS.md` — Document de référence figeant les 3 contrats. Pour chaque endpoint : extrait du code appelant dans `integration.js` (avec n° de lignes), méthode HTTP, headers, body/query, format de retour, comportement attendu (validation JWT, vérif RLS, opérations à effectuer), table des codes de retour. Inclut une note ⚠️ sécurité sur `project-stats` actuellement appelé sans Bearer token (à trancher avec Mahylan : laisser anonyme ou exiger un JWT et faire mettre à jour `integration.js`). Termine par une checklist d'implémentation.

**Fichiers modifiés :**

- `README.md` — **Réécriture complète pour résoudre le conflit de merge** :
  - Suppression des marqueurs `<<<<<<< HEAD`, `=======`, `>>>>>>> ec2fb0f...`.
  - Fusion intelligente des deux versions :
    - **HEAD préservé** : sommaire, diagramme architecture (enrichi), structure (enrichie), prérequis, variables d'env, lancement local, déploiement Azure, fonctions exposées (table mise à jour avec les 4 endpoints).
    - **Incoming intégré** : section "Binôme" (Mahylan + Romain), démarrage rapide côté `taskflow-client/`, scripts utilitaires, sécurité, nettoyage `az group delete`.
  - Diagramme architecture mis à jour pour montrer les 4 fonctions (3 marquées `*` = à venir Phase 5) et le SDK client comme composant indépendant.
  - Table "Stack technique" reformatée avec la colonne `Phase` au lieu de `Responsable` (l'info qui-fait-quoi est déplacée dans la nouvelle section `## Binôme`).
  - Structure du projet enrichie pour lister tous les fichiers de `taskflow-client/` (modules SDK, scripts, SQL, package.json) en plus de `src/functions/`.
  - Ajout d'une section "Démarrage rapide" en deux blocs (côté Functions / côté client).
  - Ajout d'une section "Phases du TP" qui liste les 6 phases avec responsables.
  - Tableau "Variables d'environnement" enrichi avec une colonne "Utilisé par" (client / Functions / scripts).
  - Référence vers `docs/PHASE_5_CONTRATS.md` ajoutée dans la table des fonctions Azure.

- `CHANGELOG.md` — Insertion d'une nouvelle section `[0.4.0] — Phase 4 : Notifications email (Azure Functions)` au-dessus de `[0.3.0]`. Sous-rubriques :
  - **Ajouté** : `notify-assigned.js`, provisionnement Azure (RG + Storage + Function App), config App Settings, déploiement, Database Webhook, fichiers de doc (`README`, `JOURNAL`, `CHANGELOG`, `CLAUDE_CODE_LOG`, `.env.example`, `docs/`).
  - **Corrigé** : les 4 entrées perdues lors du merge sont restaurées (vérif `userRes.ok`, vérif `profileRes.ok`, vérif `res.ok` dans `insertNotification`, safe destructuring du profil).
  - Format respecté : "Ajouté"/"Corrigé" en français pour cohérence avec les sections binôme `[0.1.0]`/`[0.2.0]`/`[0.3.0]` qui utilisent du texte simple sans en-tête `### Added`/`### Fixed` à l'anglaise (compromis : on garde des sous-rubriques pour cette release car il y a des corrections à distinguer des ajouts).

- `JOURNAL.md` — Section Phase 5 :
  - Statut : `⏳ Pas commencée` → `🔄 En cours (contrats figés, code à écrire)`.
  - Date : `*à compléter*` → `*en cours depuis 2026-04-21*`.
  - Nouvelle sous-section **"Contrats des endpoints"** avec un tableau récapitulatif des 3 fonctions (méthode, auth, body, retour) + lien vers `docs/PHASE_5_CONTRATS.md`.
  - Nouvelle sous-section **"Bloquants traités en pré-Phase 5"** listant les 3 problèmes Session 4 et leur résolution Session 5.
  - Nouvelle sous-section **"Choix techniques faits"** pré-remplie : pas de SDK Supabase, vérif JWT via REST, service role pour bypass RLS.
  - Sous-section **"URLs / identifiants"** pré-remplie avec les 3 endpoints attendus.

- `CLAUDE_CODE_LOG.md` — Cette section.

### Problèmes identifiés

*(aucun nouveau problème — session de résolution + alignement de docs)*

Note : le `CHANGELOG.md` du binôme utilise un format minimaliste (pas de sous-en-têtes Added/Changed/Fixed). J'ai introduit des sous-rubriques **Ajouté** / **Corrigé** uniquement pour la version `[0.4.0]` car il fallait distinguer les ajouts des corrections. Si Mahylan veut harmoniser, il pourra reformatter — mais la perte d'info était plus grave que la légère incohérence stylistique.

### Recommandations

**Avant d'écrire le code Phase 5 :**
- **Trancher avec Mahylan** la question de l'auth sur `project-stats` (cf. note ⚠️ dans `docs/PHASE_5_CONTRATS.md` §3) : si on choisit l'option B (Bearer requis), il devra mettre à jour `integration.js` pour ajouter un header `Authorization`.
- Confirmer aussi que les noms de réponse côté `validate-task` (`{ valid, task }`) et `project-stats` (`{ total_tasks, completion_rate, by_status, overdue_count, active_members }`) sont définitifs — c'est ce qu'`integration.js` consomme.

**Pendant l'implémentation Phase 5 :**
- Créer un module `src/utils/auth.js` partagé pour la vérification JWT (sera appelé par `validate-task` et `manage-members`) — évite la duplication et facilite l'ajout du secret webhook plus tard.
- Garder le même pattern d'erreur que `notify-assigned` (vérification `res.ok` + throw avec status + extrait body).

**À demander au binôme dès maintenant (rappels Session 4) :**
- Remplir les sections Phases 1-3 de `JOURNAL.md` (livrable prof).
- Corriger l'URL Azure dans `taskflow-client/.env.example:15`.

### Rapport final

3 bloquants pré-Phase 5 résolus : `README.md` fusionné en un document unifié et cohérent, `CHANGELOG.md` enrichi d'une section `[0.4.0]` qui restaure les corrections perdues, et contrats des 3 endpoints Phase 5 figés dans `docs/PHASE_5_CONTRATS.md` (source de vérité unique extraite de `integration.js`). `JOURNAL.md` Phase 5 en mode "En cours, contrats figés". Repo prêt pour démarrer le code de la Phase 5.

---

## 2026-04-21 — Session 6 : Implémentation Phase 5 — 3 fonctions Azure

### Demande reçue

Implémenter les 3 fonctions Azure de la Phase 5 en respectant **strictement** les contrats de `docs/PHASE_5_CONTRATS.md` (figés à partir de `taskflow-client/integration.js`) : `validate-task`, `manage-members`, `project-stats`. Décisions explicites de Romain : `project-stats` reste **anonyme** (choix assumé), **pas de module `src/utils/auth.js`** (duplication volontaire de la vérif JWT dans les 2 endpoints authentifiés). Pas de déploiement dans cette session — Romain le fera après validation.

### Actions effectuées

**Fichiers créés :**

- `src/functions/validate-task.js` — Handler POST, `authLevel: 'anonymous'` (l'auth est gérée manuellement via JWT Supabase). Pipeline :
  1. Extraction du Bearer depuis `request.headers.get('authorization')` (case-insensitive via `toLowerCase()`).
  2. `getUserFromToken(token)` → `GET ${SUPABASE_URL}/auth/v1/user` avec `apikey: SUPABASE_ANON_KEY` + `Authorization: Bearer <token>`. Si `!res.ok` → retourne `null` → 401.
  3. `validatePayload(body)` : `title` string 3-200 chars, `priority` ∈ `{low,medium,high,urgent}`, `project_id` non vide, `due_date` (si présent) date ISO valide et future. Accumule les erreurs → 400 avec `{ valid: false, errors: [...] }`.
  4. `isProjectMember(user.id, project_id)` : `GET .../project_members?...&select=user_id` avec `service_role`. Si 0 lignes → 403.
  5. Insert via `service_role` sur `tasks` avec `Prefer: return=representation`. Retour 201 avec `{ valid: true, task: <inserted[0]> }`.
  - Champs optionnels acceptés : `description` (string), `due_date` (ISO). Passés seulement s'ils sont fournis.

- `src/functions/manage-members.js` — Handler POST. Pipeline :
  1. Bearer + `getUserFromToken` (identique à `validate-task` — duplication assumée).
  2. Validation du body : `action` ∈ `{add, remove, update}`, `project_id` + `target_user_id` requis, `role` validé seulement pour `add`/`update`.
  3. `getMemberRole(caller.id, project_id)` → si `null` ou pas dans `{owner, admin}` → 403.
  4. **Action `add`** : POST `project_members` avec `Prefer: return=representation`. Status 409 de PostgREST (conflit PK) intercepté et renvoyé tel quel.
  5. **Action `remove`** : si la cible est `owner`, `countOwners(project_id)` — si `<= 1` → 403 "Cannot remove the last owner". Sinon DELETE avec `Prefer: return=representation`.
  6. **Action `update`** : PATCH avec `{ role }` sur la ligne `(project_id, target_user_id)`.
  - Retour uniforme : `{ ok: true, member: <row> }` en 200.

- `src/functions/project-stats.js` — Handler GET, anonyme comme spécifié. Pipeline :
  1. `new URL(request.url).searchParams.get('project_id')` → 400 si absent.
  2. `Promise.all` de 2 requêtes parallèles : `tasks?project_id=eq.X&select=status,due_date` et `project_members?project_id=eq.X&select=user_id`.
  3. Calculs JS :
     - `by_status` initialisé avec les 4 statuts à 0 via `reduce`, incrémenté par itération sur `tasks`.
     - `completion_rate` : `total_tasks === 0 ? 0 : Math.round((by_status.done / total_tasks) * 100)`.
     - `overdue_count` : filtrage sur `t.due_date < today && t.status !== 'done'` (comparaison string ISO YYYY-MM-DD — suffit car `due_date` est de type `DATE` côté schéma).
  4. Retour 200 avec l'objet complet attendu par `integration.js` (noms de champs identiques au contrat).

**Fichiers modifiés :**

- `CHANGELOG.md` — Nouvelle section `[0.5.0] — Phase 5 : Logique métier serverless` insérée au-dessus de `[0.4.0]`, avec *Ajouté* listant les 3 fonctions + leurs contrats courts + mention du pattern de robustesse commun hérité de `notify-assigned`.

- `JOURNAL.md` — Phase 5 :
  - Statut : `🔄 En cours (contrats figés, code à écrire)` → `🔄 En cours (code écrit, déploiement en attente)`.
  - Sous-section **"Choix techniques faits"** enrichie : 6 bullets (pas de SDK Supabase, vérif JWT via REST `/auth/v1/user`, service role pour bypass RLS, **duplication JWT assumée**, **`project-stats` anonyme assumée avec motivation du risque négligeable**, respect à la lettre des noms de champs des contrats).
  - Sous-section **"Ce qui a marché"** remplie : syntaxe v4, cohérence avec `notify-assigned`, pas de nouvelle dépendance, pipelines complets pour les 3 fonctions.
  - Sous-section **"Commandes ou code clés"** remplie : 3 commandes `curl` de test local + commande `az` pour ajouter `SUPABASE_ANON_KEY` aux App Settings.
  - Sous-section **"Étapes de clôture"** : 5 cases à cocher (ajout `SUPABASE_ANON_KEY` sur Azure, redéploiement, tests curl prod, E2E via `integration.js`, logs App Insights).

- `CLAUDE_CODE_LOG.md` — Cette section.

**Fichiers non touchés :** `src/functions/notify-assigned.js`, tout `taskflow-client/`, toutes les policies SQL.

### Problèmes identifiés

*(aucun nouveau — session d'implémentation conforme aux contrats)*

Points d'attention notés pour le déploiement :

1. 🟡 **`SUPABASE_ANON_KEY` manquante sur Azure** — présente en local (`local.settings.json`) mais pas encore dans les App Settings de la Function App. Utilisée uniquement par le endpoint `/auth/v1/user`. Romain doit l'ajouter avant `func azure functionapp publish` sinon `validate-task` et `manage-members` renverront 401 en permanence en prod.
2. 🟡 **`project-stats` : `today` calculé en UTC** — `new Date().toISOString().slice(0, 10)` renvoie la date UTC du moment de l'exécution. Sur la frange horaire 22h-minuit heure française, un `due_date` d'aujourd'hui peut être interprété comme "pas encore" (UTC) ou "déjà passé" (local). Acceptable pour le TP, à noter si le comportement doit être strict.
3. 🟢 **Duplication de la vérif JWT** (`getUserFromToken`) entre `validate-task.js` et `manage-members.js` — décision assumée par Romain, refactor à envisager en Phase 6 si un 3ᵉ endpoint auth apparaît.

### Recommandations

**Avant déploiement :**
- Ajouter `SUPABASE_ANON_KEY` sur Azure (commande dans `JOURNAL.md` Phase 5 → "Commandes ou code clés").
- Tester en local avec `func start` puis enchaîner les 3 `curl` de test (commandes dans `JOURNAL.md`) pour valider que chaque fonction renvoie bien les codes attendus (201/200/200).
- Pour `integration.js` en local : exporter `AZURE_FUNCTIONS_BASE_URL=http://localhost:7071/api` puis `node taskflow-client/integration.js`.

**Après déploiement :**
- Tester `integration.js` en prod avec `AZURE_FUNCTIONS_BASE_URL=https://fn-taskflow-rm2026.azurewebsites.net/api`.
- Si tout passe, marquer la Phase 5 ✅ Terminée et passer à la Phase 6 (intégration finale).
- Si `integration.js` remonte des erreurs sur des noms de champs (`valid`, `task`, `ok`, `member`, etc.), revérifier `docs/PHASE_5_CONTRATS.md` — le contrat extrait de `integration.js` est la référence.

**Pour plus tard (Phase 6) :**
- Extraire la vérif JWT dans `src/utils/auth.js` si un 3ᵉ endpoint authentifié apparaît.
- Ajouter un secret partagé sur `notify-assigned` (header custom côté webhook Supabase).
- Décider du sort de la policy `tasks_update` qui autorise la modif de `assigned_to` par l'assigné (cf. Session 4 #5).

### Rapport final

3 fonctions Azure Functions v4 créées en `src/functions/` : `validate-task.js` (144 lignes), `manage-members.js` (165 lignes), `project-stats.js` (69 lignes). Contrats de `docs/PHASE_5_CONTRATS.md` respectés à la lettre (noms de champs, codes de retour, shape des réponses). Pattern de robustesse homogène avec `notify-assigned` (vérif `res.ok` + `throw` + `try/catch` global). Aucune dépendance ajoutée. Documentation synchronisée (`CHANGELOG`, `JOURNAL`, `CLAUDE_CODE_LOG`). Prêt pour tests locaux puis déploiement Azure après ajout de `SUPABASE_ANON_KEY` dans les App Settings.

---

## 2026-04-21 — Session 7 : Clôture de la Phase 5

> *Note : cette section consolide la clôture Phase 5 avec les 6 captures finales déposées dans `docs/screenshots/` et les vrais scénarios de validation joués en prod (qui diffèrent légèrement du brouillon de tests anticipé en cours de session).*

### Demande reçue

Marquer la Phase 5 comme ✅ Terminée dans `JOURNAL.md` avec les 6 captures finales prises en prod le 2026-04-21. Synchroniser `CHANGELOG.md` (note de validation + tableau des tests aligné) et `CLAUDE_CODE_LOG.md` (nouvelle session). Documenter aussi la technique de masquage du JWT dans les captures (`set TOKEN=…` puis interpolation `%TOKEN%` / `$TOKEN`).

### Actions effectuées

**Fichiers modifiés :**

- `JOURNAL.md` — Phase 5 (statut déjà passé en `✅ Terminée` lors de la précédente itération de cette session) :
  - Sous-section **"Ce qui a marché"** : tableau "Tests en production" réécrit avec les **6 lignes finales** (1 ligne par capture) incluant pour chacune le titre du test, qui appelle (rôle), le scénario complet avec résultat exact, et un lien Markdown cliquable vers la capture correspondante. Données réelles : tâche créée par Alice = "Capture ecran Phase 5" id `6bda14c4-…` ; `manage-members` succès = `update` Bob `member` → `admin` (et non un `add` comme initialement anticipé) ; `project-stats` = `{ total_tasks: 14, completion_rate: 21, active_members: 4 }` ; preuve SQL en base. Note de couverture ajoutée : `add` (Session précédente) + `update` (Session 7) + `remove` (logique symétrique non recapturée).
  - Sous-section **"Commandes ou code clés"** : ajout d'un bloc **"Astuce captures d'écran — masquer le JWT"** en deux variantes (Windows CMD avec `set TOKEN=…` + `%TOKEN%` + `^` continuation ; Linux/Mac/Git Bash avec `export TOKEN=…` + `$TOKEN`). Évite de leak un token utilisable dans les screenshots livrés au prof.
  - Sous-section **"Captures d'écran"** : tableau réécrit avec les **6 captures réelles** sous forme de liens Markdown cliquables — `phase-5-fonctions-portail-azure.png`, `phase-5-validate-task-success.png`, `phase-5-manage-members-alice-403.png`, `phase-5-manage-members-mahylan-200.png`, `phase-5-project-stats-result.png`, `phase-5-romain-added-to-project.png`.

- `CHANGELOG.md` — Section `[0.5.0]` :
  - Bannière de validation enrichie : "**✅ Phase testée en production le 2026-04-21** — 4 fonctions opérationnelles… 6 captures de validation déposées dans `docs/screenshots/` (cf. `JOURNAL.md` Phase 5)".
  - Sous-section "Tests en production validés" réécrite avec les 6 lignes alignées sur le tableau du `JOURNAL.md` (mêmes données : tâche `6bda14c4`, `update` Bob → admin, `total_tasks: 14`, etc.).

- `CLAUDE_CODE_LOG.md` — Cette section (consolidation de la Session 7).

**Fichiers non touchés :** les 4 fonctions Azure (validées sans modification), `taskflow-client/`, `README.md`, `docs/PHASE_5_CONTRATS.md`.

### Résumé des 5 tests validés (+ 1 capture d'environnement)

1. **Portail Azure** : 4 fonctions visibles et activées dans `fn-taskflow-rm2026`.
2. **`validate-task` succès** — Alice (member) → tâche `6bda14c4-…` créée, `{ valid: true, task: {…} }`.
3. **`manage-members` sécurité** — Alice (member) tente `add` → 403 `Caller must be owner or admin` (policy `owner/admin`-only confirmée en prod).
4. **`manage-members` succès** — Mahylan (owner) `update` Bob `member` → `admin` → 200 `{ ok: true, member: { role: "admin" } }`.
5. **`project-stats` lecture anonyme** — `{ total_tasks: 14, completion_rate: 21, by_status: {…}, active_members: 4 }` (pas de Bearer requis comme prévu par le contrat).
6. **Preuve en base** — SQL join sur `project_members` confirme : Mahylan = owner, Alice = member, Bob = admin (mis à jour au test 4), Romain = member (ajouté à la session précédente, `joined_at = 13:38:59`).

### Problèmes identifiés

*(aucun — session de clôture documentaire avec captures)*

### Recommandations

**Phase 6 — pour Mahylan, à lancer chez lui :**

```bash
cd taskflow-client
export AZURE_FUNCTIONS_BASE_URL=https://fn-taskflow-rm2026.azurewebsites.net/api
node integration.js
```

Rapport attendu : toutes les étapes du script doivent passer sans `throw`. Notamment :
- `[OK] Alice et Bob connectés`
- `[OK] Projet créé, Bob ajouté via Azure Function` (utilise `manage-members`)
- `[OK] 3 tâches créées via Azure Function` (utilise `validate-task`)
- `[RT]` → 6 événements Realtime reçus par Alice (3 transitions `todo → in_progress` + 3 transitions `in_progress → done`)
- `[STATS FINALES]` → `total_tasks: 3`, `completion_rate: 100`, `by_status: { done: 3 }`, `active_members: 2`
- `[NOTIFS]` → Bob a au moins 3 notifications (1 par tâche assignée, déclenchée par le webhook `notify-assigned`)
- Sortie `═════ FIN — TOUS LES SYSTÈMES FONCTIONNELS ═════`

**Vérifications croisées à faire pendant le run :**
- Logs Application Insights de `fn-taskflow-rm2026` : pas de 4xx/5xx pendant l'exécution.
- Compteur de mails dans le dashboard Resend : +3 envois sur Bob.
- Table `notifications` côté Supabase : +3 lignes pour Bob avec `type = 'task_assigned'`.

**Si erreurs :**
- Comparer la sortie au tableau "Réponse (out)" de chaque endpoint dans `docs/PHASE_5_CONTRATS.md`.
- Vérifier que `integration.js` envoie bien le `Bearer` sur `validate-task` et `manage-members` (le contrat exige une auth, sinon 401).

### Rapport final

Phase 5 entièrement validée et capturée en production : 4 fonctions Azure opérationnelles, 5 scénarios de test joués (incluant 1 test négatif de sécurité), 6 captures déposées dans `docs/screenshots/`. Documentation synchronisée sur les 3 fichiers de référence avec les vraies données de prod (UUIDs, valeurs de stats, résultats exacts). Astuce de masquage du JWT documentée pour la reproductibilité. Le repo est prêt pour la Phase 6 — Mahylan peut lancer `node taskflow-client/integration.js` contre l'URL de prod sans modification supplémentaire côté serveur.

---

## 2026-04-21 — Session 8 : Audit final post-pull (état pré-rendu prof)

### Demande reçue

Audit complet en lecture seule de l'état du repo après pull du dernier travail de Mahylan, qui affirme que la Phase 6 est terminée. Vérifier : statut de chaque phase, présence et cohérence des captures, état du test E2E `integration.js`, intégrité des docs (`README`, `CHANGELOG`, `JOURNAL`, `CLAUDE_CODE_LOG`), absence de secrets/conflits, et produire une checklist go/no-go pour le rendu prof.

### État de chaque phase (lecture du `JOURNAL.md`)

| # | Phase | Statut JOURNAL | Date | Responsable | Captures référencées | Captures présentes | Synthèse |
|---|-------|----------------|------|-------------|----------------------|--------------------|----------|
| 1 | Setup & Modélisation BDD | ✅ Terminée | 2026-04-21 | Mahylan | 1 | 1 ✅ | 6 tables + RLS-compatible, schéma idempotent, lookup par email pour le seed |
| 2 | Auth & RLS | ✅ Terminée | 2026-04-21 | Mahylan | 1 | 1 ✅ | Email/password, 2 clients (anon + admin), policies anti-récursion, `test-rls.js` |
| 3 | CRUD, Uploads & Realtime | ✅ Terminée | 2026-04-21 | Mahylan | 2 | 2 ✅ | SDK complet (tasks, comments, presence), Uploadthing, scripts alice/bob |
| 4 | Notifications email | ✅ Terminée | 2026-04-21 | Romain  | 4 | **3 sur 4 + 3 mismatches de chemin** ⚠️ | `notify-assigned` déployé, webhook Supabase, test E2E mail validé |
| 5 | Logique métier serverless | ✅ Terminée | 2026-04-21 | Romain  | 6 | 6 ✅ | `validate-task` + `manage-members` + `project-stats` testés en prod |
| 6 | Intégration finale | **⏳ Pas commencée** | *à compléter* | À deux | 0 | — | 🔴 **Statut JOURNAL = pas commencée** alors que Mahylan affirme que c'est terminé |
| Bonus | Monitoring & tests de charge | ⏳ Pas commencée | *à compléter* | *à compléter* | 0 | — | Optionnel selon le PDF |

### Vérification de la Phase 6

🔴 **Discordance majeure entre l'affirmation de Mahylan et l'état du repo.**

Faits constatés :

1. **`JOURNAL.md` Phase 6** : statut `⏳ Pas commencée`, toutes les sous-sections marquées `*à compléter*` (lignes 584-612).
2. **`CLAUDE_CODE_LOG.md`** : 7 sessions au total (la dernière étant Session 7 de clôture Phase 5). Aucune Session 8/9 de clôture Phase 6.
3. **`taskflow-client/integration.js`** : timestamp `Apr 21 14:42` — fichier **non modifié depuis le pull initial du 14:42**. Aucune trace d'exécution.
4. **`taskflow-client/`** : aucun fichier de log, output, ou trace de test (`*.log`, `output*.txt`, `integration-result.*` — rien).
5. **`git log --oneline`** : dernier commit = `feat(phase-5): clôture Phase 5 — 3 fonctions Azure testées en prod`. Aucun commit "Phase 6" ou "integration".
6. **`CHANGELOG.md`** : pas de section `[0.6.0]`. La dernière version listée est `[0.5.0]`.
7. Vérifications croisées recommandées en Session 7 (logs App Insights, compteur Resend, table `notifications`) → **aucune trace** d'exécution ou de consignation.

**Conclusion :** soit Mahylan a lancé `integration.js` sans rien commiter ni documenter (et dans ce cas il faut absolument capturer la sortie + remplir la Phase 6 du JOURNAL avant le rendu), soit la Phase 6 n'a effectivement pas été jouée. À clarifier d'urgence avec lui.

### Inventaire complet du repo

**Racine `taskflow/` :**
- `.env.example` (template, sans secret)
- `.funcignore` (exclusions au déploiement Azure)
- `.gitignore` (1733 octets, propre)
- `.git/`, `.vscode/`
- `CHANGELOG.md` (5263 octets, à jour jusqu'à 0.5.0)
- `CLAUDE_CODE_LOG.md` (44571 octets, 7 sessions)
- `JOURNAL.md` (39345 octets, 6 phases + Bonus)
- `README.md` (14990 octets, post-fusion Session 5)
- `host.json`, `local.settings.json` (ignoré par Git ✅), `package.json`, `package-lock.json`
- `node_modules/`, `src/`, `taskflow-client/`, `docs/`

**`src/functions/` (4 Azure Functions) :**
- `notify-assigned.js` (3420 octets — Phase 4)
- `validate-task.js` (4171 octets — Phase 5)
- `manage-members.js` (6484 octets — Phase 5)
- `project-stats.js` (2328 octets — Phase 5)

**`taskflow-client/` (Mahylan) :**
- Modules SDK : `client.js`, `auth.js`, `tasks.js`, `realtime.js`, `upload.js`
- Scripts : `setup-users.js`, `seed-members.js`, `inspect-db.js`, `debug-rls.js`, `test-rls.js`, `alice-watch.js`, `bob-actions.js`
- `integration.js` (5483 octets — script Phase 6, **non modifié depuis 14:42**)
- `package.json`, `package-lock.json`, `.env.example`
- Sous-dossier `sql/` : `000_all.sql`, `001_schema.sql`, `002_rls.sql`, `003_seed.sql`, `004_realtime.sql`

**`docs/` :**
- `.gitkeep`
- `PHASE_5_CONTRATS.md` (8933 octets — créé Session 5)
- `screenshots/`

**`docs/screenshots/` (13 fichiers PNG + .gitkeep) :**

```
phase-1-schema-visualizer.png            73 KB
phase-2-rls-policies.png                 61 KB
phase-3-all-tables-query.png             56 KB
phase-3-tasks-after-bob-actions.png     135 KB
phase-4-email-resend.png                 41 KB
phase-4-notification-in-db.png           40 KB
phase-4-webhook-supabase.png             61 KB
phase-5-fonctions-portail-azure.png      43 KB
phase-5-manage-members-alice-403.png      5 KB
phase-5-manage-members-mahylan-200.png   13 KB
phase-5-project-stats-result.png          8 KB
phase-5-romain-added-to-project.png      29 KB
phase-5-validate-task-success.png        23 KB
```

### Cohérence des références captures

⚠️ **Mismatches détectés sur la Phase 4** (les références dans le JOURNAL ne correspondent pas aux fichiers réels) :

| Référencé dans JOURNAL.md (lignes 422-425) | Présent dans `docs/screenshots/` | Statut |
|--------------------------------------------|----------------------------------|--------|
| `email_resend.png`           | `phase-4-email-resend.png`           | ⚠️ Renommer la référence (ou le fichier) |
| `notification_table.png`     | `phase-4-notification-in-db.png`     | ⚠️ Référence pointe vers un nom inexistant |
| `webhook_supabase.png`       | `phase-4-webhook-supabase.png`       | ⚠️ Renommer la référence |
| `function_app_azure.png`     | **MANQUANT**                          | 🔴 Capture jamais déposée |

Phases 1, 2, 3, 5 : toutes les captures référencées sont présentes ✅. Aucune capture orpheline (présente sans être référencée) — sauf si on considère les 3 fichiers `phase-4-*` comme orphelins par rapport aux noms incorrects référencés.

### Vérification des sessions du `CLAUDE_CODE_LOG.md`

**7 sessions au total** (toutes datées 2026-04-21) :

1. Audit & mise en place de la structure documentaire
2. Mise en place du logging + corrections de robustesse `notify-assigned`
3. Clôture de la Phase 4
4. Audit du travail du binôme (Phases 1, 2, 3)
5. Résolution des bloquants pré-Phase 5 (merge README, CHANGELOG, contrats Phase 5)
6. Implémentation Phase 5 — 3 fonctions Azure
7. Clôture de la Phase 5

Résumé des 3 dernières (Sessions 5, 6, 7) :

- **Session 5** : Conflit de merge `README.md` résolu, entrées `Fixed` du `CHANGELOG.md` restaurées, contrats des 3 endpoints Phase 5 figés dans `docs/PHASE_5_CONTRATS.md`.
- **Session 6** : 3 fonctions `validate-task.js` (144 l), `manage-members.js` (165 l), `project-stats.js` (69 l) écrites en Azure Functions v4 + Node 20 + `fetch` natif. Pattern de robustesse homogène.
- **Session 7** : Phase 5 marquée ✅ Terminée avec 5 tests joués en prod (dont 1 test négatif de sécurité 403 Alice→`add`) + 6 captures déposées + technique de masquage du JWT documentée.

**🔴 Aucune Session 8 de clôture de la Phase 6 n'existe.**

### Checklist de rendu prof

| # | Item | Statut | Commentaire |
|---|------|--------|-------------|
| 1 | 6 phases documentées dans `JOURNAL.md` | ⚠️ | 5 phases sur 6 documentées (Phase 6 vide) |
| 2 | Toutes les captures référencées existent | ⚠️ | 3 mismatches de chemin Phase 4 + 1 capture manquante (`function_app_azure.png`) |
| 3 | `CHANGELOG.md` à jour | ⚠️ | Versions 0.1.0 → 0.5.0 OK ; pas de section 0.6.0 |
| 4 | `README.md` cohérent et à jour | ✅ | Fusionné en Session 5, mentionne les 4 fonctions et `taskflow-client/` |
| 5 | Pas de secret leaké | ✅ | `local.settings.json` bien dans `.gitignore` ligne 22, présent uniquement en local |
| 6 | Pas de conflit de merge non résolu | ✅ | Aucune occurrence de `<<<<<<<` ou `>>>>>>>` dans les fichiers du repo (les `=======` détectés sont des séparateurs visuels dans `.gitignore` et `.env.example`) |
| 7 | Les 4 Azure Functions déployées et fonctionnelles | ✅ | Captures `phase-5-fonctions-portail-azure.png` + 5 tests prod validés en Phase 5 |
| 8 | Test E2E `integration.js` joué avec succès | 🔴 | Aucune trace d'exécution. `integration.js` non modifié, pas de log, pas de commit, JOURNAL Phase 6 vide |
| 9 | Bonus (App Insights, k6) | 🟢 | Optionnel selon PDF — non fait, pas bloquant |

### Problèmes et reliquats

**Bloquants pour le rendu :**

1. 🔴 **Phase 6 entièrement vide dans `JOURNAL.md`** alors que c'est une phase obligatoire du TP. 6 sous-sections marquées `*à compléter*` (lignes 587, 592, 596, 600, 604, 608, 612).
2. 🔴 **Capture Phase 4 `function_app_azure.png` manquante** dans `docs/screenshots/`.

**Incohérences à corriger :**

3. ⚠️ **3 noms de captures Phase 4 incorrects** dans le tableau `JOURNAL.md` lignes 422-425 :
   - `email_resend.png` → devrait être `phase-4-email-resend.png`
   - `notification_table.png` → devrait être `phase-4-notification-in-db.png`
   - `webhook_supabase.png` → devrait être `phase-4-webhook-supabase.png`

**TODO restants (sections "à compléter") :**

- Phase 6 : 6 sous-sections (Choix techniques, URLs, Ce qui a marché, Ce qui a bloqué, Commandes, Captures).
- Bonus : 6 sous-sections + Date + Membre.

### Recommandations finales

**🔴 Critique avant le rendu :**

1. **Clarifier avec Mahylan** : la Phase 6 a-t-elle été réellement exécutée ? Si oui, capturer maintenant : (a) la sortie console complète de `node integration.js` ; (b) une capture App Insights pendant le run ; (c) une capture du compteur Resend (+3 mails) ; (d) une capture de la table `notifications` Supabase (+3 lignes pour Bob avec `type=task_assigned`). Si non : la lancer maintenant.
2. **Remplir la Phase 6 du `JOURNAL.md`** avec : choix d'archi (`integration.js` côté client, JWT Bearer, vérifications croisées), URL de la Function App, sortie du script, blocages éventuels, commandes (`AZURE_FUNCTIONS_BASE_URL=… node integration.js`), captures (3-4 fichiers `phase-6-*.png`).
3. **Ajouter une section `[0.6.0]` dans `CHANGELOG.md`** marquant la phase d'intégration validée.
4. **Logger une Session 8 dans `CLAUDE_CODE_LOG.md`** (clôture Phase 6).

**🟡 Nice to have :**

5. **Corriger les 3 chemins de captures Phase 4** dans le `JOURNAL.md` (substituer les 4 lignes du tableau pour pointer sur les vrais noms `phase-4-*.png`) — ou décider de produire une vraie `function_app_azure.png` (manquante) et renommer les 3 autres pour matcher.
6. **Décider du sort du Bonus** : soit le faire (App Insights vu en prod, ou un mini-test de charge `k6`), soit retirer la section Bonus du `JOURNAL.md` pour ne pas exposer une section vide au prof.
7. Petit tour final dans `JOURNAL.md` pour vérifier qu'il n'y a aucun `*à compléter*` orphelin dans les phases marquées `✅ Terminée`.

**🟢 À ignorer (déjà OK) :**

- Sécurité du repo (pas de secret leaké, `.gitignore` correct).
- Conflits de merge (aucun marqueur résiduel).
- Cohérence stack/code (4 fonctions présentes et déployées, SDK complet, RLS active, contrats respectés).
- `README.md` (déjà très complet et fusionné proprement).

### Rapport final

**État global : ⚠️ NO-GO pour le rendu prof en l'état.** Le repo est techniquement excellent (5 phases sur 6 ✅, 4 Azure Functions opérationnelles, 13 captures déposées, doc abondante et synchronisée), mais **la Phase 6 affichée par Mahylan comme "terminée" n'a aucune trace dans le repo** (`integration.js` non modifié, pas de capture `phase-6-*`, JOURNAL Phase 6 vide, pas de commit Phase 6, pas de Session 8 dans le log). **3 mismatches de chemin + 1 capture manquante** sur la Phase 4 sont à corriger en parallèle. Une fois ces 4 actions critiques faites (clarifier avec Mahylan, remplir Phase 6, corriger Phase 4 captures, ajouter `[0.6.0]` au CHANGELOG), le projet sera prêt pour le rendu.
