import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const { name, mobile, password, role, photoUrl } = await req.json();

    if (!name || !mobile || !password) {
      return new Response(JSON.stringify({ error: "Name, mobile, and password are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const workerEmail = `${mobile}@boutique.worker`;

    // 1. Create the auth user with admin privileges
    const { data: authData, error: authErr } = await admin.auth.admin.createUser({
      email: workerEmail,
      password,
      email_confirm: true,
    });

    if (authErr) {
      // If user already exists, try to sign them in instead
      if (authErr.message.includes("already") || authErr.message.includes("exists")) {
        return new Response(JSON.stringify({ error: "An account with this mobile number already exists. Please sign in instead." }), {
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw authErr;
    }

    const userId = authData.user.id;

    // 2. Create profile with worker role
    const { error: profErr } = await admin.from("profiles").upsert({
      id: userId,
      role: "worker",
      name,
      mobile,
      email: workerEmail,
      photo_url: photoUrl || "",
    });
    if (profErr) console.error("Profile insert error:", profErr.message);

    // 3. Find the single owner
    const { data: ownerProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("role", "owner")
      .limit(1)
      .maybeSingle();

    let workerId: string | null = null;

    if (ownerProfile) {
      // 4. Check if a worker row already exists for this mobile (owner may have pre-created)
      const { data: existingWorker } = await admin
        .from("workers")
        .select("id")
        .eq("mobile", mobile)
        .limit(1)
        .maybeSingle();

      if (existingWorker) {
        // Link auth account to existing worker row
        await admin.from("workers").update({
          auth_user_id: userId,
          photo_url: photoUrl || undefined,
          role: role || undefined,
        }).eq("id", existingWorker.id);
        workerId = existingWorker.id;
      } else {
        // Create new worker row
        const { data: newWorker, error: workerErr } = await admin.from("workers").insert({
          owner_id: ownerProfile.id,
          name,
          mobile,
          role: role || "stitching",
          photo_url: photoUrl || null,
          auth_user_id: userId,
          joining_date: new Date().toISOString().slice(0, 10),
          daily_wage: 0,
          overtime_rate: 0,
          status: "active",
        }).select("id").maybeSingle();

        if (workerErr) console.error("Worker insert error:", workerErr.message);
        workerId = newWorker?.id ?? null;
      }

      // 5. Link profile to worker row
      if (workerId) {
        await admin.from("profiles").update({ worker_id: workerId }).eq("id", userId);
      }
    }

    // 6. Sign in as the new worker to get a session token
    const userClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: session, error: signInErr } = await userClient.auth.signInWithPassword({
      email: workerEmail,
      password,
    });

    if (signInErr) {
      return new Response(JSON.stringify({ error: "Account created but login failed. Please sign in manually." }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      success: true,
      session: session.session,
      user: session.user,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Signup failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
