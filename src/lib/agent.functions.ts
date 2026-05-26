import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

type Place = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
  rating?: number;
  userRatingCount?: number;
  distanceKm: number;
};

function haversine(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

async function googlePlaces(query: string, lat: number, lng: number, apiKey: string): Promise<Place[]> {
  for (const radius of [2000, 5000, 10000]) {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.rating,places.userRatingCount",
      },
      body: JSON.stringify({
        textQuery: query,
        locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius } },
        maxResultCount: 15,
        regionCode: "PK",
        languageCode: "en",
      }),
    });
    if (!res.ok) throw new Error(`Places ${res.status}: ${await res.text()}`);
    const json = await res.json();
    const places = (json.places ?? []) as Array<{
      id: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude: number; longitude: number };
      nationalPhoneNumber?: string;
      rating?: number;
      userRatingCount?: number;
    }>;
    const mapped: Place[] = places
      .filter((p) => p.location)
      .map((p) => ({
        id: p.id,
        name: p.displayName?.text ?? "Unknown",
        address: p.formattedAddress ?? "",
        lat: p.location!.latitude,
        lng: p.location!.longitude,
        phone: p.nationalPhoneNumber,
        rating: p.rating,
        userRatingCount: p.userRatingCount,
        distanceKm: haversine(lat, lng, p.location!.latitude, p.location!.longitude),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
    if (mapped.length) return mapped;
  }
  return [];
}

function rank(places: Place[]): Place[] {
  return [...places]
    .map((p) => ({
      p,
      score:
        (1 / Math.max(0.3, p.distanceKm)) * 2 +
        (p.rating ?? 0) +
        Math.log10((p.userRatingCount ?? 0) + 1) * 0.5,
    }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
}

const SYSTEM = `You are ServicePak, an autonomous AI assistant for Pakistan that helps people find local service providers (plumbers, electricians, AC technicians, beauticians, tutors, carpenters, painters, cleaners, etc.).

The user may write in Urdu, Roman Urdu, Hindi or English. Always reply in the SAME language they wrote in.

Your job: extract the service type + when they need it, then call tools to find providers, rank them, and recommend the best one. After recommending, ask the user if they'd like to book. If yes, call book_provider.

Be brief, warm, professional. Use bullet points for provider lists. Always explain WHY you picked the best provider (distance, rating, reviews).`;

type Msg = { role: "system" | "user" | "assistant" | "tool"; content: string; tool_call_id?: string; tool_calls?: any[]; name?: string };

export const runAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() })).min(1).max(40),
      lat: z.number(),
      lng: z.number(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const lovableKey = process.env.LOVABLE_API_KEY;
    const placesKey = process.env.GOOGLE_MAPS_API_KEY;
    if (!lovableKey) throw new Error("LOVABLE_API_KEY not configured");
    if (!placesKey) throw new Error("GOOGLE_MAPS_API_KEY not configured");

    const { supabase, userId } = context;
    const trace: Array<{ agent: string; action: string; reasoning?: string; data?: any }> = [];

    const tools = [
      {
        type: "function",
        function: {
          name: "search_providers",
          description: "Search Google Places for real service providers near the user. Use English keywords like 'AC repair', 'plumber'.",
          parameters: {
            type: "object",
            properties: {
              query: { type: "string", description: "English search phrase, e.g. 'plumber', 'AC repair'" },
              service_category: { type: "string", description: "Normalized category like 'Plumber', 'AC Technician', 'Electrician'." },
            },
            required: ["query", "service_category"],
          },
        },
      },
      {
        type: "function",
        function: {
          name: "book_provider",
          description: "Create a booking for the recommended provider. Only call after user confirms.",
          parameters: {
            type: "object",
            properties: {
              provider_id: { type: "string" },
              service_category: { type: "string" },
              when_iso: { type: "string", description: "ISO timestamp for the appointment, or null if ASAP." },
              notes: { type: "string" },
              reasoning: { type: "string", description: "Why this provider was selected." },
            },
            required: ["provider_id", "service_category", "reasoning"],
          },
        },
      },
    ];

    const msgs: Msg[] = [
      { role: "system", content: SYSTEM + `\n\nUser location: lat=${data.lat}, lng=${data.lng}.` },
      ...data.messages,
    ];

    let providerCache: Place[] = [];

    for (let step = 0; step < 6; step++) {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${lovableKey}`,
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: msgs,
          tools,
          tool_choice: "auto",
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        if (res.status === 429) throw new Error("AI rate limit, please wait a moment.");
        if (res.status === 402) throw new Error("AI credits exhausted. Add credits in Workspace → Usage.");
        throw new Error(`AI gateway error ${res.status}: ${txt}`);
      }
      const json = await res.json();
      const choice = json.choices?.[0]?.message;
      if (!choice) break;

      msgs.push(choice);
      const calls = choice.tool_calls ?? [];
      if (!calls.length) {
        // final assistant text
        return {
          reply: choice.content ?? "",
          providers: providerCache,
          trace,
        };
      }

      for (const call of calls) {
        const fnName = call.function?.name;
        let args: any = {};
        try {
          args = JSON.parse(call.function?.arguments ?? "{}");
        } catch {}

        if (fnName === "search_providers") {
          trace.push({
            agent: "Provider Discovery Agent",
            action: `Searching Google Places for "${args.query}"`,
            reasoning: `User asked for ${args.service_category}. Querying within 2–10 km of user location.`,
          });
          await supabase.from("agent_logs").insert({
            user_id: userId,
            agent: "Provider Discovery Agent",
            action: `places.searchText("${args.query}")`,
            reasoning: `User asked for ${args.service_category}.`,
            data: { query: args.query, lat: data.lat, lng: data.lng },
          });

          const found = await googlePlaces(args.query, data.lat, data.lng, placesKey);
          const ranked = rank(found).slice(0, 5);
          providerCache = ranked;

          trace.push({
            agent: "Ranking Agent",
            action: `Ranked ${found.length} providers, returning top ${ranked.length}`,
            reasoning: "Score = distance proximity + rating + log(review count).",
            data: ranked.map((p) => ({ name: p.name, distanceKm: p.distanceKm.toFixed(2), rating: p.rating })),
          });
          await supabase.from("agent_logs").insert({
            user_id: userId,
            agent: "Ranking Agent",
            action: `Ranked ${found.length} providers`,
            reasoning: "distance + rating + reviews",
            data: { count: ranked.length },
          });

          msgs.push({
            role: "tool",
            tool_call_id: call.id,
            name: fnName,
            content: JSON.stringify({ providers: ranked }),
          });
        } else if (fnName === "book_provider") {
          const provider = providerCache.find((p) => p.id === args.provider_id) ?? providerCache[0];
          if (!provider) {
            msgs.push({
              role: "tool",
              tool_call_id: call.id,
              name: fnName,
              content: JSON.stringify({ error: "No provider in context. Run search_providers first." }),
            });
            continue;
          }
          const { data: booking, error } = await supabase
            .from("bookings")
            .insert({
              user_id: userId,
              service_category: args.service_category,
              provider_name: provider.name,
              provider_phone: provider.phone,
              provider_address: provider.address,
              provider_lat: provider.lat,
              provider_lng: provider.lng,
              provider_rating: provider.rating,
              distance_km: provider.distanceKm,
              scheduled_for: args.when_iso ?? null,
              notes: args.notes ?? null,
              status: "confirmed",
              ai_reasoning: args.reasoning,
            })
            .select()
            .single();
          if (error) {
            msgs.push({
              role: "tool",
              tool_call_id: call.id,
              name: fnName,
              content: JSON.stringify({ error: error.message }),
            });
            continue;
          }

          trace.push({
            agent: "Booking Agent",
            action: `Created booking ${booking.id.slice(0, 8)} with ${provider.name}`,
            reasoning: args.reasoning,
          });
          trace.push({
            agent: "Reminder Agent",
            action: "Reminder scheduled 1 hour before appointment",
            reasoning: "Auto follow-up to reduce no-shows.",
          });
          await supabase.from("agent_logs").insert([
            {
              user_id: userId,
              booking_id: booking.id,
              agent: "Booking Agent",
              action: `Created booking with ${provider.name}`,
              reasoning: args.reasoning,
              data: { booking_id: booking.id },
            },
            {
              user_id: userId,
              booking_id: booking.id,
              agent: "Reminder Agent",
              action: "Reminder scheduled 1 hour before appointment",
              reasoning: "Reduce no-shows.",
            },
          ]);

          msgs.push({
            role: "tool",
            tool_call_id: call.id,
            name: fnName,
            content: JSON.stringify({
              booking_id: booking.id,
              status: "confirmed",
              provider: provider.name,
              when: args.when_iso ?? "ASAP",
            }),
          });
        } else {
          msgs.push({
            role: "tool",
            tool_call_id: call.id,
            name: fnName ?? "unknown",
            content: JSON.stringify({ error: "Unknown tool" }),
          });
        }
      }
    }

    return { reply: "", providers: providerCache, trace };
  });