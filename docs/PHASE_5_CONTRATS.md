# Phase 5 — Contrats des endpoints Azure Functions

> Ce document fige les **contrats exacts** que les 3 fonctions de la Phase 5 doivent respecter pour que le script `taskflow-client/integration.js` (Phase 6) passe sans modification.
>
> Source de vérité : [`taskflow-client/integration.js`](../taskflow-client/integration.js).

---

## Vue d'ensemble

| Fonction         | Méthode | Auth                  | Phase 6 utilise                          |
| ---------------- | ------- | --------------------- | ---------------------------------------- |
| `validate-task`  | POST    | Bearer (Supabase JWT) | Création des 3 tâches après auth Alice   |
| `manage-members` | POST    | Bearer (Supabase JWT) | Ajout de Bob au projet d'Alice           |
| `project-stats`  | GET     | (anonyme à challenger) | Récupération des stats finales          |

URL de base : `https://fn-taskflow-rm2026.azurewebsites.net/api`

---

## 1. `POST /api/validate-task`

### Appelée depuis `integration.js` (lignes 73-85)

```js
const res = await fetch(`${BASE}/validate-task`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${aliceSession.access_token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ project_id: project.id, title, priority: 'medium' }),
})
const body = await res.json()
if (!res.ok || !body.valid) throw new Error(`validate-task a rejeté : ${JSON.stringify(body)}`)
createdTasks.push(body.task)
```

### Contrat

**Méthode :** `POST`
**Auth :** `Authorization: Bearer <supabase_access_token>` (JWT utilisateur)
**Content-Type :** `application/json`

**Body (in) :**

```json
{
  "project_id": "uuid",
  "title": "string",
  "priority": "low | medium | high | urgent"
}
```

**Réponse (out, 200) :**

```json
{
  "valid": true,
  "task": {
    "id": "uuid",
    "project_id": "uuid",
    "title": "string",
    "status": "todo",
    "priority": "medium",
    "created_by": "uuid",
    "created_at": "iso8601",
    "...": "tous les champs de la table tasks"
  }
}
```

**Réponse (rejet, 4xx) :**

```json
{
  "valid": false,
  "errors": ["raison du rejet 1", "raison du rejet 2"]
}
```

### Comportement attendu

1. **Vérifier** le JWT (extraire l'`user_id` via `supabase.auth.getUser(token)` ou décodage manuel).
2. **Vérifier** que l'utilisateur est membre du projet (`project_members` contient `(project_id, user_id)`).
3. **Valider** le payload : `title` non vide, longueur < 200 ; `priority` ∈ `{low, medium, high, urgent}` ; `project_id` est un UUID valide ; `due_date` (si présent) au format ISO et future.
4. **Si invalide :** retour `400` avec `{ valid: false, errors: [...] }` (le client throw immédiatement).
5. **Si valide :** insérer dans `tasks` (status par défaut `todo`, `created_by` = user du JWT) via `service_role` (bypass RLS), puis retourner `{ valid: true, task: <ligne insérée> }`.

### Codes de retour

| Code | Cas |
|------|-----|
| `200` | Tâche créée |
| `400` | Validation échouée |
| `401` | JWT manquant ou invalide |
| `403` | User pas membre du projet |
| `500` | Erreur Supabase |

---

## 2. `POST /api/manage-members`

### Appelée depuis `integration.js` (lignes 54-67)

```js
const addRes = await fetch(`${BASE}/manage-members`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${aliceSession.access_token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    action: 'add',
    project_id: project.id,
    target_user_id: bobUser.id,
    role: 'member',
  }),
})
if (!addRes.ok) throw new Error(`manage-members: ${addRes.status} ${await addRes.text()}`)
```

### Contrat

**Méthode :** `POST`
**Auth :** `Authorization: Bearer <supabase_access_token>` (JWT du caller — doit être owner/admin du projet)
**Content-Type :** `application/json`

**Body (in) :**

```json
{
  "action": "add | remove | update",
  "project_id": "uuid",
  "target_user_id": "uuid",
  "role": "owner | admin | member"
}
```

**Réponse (out) :** le client ne lit que `res.ok`. Format conseillé pour cohérence :

```json
{
  "ok": true,
  "member": {
    "project_id": "uuid",
    "user_id": "uuid",
    "role": "member",
    "joined_at": "iso8601"
  }
}
```

### Comportement attendu

1. **Vérifier** le JWT et extraire `caller_id`.
2. **Vérifier** que `caller_id` a le rôle `owner` ou `admin` sur `project_id` (via `project_members` en `service_role`).
3. **Selon `action` :**
   - `add` → INSERT dans `project_members` (`project_id, target_user_id, role`). 409 si déjà membre.
   - `remove` → DELETE WHERE `project_id` AND `user_id = target_user_id`. Refuser de supprimer le dernier owner.
   - `update` → UPDATE `role` WHERE `project_id` AND `user_id = target_user_id`.
4. Toutes les opérations en `service_role` (bypass de la policy `members_insert` qui exige `user_id = auth.uid()`).

### Codes de retour

| Code | Cas |
|------|-----|
| `200` | Opération effectuée |
| `400` | Action inconnue ou payload incomplet |
| `401` | JWT manquant ou invalide |
| `403` | Caller pas owner/admin du projet |
| `409` | Conflit (membre déjà présent en `add`) |
| `500` | Erreur Supabase |

---

## 3. `GET /api/project-stats`

### Appelée depuis `integration.js` (lignes 115-122)

```js
const statsRes = await fetch(`${BASE}/project-stats?project_id=${project.id}`)
const stats = await statsRes.json()
console.log('  Tâches        :', stats.total_tasks)
console.log('  Complétion    :', stats.completion_rate + '%')
console.log('  Par statut    :', stats.by_status)
console.log('  En retard     :', stats.overdue_count)
console.log('  Membres actifs:', stats.active_members)
```

### Contrat

**Méthode :** `GET`
**Auth :** *aucune dans le client actuel* — **À CHALLENGER** (cf. note sécurité plus bas).
**Query param :** `project_id` (UUID, requis)

**Réponse (out, 200) :**

```json
{
  "total_tasks": 3,
  "completion_rate": 100,
  "by_status": {
    "todo": 0,
    "in_progress": 0,
    "review": 0,
    "done": 3
  },
  "overdue_count": 0,
  "active_members": 2
}
```

### Comportement attendu

1. Lire `project_id` depuis la query string. Refuser si absent ou non-UUID.
2. Avec `service_role`, calculer en SQL (ou en JS via plusieurs queries) :
   - `total_tasks` : `SELECT count(*) FROM tasks WHERE project_id = $1`
   - `by_status` : `SELECT status, count(*) FROM tasks WHERE project_id = $1 GROUP BY status` (initialiser les 4 statuts à 0)
   - `completion_rate` : `(by_status.done / total_tasks) * 100` arrondi entier (0 si total_tasks = 0)
   - `overdue_count` : `SELECT count(*) FROM tasks WHERE project_id = $1 AND due_date < now() AND status != 'done'`
   - `active_members` : `SELECT count(*) FROM project_members WHERE project_id = $1`

### Codes de retour

| Code | Cas |
|------|-----|
| `200` | Stats retournées |
| `400` | `project_id` manquant ou invalide |
| `404` | Projet inexistant |
| `500` | Erreur Supabase |

### ⚠️ Note sécurité

`integration.js` n'envoie **pas de header Authorization** sur cet endpoint, donc tel quel il sera anonyme et exposera les stats de n'importe quel projet à toute personne connaissant un `project_id`. Deux options :

- **Option A (rapide)** : laisser anonyme, accepter la fuite (les `project_id` sont des UUIDs, hard à deviner).
- **Option B (recommandée)** : exiger un Bearer JWT et vérifier que le caller est membre du projet. Demander à Mahylan de mettre à jour `integration.js` en conséquence.

À trancher au démarrage de la Phase 5.

---

## Conventions transverses

- **Toutes les fonctions** doivent être en syntaxe Azure Functions v4 (`app.http(...)` dans `src/functions/`).
- **Toutes les fonctions** doivent capturer leurs erreurs et retourner un status HTTP propre + un body JSON `{ error: "..." }` plutôt que de laisser fuiter une stack trace.
- **`service_role`** doit être utilisé pour toutes les opérations qui requièrent un bypass RLS (ajout de membres, lecture stats globales). Le JWT utilisateur sert uniquement à identifier le caller, pas à exécuter les requêtes.
- **Tests locaux** : utiliser `func start` puis remplacer `BASE` dans `integration.js` par `http://localhost:7071/api` via `AZURE_FUNCTIONS_BASE_URL`.
- **Sécurité webhook** : penser à ajouter un secret partagé Supabase ↔ Functions sur `notify-assigned` avant la Phase 6.

---

## Checklist d'implémentation Phase 5

- [ ] `src/functions/validate-task.js` créée (avec contrat validé ci-dessus)
- [ ] `src/functions/manage-members.js` créée
- [ ] `src/functions/project-stats.js` créée (option d'auth tranchée avec Mahylan)
- [ ] Tests locaux : `func start` + `node taskflow-client/integration.js` (avec `AZURE_FUNCTIONS_BASE_URL=http://localhost:7071/api`)
- [ ] Déploiement : `func azure functionapp publish fn-taskflow-rm2026`
- [ ] Tests prod : `node taskflow-client/integration.js` avec l'URL Azure
- [ ] Mahylan corrige `taskflow-client/.env.example` pour pointer sur `fn-taskflow-rm2026.azurewebsites.net`
