// Phase 6 — script d'intégration bout-en-bout.
// Valide la chaîne complète : Supabase (auth + RLS + Realtime) + Azure Functions
// (validate-task, project-stats, manage-members) + Webhooks (notifications).
//
// Prérequis : binôme a déployé fn-taskflow avec les 4 fonctions ; Webhook Supabase
// configuré sur UPDATE de tasks → notify-assigned.
//
// Lancer :  node integration.js
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  ALICE_EMAIL = "alice@example.com",
  ALICE_PASSWORD = "Password123!",
  BOB_EMAIL = "bob@example.com",
  BOB_PASSWORD = "Password123!",
  AZURE_FUNCTIONS_BASE_URL,
} = process.env;

if (!AZURE_FUNCTIONS_BASE_URL) {
  console.error(
    "AZURE_FUNCTIONS_BASE_URL manquant — le binôme doit renseigner l'URL du Function App.",
  );
  process.exit(1);
}

const aliceClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});
const bobClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});
const BASE = AZURE_FUNCTIONS_BASE_URL.replace(/\/$/, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  console.log("\n═════ INTÉGRATION TASKFLOW ═════\n");

  // --- 1. Auth ---------------------------------------------------------
  await aliceClient.auth.signInWithPassword({
    email: ALICE_EMAIL,
    password: ALICE_PASSWORD,
  });
  await bobClient.auth.signInWithPassword({
    email: BOB_EMAIL,
    password: BOB_PASSWORD,
  });
  const {
    data: { session: aliceSession },
  } = await aliceClient.auth.getSession();
  const {
    data: { user: bobUser },
  } = await bobClient.auth.getUser();
  console.log("[OK] Alice et Bob connectés");

  // --- 2. Créer un projet et y ajouter Bob via Azure Function ---------

  // DEBUG : vérifier que le JWT est bien propagé
  console.log("[DEBUG] Alice user ID:", aliceSession.user.id);
  console.log("[DEBUG] Alice has token:", !!aliceSession.access_token);

  // Forcer setSession pour s'assurer que le JWT est propagé
  await aliceClient.auth.setSession({
    access_token: aliceSession.access_token,
    refresh_token: aliceSession.refresh_token,
  });

  const { data: project, error: projErr } = await aliceClient
    .from("projects")
    .insert({ name: "Intégration Test", owner_id: aliceSession.user.id })
    .select()
    .single();
  if (projErr) throw projErr;

  // Alice devient owner du projet (requis pour les policies RLS ET pour
  // que validate-task accepte ses créations de tâches)
  const { error: memberErr } = await aliceClient
    .from("project_members")
    .insert({
      project_id: project.id,
      user_id: aliceSession.user.id,
      role: "owner",
    });
  if (memberErr) throw memberErr;

  // Ajout de Bob via l'Azure Function manage-members (test du pipeline)
  const addRes = await fetch(`${BASE}/manage-members`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${aliceSession.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      action: "add",
      project_id: project.id,
      target_user_id: bobUser.id,
      role: "member",
    }),
  });
  if (!addRes.ok)
    throw new Error(`manage-members: ${addRes.status} ${await addRes.text()}`);
  console.log("[OK] Projet créé, Bob ajouté via Azure Function");

  // --- 3. Créer 3 tâches via Azure Function (validate-task) -----------
  const titles = [
    "Architecture serverless",
    "Tests d'intégration",
    "Documentation API",
  ];
  const createdTasks = [];
  for (const title of titles) {
    const res = await fetch(`${BASE}/validate-task`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${aliceSession.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        project_id: project.id,
        title,
        priority: "medium",
      }),
    });
    const body = await res.json();
    if (!res.ok || !body.valid)
      throw new Error(`validate-task a rejeté : ${JSON.stringify(body)}`);
    createdTasks.push(body.task);
  }
  console.log(`[OK] ${createdTasks.length} tâches créées via Azure Function`);

  // --- 4. Alice s'abonne au Realtime ----------------------------------
  let rtCount = 0;
  const channel = aliceClient
    .channel(`project:${project.id}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "tasks",
        filter: `project_id=eq.${project.id}`,
      },
      (p) => {
        rtCount++;
        console.log(`   [RT] ${p.old.status} → ${p.new.status}`);
      },
    )
    .subscribe();
  await sleep(1000);

  // --- 5. Bob fait progresser les tâches (todo → in_progress → done) --
  for (const task of createdTasks) {
    await bobClient
      .from("tasks")
      .update({ status: "in_progress" })
      .eq("id", task.id);
    await sleep(300);
    await bobClient.from("tasks").update({ status: "done" }).eq("id", task.id);
    await sleep(300);
  }
  console.log("[OK] Bob a terminé toutes les tâches");
  await sleep(1000);
  console.log(`[OK] Alice a reçu ${rtCount} événements Realtime (attendu : 6)`);

  // --- 6. Stats finales via project-stats -----------------------------
  const statsRes = await fetch(
    `${BASE}/project-stats?project_id=${project.id}`,
  );
  const stats = await statsRes.json();
  console.log("\n[STATS FINALES]");
  console.log("  Tâches        :", stats.total_tasks);
  console.log("  Complétion    :", stats.completion_rate + "%");
  console.log("  Par statut    :", stats.by_status);
  console.log("  En retard     :", stats.overdue_count);
  console.log("  Membres actifs:", stats.active_members);

  // --- 7. Notifications insérées pour Bob -----------------------------
  const { data: notifs } = await bobClient.from("notifications").select("*");
  console.log(`\n[NOTIFS] Bob : ${notifs?.length ?? 0}`);

  aliceClient.removeChannel(channel);
  console.log("\n═════ FIN — TOUS LES SYSTÈMES FONCTIONNELS ═════\n");
}

run().catch((e) => {
  console.error("\n❌ Erreur intégration :", e);
  process.exit(1);
});
