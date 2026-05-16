import { createFileRoute, useNavigate, useSearch, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { useServerFn } from "@tanstack/react-start";
import { createBooking } from "@/lib/bookings.functions";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { ArrowLeft, Loader2, MapPin, Star, CalendarDays, Clock } from "lucide-react";
import { toast } from "sonner";
import { format, addDays, isBefore, startOfDay } from "date-fns";

const searchSchema = z.object({ id: z.string() });

export const Route = createFileRoute("/_authenticated/schedule")({
  component: SchedulePage,
  validateSearch: searchSchema,
});

type StashedProvider = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
  rating?: number;
  distanceKm: number;
  service_category: string;
};

const SLOT_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

function SchedulePage() {
  const { id } = useSearch({ from: "/_authenticated/schedule" });
  const navigate = useNavigate();
  const createBookingFn = useServerFn(createBooking);

  const [provider, setProvider] = useState<StashedProvider | null>(null);
  const [date, setDate] = useState<Date>(() => startOfDay(new Date()));
  const [slot, setSlot] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(`provider:${id}`);
      if (raw) setProvider(JSON.parse(raw));
    } catch {}
  }, [id]);

  const now = new Date();
  const availableSlots = useMemo(() => {
    const sameDay = startOfDay(date).getTime() === startOfDay(now).getTime();
    return SLOT_HOURS.filter((h) => !sameDay || h > now.getHours());
  }, [date, now]);

  const confirm = async () => {
    if (!provider || slot == null) return;
    setBusy(true);
    const when = new Date(date);
    when.setHours(slot, 0, 0, 0);
    try {
      await createBookingFn({
        data: {
          service_category: provider.service_category,
          provider_id: provider.id,
          provider_name: provider.name,
          provider_phone: provider.phone ?? null,
          provider_address: provider.address ?? null,
          provider_lat: provider.lat,
          provider_lng: provider.lng,
          provider_rating: provider.rating ?? null,
          distance_km: provider.distanceKm,
          scheduled_for: when.toISOString(),
          notes: notes.trim() || null,
        },
      });
      toast.success("Booking confirmed!");
      navigate({ to: "/bookings" });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not create booking");
    } finally {
      setBusy(false);
    }
  };

  if (!provider) {
    return (
      <div className="mx-auto max-w-md px-5 pt-8">
        <p className="text-sm text-muted-foreground">
          Provider details expired. Please pick again from the chat.
        </p>
        <Button asChild className="mt-4">
          <Link to="/chat">Back to chat</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-5 pb-24 pt-6">
      <button
        onClick={() => navigate({ to: "/chat" })}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      <h1 className="text-2xl font-bold">Pick a time</h1>
      <p className="mt-1 text-sm text-muted-foreground">Choose when you'd like the visit.</p>

      <div className="mt-4 rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {provider.service_category}
            </p>
            <h2 className="font-semibold">{provider.name}</h2>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="h-3 w-3" />
              {provider.distanceKm.toFixed(1)} km · {provider.address}
            </p>
          </div>
          {provider.rating != null && (
            <span className="flex shrink-0 items-center gap-1 rounded-md bg-yellow-100 px-1.5 py-0.5 text-xs font-medium text-yellow-900">
              <Star className="h-3 w-3 fill-current" />
              {provider.rating.toFixed(1)}
            </span>
          )}
        </div>
      </div>

      <section className="mt-5">
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <CalendarDays className="h-4 w-4" /> Date
        </h3>
        <div className="rounded-2xl border bg-card p-1 shadow-sm">
          <Calendar
            mode="single"
            selected={date}
            onSelect={(d) => {
              if (d) {
                setDate(d);
                setSlot(null);
              }
            }}
            disabled={(d) =>
              isBefore(startOfDay(d), startOfDay(new Date())) ||
              isBefore(addDays(new Date(), 30), d)
            }
            initialFocus
            className="p-3 pointer-events-auto"
          />
        </div>
      </section>

      <section className="mt-5">
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <Clock className="h-4 w-4" /> Time slot
        </h3>
        {availableSlots.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No more slots today. Pick another date.
          </p>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {availableSlots.map((h) => {
              const active = slot === h;
              return (
                <button
                  key={h}
                  onClick={() => setSlot(h)}
                  className={
                    "rounded-xl border px-2 py-2 text-sm transition " +
                    (active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-card hover:border-primary/50")
                  }
                >
                  {format(new Date().setHours(h, 0, 0, 0), "h a")}
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-5">
        <h3 className="mb-2 text-sm font-semibold">Notes (optional)</h3>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. AC not cooling, 2nd floor apartment"
          rows={3}
          maxLength={500}
          className="w-full rounded-xl border bg-card p-3 text-sm shadow-sm outline-none focus:border-primary"
        />
      </section>

      <div className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t bg-background p-3">
        <Button
          className="w-full"
          size="lg"
          disabled={busy || slot == null}
          onClick={confirm}
        >
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : null}
          {slot != null
            ? `Confirm — ${format(date, "EEE d MMM")} · ${format(new Date().setHours(slot, 0, 0, 0), "h a")}`
            : "Pick a time slot"}
        </Button>
      </div>
    </div>
  );
}