import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, MapPin, Calendar, Star, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/bookings")({ component: BookingsPage });

type Booking = {
  id: string;
  service_category: string;
  provider_name: string;
  provider_address: string | null;
  provider_rating: number | null;
  distance_km: number | null;
  scheduled_for: string | null;
  status: string;
  ai_reasoning: string | null;
  created_at: string;
};

function BookingsPage() {
  const [items, setItems] = useState<Booking[] | null>(null);

  useEffect(() => {
    supabase
      .from("bookings")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data }) => setItems((data as Booking[]) ?? []));
  }, []);

  return (
    <div className="mx-auto max-w-md px-5 pt-8">
      <h1 className="text-2xl font-bold">Your bookings</h1>
      <p className="mt-1 text-sm text-muted-foreground">All AI-confirmed appointments</p>

      <div className="mt-5 space-y-3">
        {items === null && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
        {items?.length === 0 && (
          <div className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
            No bookings yet. Ask the AI assistant to book a service.
          </div>
        )}
        {items?.map((b) => (
          <article key={b.id} className="rounded-2xl border bg-card p-4 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{b.service_category}</p>
                <h3 className="font-semibold">{b.provider_name}</h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                <CheckCircle2 className="h-3 w-3" />
                {b.status}
              </span>
            </div>
            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
              {b.provider_address && (
                <p className="flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {b.distance_km?.toFixed(1)} km · {b.provider_address}
                </p>
              )}
              <p className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {b.scheduled_for ? format(new Date(b.scheduled_for), "PPp") : "ASAP"}
              </p>
              {b.provider_rating != null && (
                <p className="flex items-center gap-1">
                  <Star className="h-3 w-3 fill-yellow-500 text-yellow-500" /> {b.provider_rating.toFixed(1)}
                </p>
              )}
            </div>
            {b.ai_reasoning && (
              <p className="mt-3 rounded-lg bg-secondary/60 p-2 text-xs italic text-secondary-foreground">
                AI: {b.ai_reasoning}
              </p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}