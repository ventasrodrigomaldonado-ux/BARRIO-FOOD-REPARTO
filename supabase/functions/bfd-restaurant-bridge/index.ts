import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-bfd-source-key, x-bfd-source-system",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

let cachedIdentity: { sourceSystem: string; restaurantId: string; branchId: string; userId: string } | null = null;

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function clean(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}
function fail(message: string, status = 400) {
  return json({ ok: false, error: message }, status);
}

async function integrationUser(admin: any, sourceSystem: string, restaurantId: string, branchId: string): Promise<string> {
  if (cachedIdentity && cachedIdentity.sourceSystem === sourceSystem &&
      cachedIdentity.restaurantId === restaurantId && cachedIdentity.branchId === branchId) {
    return cachedIdentity.userId;
  }

  const { data: listed, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) throw listError;
  let user = (listed?.users || []).find((candidate: any) =>
    candidate.user_metadata?.bfd_integration_source === sourceSystem &&
    candidate.user_metadata?.bfd_restaurant_id === restaurantId
  );

  if (!user) {
    const safeSource = sourceSystem.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 50);
    const email = "integration+" + safeSource + "@invalid.example";
    const password = crypto.randomUUID() + "-" + crypto.randomUUID();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        account_type: "restaurant",
        full_name: "Integración de restaurante",
        bfd_integration_source: sourceSystem,
        bfd_restaurant_id: restaurantId,
      },
    });
    if (error || !data?.user) throw error || new Error("No se pudo crear la identidad de integración.");
    user = data.user;
  }

  const { data: membership, error: memberReadError } = await admin
    .from("bfd_restaurant_members")
    .select("id")
    .eq("user_id", user.id)
    .eq("restaurant_id", restaurantId)
    .eq("branch_id", branchId)
    .eq("is_active", true)
    .maybeSingle();
  if (memberReadError) throw memberReadError;

  if (!membership) {
    const { error: memberWriteError } = await admin.from("bfd_restaurant_members").upsert({
      user_id: user.id,
      restaurant_id: restaurantId,
      branch_id: branchId,
      member_role: "operator",
      is_active: true,
    }, { onConflict: "user_id,restaurant_id,branch_id" });
    if (memberWriteError) throw memberWriteError;
  }

  cachedIdentity = { sourceSystem, restaurantId, branchId, userId: user.id };
  return user.id;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("Método no permitido.", 405);

  const sourceKey = req.headers.get("x-bfd-source-key") || "";
  const sourceSystem = clean(req.headers.get("x-bfd-source-system"), 80);
  if (sourceKey.length < 24 || sourceSystem.length < 2) return fail("Credenciales de integración no válidas.", 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return fail("Servicio central no configurado.", 503);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return fail("JSON no válido."); }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: integration, error: integrationError } = await admin
    .from("bfd_integration_sources")
    .select("restaurant_id")
    .eq("source_system", sourceSystem)
    .eq("source_key_hash", await sha256(sourceKey))
    .eq("is_active", true)
    .maybeSingle();
  if (integrationError || !integration) return fail("Integración no autorizada.", 401);

  const restaurantId = integration.restaurant_id;
  const branchId = clean(input.branch_id, 80);
  if (!branchId) return fail("Falta configurar la sucursal de integración.");
  const { data: branch, error: branchError } = await admin
    .from("bfd_branches")
    .select("id")
    .eq("id", branchId)
    .eq("restaurant_id", restaurantId)
    .eq("is_active", true)
    .maybeSingle();
  if (branchError || !branch) return fail("La sucursal no pertenece al restaurante o está inactiva.", 409);

  const { data: restaurant, error: restaurantError } = await admin
    .from("bfd_restaurants")
    .select("id,listing_status")
    .eq("id", restaurantId)
    .maybeSingle();
  if (restaurantError || !restaurant || restaurant.listing_status !== "published") {
    return fail("El restaurante no está publicado en Barrio Food.", 409);
  }

  try {
    const actorId = await integrationUser(admin, sourceSystem, restaurantId, branchId);
    const action = clean(input.action, 40);

    if (action === "create_service") {
      const destination = clean(input.destination, 240);
      const customerName = clean(input.customer_name, 100);
      const customerPhone = clean(input.customer_phone, 20);
      const zone = clean(input.zone, 120);
      const details = clean(input.details, 1000);
      const ready = Number(input.ready_in_minutes ?? 0);
      const offered = Number(input.offered_amount ?? 0);
      if (destination.length < 4 || !Number.isFinite(ready) || ready < 0 || ready > 240 ||
          !Number.isFinite(offered) || offered < 0) return fail("Datos de solicitud incompletos o no válidos.");
      const { data: service, error } = await admin.from("bfd_delivery_services").insert({
        restaurant_id: restaurantId,
        branch_id: branchId,
        requested_by: actorId,
        destination,
        zone: zone || null,
        details: details || null,
        ready_in_minutes: Math.round(ready),
        offered_amount: offered,
        status: "published",
        customer_name: customerName || null,
        customer_phone: customerPhone || null,
      }).select("id,folio,status,destination,zone,details,ready_in_minutes,offered_amount,created_at").single();
      if (error) throw error;
      return json({ ok: true, service, integration_user_id: actorId });
    }

    if (action === "list_services") {
      const { data: services, error } = await admin.from("bfd_delivery_services")
        .select("id,folio,destination,zone,details,ready_in_minutes,offered_amount,status,courier_id,accepted_by,accepted_at,completed_at,created_at,customer_name,customer_phone")
        .eq("restaurant_id", restaurantId)
        .eq("branch_id", branchId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      const ids = (services || []).map((s: any) => s.id);
      let proposals: any[] = [];
      let unread: any[] = [];
      if (ids.length) {
        const [proposalResult, unreadResult] = await Promise.all([
          admin.from("bfd_delivery_proposals")
            .select("id,service_id,courier_id,eta_minutes,proposed_amount,note,status,created_at,courier_name")
            .in("service_id", ids)
            .order("created_at", { ascending: false }),
          admin.from("bfd_delivery_messages")
            .select("id,service_id")
            .in("service_id", ids)
            .neq("sender_user_id", actorId)
            .is("read_at", null),
        ]);
        if (proposalResult.error) throw proposalResult.error;
        if (unreadResult.error) throw unreadResult.error;
        proposals = proposalResult.data || [];
        unread = unreadResult.data || [];
      }
      const unreadByService: Record<string, number> = {};
      for (const row of unread) unreadByService[row.service_id] = (unreadByService[row.service_id] || 0) + 1;
      return json({
        ok: true,
        services: (services || []).map((s: any) => ({ ...s, unread_count: unreadByService[s.id] || 0 })),
        proposals,
        unread_count: unread.length,
        integration_user_id: actorId,
      });
    }

    if (action === "list_messages" || action === "send_message") {
      const serviceId = clean(input.service_id, 80);
      if (!serviceId) return fail("Falta service_id.");
      const { data: service, error: serviceError } = await admin.from("bfd_delivery_services")
        .select("id,status")
        .eq("id", serviceId)
        .eq("restaurant_id", restaurantId)
        .eq("branch_id", branchId)
        .maybeSingle();
      if (serviceError || !service) return fail("Servicio no encontrado para este restaurante.", 404);

      if (action === "list_messages") {
        const { data: messages, error } = await admin.from("bfd_delivery_messages")
          .select("id,sender_user_id,body,message_type,created_at,read_at")
          .eq("service_id", serviceId)
          .order("created_at", { ascending: true })
          .limit(300);
        if (error) throw error;
        const { error: markError } = await admin.from("bfd_delivery_messages")
          .update({ read_at: new Date().toISOString() })
          .eq("service_id", serviceId)
          .neq("sender_user_id", actorId)
          .is("read_at", null);
        if (markError) throw markError;
        return json({ ok: true, messages: messages || [], integration_user_id: actorId, service_status: service.status });
      }

      if (!["assigned", "picked_up", "in_transit"].includes(service.status)) return fail("El chat permite enviar mensajes mientras la entrega está activa. El historial permanece disponible al finalizar.", 409);
      const body = clean(input.body, 2000);
      if (!body) return fail("Escribe un mensaje antes de enviarlo.");
      const { data: message, error } = await admin.from("bfd_delivery_messages").insert({
        service_id: serviceId,
        sender_user_id: actorId,
        body,
        message_type: "text",
      }).select("id,sender_user_id,body,message_type,created_at,read_at").single();
      if (error) throw error;
      return json({ ok: true, message, integration_user_id: actorId });
    }

    if (action === "accept_proposal") {
      const proposalId = clean(input.proposal_id, 80);
      if (!proposalId) return fail("Falta proposal_id.");
      const { data: proposal, error: proposalError } = await admin.from("bfd_delivery_proposals")
        .select("id,service_id,courier_id,courier_user_id,proposed_amount,status")
        .eq("id", proposalId)
        .eq("status", "pending")
        .maybeSingle();
      if (proposalError || !proposal) return fail("La propuesta ya no está disponible.", 409);
      const { data: service, error: serviceError } = await admin.from("bfd_delivery_services")
        .select("id,status,courier_id")
        .eq("id", proposal.service_id)
        .eq("restaurant_id", restaurantId)
        .eq("branch_id", branchId)
        .maybeSingle();
      if (serviceError || !service || service.status !== "published" || service.courier_id) {
        return fail("El servicio ya fue asignado o dejó de estar disponible.", 409);
      }
      const { data: courier, error: courierError } = await admin.from("bfd_couriers")
        .select("id,auth_user_id,availability_status,last_seen_at")
        .eq("id", proposal.courier_id)
        .eq("auth_user_id", proposal.courier_user_id)
        .eq("availability_status", "available")
        .gt("last_seen_at", new Date(Date.now() - 90000).toISOString())
        .maybeSingle();
      if (courierError || !courier) return fail("El repartidor ya no está conectado o disponible.", 409);

      const { data: assigned, error: assignError } = await admin.from("bfd_delivery_services")
        .update({
          status: "assigned",
          courier_id: courier.id,
          accepted_by: courier.auth_user_id,
          accepted_at: new Date().toISOString(),
          offered_amount: proposal.proposed_amount,
        })
        .eq("id", service.id)
        .eq("status", "published")
        .is("courier_id", null)
        .select("id,folio,status,courier_id,accepted_at,offered_amount")
        .maybeSingle();
      if (assignError || !assigned) return fail("No se pudo asignar; otro proceso pudo tomar el servicio.", 409);

      const [courierUpdate, proposalAccept, proposalReject, systemMessage] = await Promise.all([
        admin.from("bfd_couriers").update({ availability_status: "busy", updated_at: new Date().toISOString() }).eq("id", courier.id),
        admin.from("bfd_delivery_proposals").update({ status: "accepted", updated_at: new Date().toISOString() }).eq("id", proposal.id),
        admin.from("bfd_delivery_proposals").update({ status: "rejected", updated_at: new Date().toISOString() }).eq("service_id", service.id).neq("id", proposal.id).eq("status", "pending"),
        admin.from("bfd_delivery_messages").insert({
          service_id: service.id,
          sender_user_id: actorId,
          body: "Servicio asignado. Esta conversación es privada para el restaurante y el repartidor.",
          message_type: "system",
        }),
      ]);
      for (const result of [courierUpdate, proposalAccept, proposalReject, systemMessage]) {
        if (result.error) throw result.error;
      }
      return json({ ok: true, service: assigned, integration_user_id: actorId });
    }

    return fail("Acción no reconocida.");
  } catch (error) {
    console.error("bfd-restaurant-bridge:", error);
    return fail(error instanceof Error ? error.message : "Error interno del servicio.", 500);
  }
});