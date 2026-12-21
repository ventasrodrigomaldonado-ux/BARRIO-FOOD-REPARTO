import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function b64url(input: Uint8Array | string) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function firebaseAccessToken(serviceAccount: any) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const pem = serviceAccount.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const keyBytes = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", keyBytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const unsigned = header + "." + claim;
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const assertion = unsigned + "." + b64url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error_description || data.error || "No se pudo autenticar con Firebase");
  return data.access_token as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Autenticación requerida" }, 401);
  const userClient = createClient(url, anon);
  // In an Edge Function there is no browser session storage. Pass the caller's
  // bearer token explicitly; getUser() without it looks for a local session.
  const accessToken = authHeader.slice("Bearer ".length).trim();
  const { data: auth, error: authError } = await userClient.auth.getUser(accessToken);
  if (authError || !auth.user) {
    console.error("bfd-send-push auth validation failed:", authError?.message || "user missing");
    return json({ error: "Sesión inválida" }, 401);
  }
  const admin = createClient(url, serviceKey);
  let input: any;
  try { input = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  const eventType = String(input.event_type || "");
  const uid = auth.user.id;
  const serviceId = String(input.service_id || "");
  const proposalId = String(input.proposal_id || "");
  if (!["service_published", "proposal_sent", "proposal_accepted", "proposal_rejected", "chat_message", "delivery_assigned", "delivery_completed"].includes(eventType)) {
    return json({ error: "Evento no permitido" }, 400);
  }

  let service: any = null;
  let proposal: any = null;
  let recipients: string[] = [];
  let title = "Barrio Food Reparto";
  let body = "Tienes una actualización de tu servicio.";
  let targetServiceId = serviceId;

  if (proposalId) {
    const result = await admin.from("bfd_delivery_proposals")
      .select("id,service_id,courier_id,courier_user_id,status,courier_name")
      .eq("id", proposalId).maybeSingle();
    if (result.error || !result.data) return json({ error: "Propuesta no encontrada" }, 404);
    proposal = result.data;
    targetServiceId = proposal.service_id;
  }
  if (targetServiceId) {
    const result = await admin.from("bfd_delivery_services")
      .select("id,folio,restaurant_id,branch_id,requested_by,courier_id,status,zone")
      .eq("id", targetServiceId).maybeSingle();
    if (result.error || !result.data) return json({ error: "Servicio no encontrado" }, 404);
    service = result.data;
  }

  const members = async () => {
    const q = await admin.from("bfd_restaurant_members").select("user_id")
      .eq("restaurant_id", service.restaurant_id).eq("is_active", true)
      .or(service.branch_id ? "branch_id.is.null,branch_id.eq." + service.branch_id : "branch_id.is.null");
    return (q.data || []).map((x: any) => x.user_id).filter(Boolean);
  };
  const courierUser = async (courierId: string) => {
    const q = await admin.from("bfd_couriers").select("auth_user_id").eq("id", courierId).maybeSingle();
    return q.data?.auth_user_id ? [q.data.auth_user_id] : [];
  };
  const isMember = async () => {
    const q = await admin.from("bfd_restaurant_members").select("id")
      .eq("user_id", uid).eq("restaurant_id", service.restaurant_id).eq("is_active", true)
      .or(service.branch_id ? "branch_id.is.null,branch_id.eq." + service.branch_id : "branch_id.is.null").limit(1);
    return !!q.data?.length;
  };
  const isCourier = async () => {
    const q = await admin.from("bfd_couriers").select("id")
      .eq("auth_user_id", uid).eq("id", service.courier_id || proposal?.courier_id).limit(1);
    return !!q.data?.length;
  };

  switch (eventType) {
    case "service_published": {
      if (!service || service.requested_by !== uid || !(await isMember())) return json({ error: "No autorizado" }, 403);
      const q = await admin.from("bfd_couriers").select("auth_user_id")
        .eq("availability_status", "available").not("auth_user_id", "is", null)
        .gt("last_seen_at", new Date(Date.now() - 90000).toISOString());
      recipients = (q.data || []).map((x: any) => x.auth_user_id);
      title = "Nuevo servicio disponible";
      body = "Hay un nuevo reparto esperando propuestas.";
      break;
    }
    case "proposal_sent": {
      if (!proposal || proposal.courier_user_id !== uid) return json({ error: "No autorizado" }, 403);
      recipients = await members();
      title = "Nueva propuesta de repartidor";
      body = (proposal.courier_name || "Un repartidor") + " envió una propuesta para " + service.folio + ".";
      break;
    }
    case "proposal_accepted":
    case "proposal_rejected": {
      if (!proposal || !(await isMember())) return json({ error: "No autorizado" }, 403);
      recipients = proposal.courier_user_id ? [proposal.courier_user_id] : await courierUser(proposal.courier_id);
      title = eventType === "proposal_accepted" ? "¡Propuesta aceptada!" : "Propuesta no seleccionada";
      body = eventType === "proposal_accepted" ? "El restaurante te asignó el servicio " + service.folio + "." : "El restaurante respondió a tu propuesta.";
      break;
    }
    case "delivery_assigned": {
      if (!service || !(await isMember())) return json({ error: "No autorizado" }, 403);
      recipients = service.courier_id ? await courierUser(service.courier_id) : [];
      title = "Tienes un reparto asignado";
      body = "El servicio " + service.folio + " fue asignado a ti.";
      break;
    }
    case "delivery_completed": {
      if (!service || !(await isCourier())) return json({ error: "No autorizado" }, 403);
      recipients = await members();
      title = "Entrega completada";
      body = "El repartidor confirmó la entrega " + service.folio + ".";
      break;
    }
    case "chat_message": {
      if (!service) return json({ error: "Servicio requerido" }, 400);
      const [member, courier] = await Promise.all([isMember(), isCourier()]);
      if (!member && !courier) return json({ error: "No autorizado" }, 403);
      recipients = member
        ? (service.courier_id ? await courierUser(service.courier_id) : (proposal?.courier_user_id ? [proposal.courier_user_id] : []))
        : await members();
      title = "Nuevo mensaje de reparto";
      body = "Tienes un mensaje nuevo sobre el servicio " + service.folio + ".";
      break;
    }
  }

  recipients = [...new Set(recipients.filter((id) => id && id !== uid))];
  if (!recipients.length) return json({ ok: true, sent: 0, reason: "No hay destinatarios activos" });
  const tokenRows = await admin.from("bfd_notification_tokens").select("token,user_id").in("user_id", recipients);
  if (tokenRows.error) return json({ error: tokenRows.error.message }, 500);
  if (!tokenRows.data?.length) return json({ ok: true, sent: 0, reason: "Los destinatarios aún no han registrado un dispositivo" });

  const rawAccount = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (!rawAccount) return json({ error: "Falta configurar FIREBASE_SERVICE_ACCOUNT_JSON en los secretos de Supabase" }, 503);
  let account: any;
  try { account = JSON.parse(rawAccount); } catch { return json({ error: "FIREBASE_SERVICE_ACCOUNT_JSON no es JSON válido" }, 500); }
  const accessToken = await firebaseAccessToken(account);
  const results = await Promise.all(tokenRows.data.map(async (row: any) => {
    const response = await fetch("https://fcm.googleapis.com/v1/projects/" + account.project_id + "/messages:send", {
      method: "POST",
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token: row.token,
          notification: { title, body },
          data: { event_type: eventType, service_id: targetServiceId || "", folio: service?.folio || "" },
          android: { priority: "HIGH", notification: { sound: "default" } },
        },
      }),
    });
    return { ok: response.ok, status: response.status, user_id: row.user_id };
  }));
  const invalid = results.filter((x) => !x.ok && (x.status === 404 || x.status === 400));
  if (invalid.length) {
    const invalidTokens = tokenRows.data
      .filter((row: any) => invalid.some((item) => item.user_id === row.user_id))
      .map((row: any) => row.token);
    if (invalidTokens.length) await admin.from("bfd_notification_tokens").delete().in("token", invalidTokens);
  }
  return json({ ok: true, sent: results.filter((x) => x.ok).length, failed: results.filter((x) => !x.ok).length });
});