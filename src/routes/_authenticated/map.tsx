import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { APIProvider, Map, AdvancedMarker, Pin, InfoWindow } from "@vis.gl/react-google-maps";
import { getMapsKey, searchPlaces } from "@/lib/places.functions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Search, MapPin, Star, Phone } from "lucide-react";
import { toast } from "sonner";

type Place = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
  rating?: number;
  distanceKm: number;
};

export const Route = createFileRoute("/_authenticated/map")({ component: MapPage });

function MapPage() {
  const getKey = useServerFn(getMapsKey);
  const search = useServerFn(searchPlaces);
  const { data: keyData, isLoading } = useQuery({
    queryKey: ["maps-key"],
    queryFn: () => getKey(),
    staleTime: Infinity,
  });
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [active, setActive] = useState<Place | null>(null);

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (p) => setCoords({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setCoords({ lat: 33.6844, lng: 73.0479 }),
    );
  }, []);

  const mut = useMutation({
    mutationFn: async (q: string) => {
      if (!coords) throw new Error("No location");
      return await search({ data: { query: q, lat: coords.lat, lng: coords.lng } });
    },
    onSuccess: (r) => {
      setResults(r.results);
      if (r.results.length === 0) toast.message("No providers found nearby");
    },
    onError: (e: any) => toast.error(e?.message ?? "Search failed"),
  });

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }
  if (!keyData) {
    return <div className="p-6 text-sm text-destructive">Maps key not configured.</div>;
  }

  return (
    <APIProvider apiKey={keyData.key}>
      <div className="mx-auto flex h-[calc(100vh-5rem)] max-w-md flex-col">
        <header
          className="space-y-3 px-4 py-3 text-white"
          style={{ background: "var(--gradient-brand)" }}
        >
          <h1 className="text-base font-semibold">Map search</h1>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim()) mut.mutate(query.trim());
            }}
          >
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="plumber, AC repair…"
              className="bg-white text-foreground"
            />
            <Button type="submit" size="icon" variant="secondary" disabled={mut.isPending}>
              {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
          </form>
        </header>

        <div className="relative flex-1">
          {coords && (
            <Map
              defaultCenter={coords}
              defaultZoom={13}
              mapId="servicepak-map"
              gestureHandling="greedy"
              disableDefaultUI
            >
              <AdvancedMarker position={coords}>
                <Pin background="#3b82f6" borderColor="#1e40af" glyphColor="#fff" />
              </AdvancedMarker>
              {results.map((p) => (
                <AdvancedMarker key={p.id} position={{ lat: p.lat, lng: p.lng }} onClick={() => setActive(p)}>
                  <Pin background="#dc2626" borderColor="#7f1d1d" glyphColor="#fff" />
                </AdvancedMarker>
              ))}
              {active && (
                <InfoWindow position={{ lat: active.lat, lng: active.lng }} onCloseClick={() => setActive(null)}>
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold">{active.name}</p>
                    <p className="flex items-center gap-1 text-xs text-gray-600">
                      <MapPin className="h-3 w-3" /> {active.distanceKm.toFixed(1)} km · {active.address}
                    </p>
                    {active.rating != null && (
                      <p className="flex items-center gap-1 text-xs">
                        <Star className="h-3 w-3 fill-yellow-500 text-yellow-500" /> {active.rating.toFixed(1)}
                      </p>
                    )}
                    {active.phone && (
                      <a href={`tel:${active.phone}`} className="flex items-center gap-1 text-xs text-blue-600">
                        <Phone className="h-3 w-3" /> {active.phone}
                      </a>
                    )}
                  </div>
                </InfoWindow>
              )}
            </Map>
          )}
        </div>
      </div>
    </APIProvider>
  );
}