import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const createBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      service_category: z.string().min(1).max(80),
      provider_id: z.string().min(1).max(200),
      provider_name: z.string().min(1).max(200),
      provider_phone: z.string().max(40).optional().nullable(),
      provider_address: z.string().max(500).optional().nullable(),
      provider_lat: z.number(),
      provider_lng: z.number(),
      provider_rating: z.number().nullable().optional(),
      distance_km: z.number().nullable().optional(),
      scheduled_for: z.string().datetime(),
      notes: z.string().max(500).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const reasoning = `User picked time slot ${data.scheduled_for} for ${data.provider_name}.`;
    const { data: booking, error } = await supabase
      .from("bookings")
      .insert({
        user_id: userId,
        service_category: data.service_category,
        provider_name: data.provider_name,
        provider_phone: data.provider_phone ?? null,
        provider_address: data.provider_address ?? null,
        provider_lat: data.provider_lat,
        provider_lng: data.provider_lng,
        provider_rating: data.provider_rating ?? null,
        distance_km: data.distance_km ?? null,
        scheduled_for: data.scheduled_for,
        notes: data.notes ?? null,
        status: "confirmed",
        ai_reasoning: reasoning,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await supabase.from("agent_logs").insert([
      {
        user_id: userId,
        booking_id: booking.id,
        agent: "Scheduling Agent",
        action: `User scheduled ${data.provider_name} for ${data.scheduled_for}`,
        reasoning,
      },
      {
        user_id: userId,
        booking_id: booking.id,
        agent: "Reminder Agent",
        action: "Reminder scheduled 1 hour before appointment",
        reasoning: "Auto follow-up to reduce no-shows.",
      },
    ]);

    return { booking_id: booking.id };
  });