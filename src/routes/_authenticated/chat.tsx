import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { runAgent } from "@/lib/agent.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Mic, MicOff, Sparkles, Loader2, MapPin, Star, Phone, CalendarPlus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

type Provider = {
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

type ChatMsg =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; providers?: Provider[]; serviceCategory?: string };

const searchSchema = z.object({ q: z.string().optional() });

export const Route = createFileRoute("/_authenticated/chat")({
  component: ChatPage,
  validateSearch: searchSchema,
});

function ChatPage() {
  const { q } = useSearch({ from: "/_authenticated/chat" });
  const navigate = useNavigate();
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Salaam! 👋 Mujhe bataiye aapko kya service chahiye. Likhein Urdu, Roman Urdu ya English mein — voice bhi use kar sakte hain.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const runAgentFn = useServerFn(runAgent);

  // Geolocation
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setCoords({ lat: 33.6844, lng: 73.0479 }), // Islamabad fallback
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  // Autoscroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    if (!coords) {
      toast.error("Please allow location to find nearby providers.");
      return;
    }
    const next: ChatMsg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const result = await runAgentFn({
        data: {
          messages: next.map((m) => ({ role: m.role, content: m.content })),
          lat: coords.lat,
          lng: coords.lng,
        },
      });
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: result.reply || "(no response)",
          providers: result.providers,
          serviceCategory: inferCategory(text),
        },
      ]);
    } catch (e: any) {
      toast.error(e?.message ?? "AI error");
    } finally {
      setBusy(false);
    }
  };

  // Pre-filled query from home
  const sentInitial = useRef(false);
  useEffect(() => {
    if (q && coords && !sentInitial.current) {
      sentInitial.current = true;
      send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, coords]);

  const toggleVoice = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      toast.error("Voice not supported in this browser");
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new SR();
    rec.lang = "ur-PK";
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (e: any) => {
      const text = e.results[0][0].transcript;
      setInput(text);
      setListening(false);
      send(text);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
    recognitionRef.current = rec;
    setListening(true);
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-5rem)] max-w-md flex-col">
      <header
        className="flex items-center gap-3 px-5 py-4 text-white"
        style={{ background: "var(--gradient-brand)" }}
      >
        <Sparkles className="h-5 w-5" />
        <div>
          <h1 className="text-base font-semibold">ServicePak AI</h1>
          <p className="text-xs text-white/80">{coords ? "Online · location ready" : "Locating you…"}</p>
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((m, i) => (
          <Message
            key={i}
            msg={m}
            onSchedule={(p, category) => {
              try {
                sessionStorage.setItem(
                  `provider:${p.id}`,
                  JSON.stringify({ ...p, service_category: category }),
                );
              } catch {}
              navigate({ to: "/schedule", search: { id: p.id } });
            }}
          />
        ))}
        {busy && (
          <div className="flex items-center gap-2 px-3 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            AI is thinking…
          </div>
        )}
      </div>

      <form
        className="flex items-center gap-2 border-t bg-background p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <Button
          type="button"
          variant={listening ? "destructive" : "outline"}
          size="icon"
          onClick={toggleVoice}
          aria-label="Voice"
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </Button>
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Mujhe AC technician chahiye…"
          disabled={busy}
        />
        <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}

function inferCategory(text: string): string {
  const t = text.toLowerCase();
  if (/(ac|air ?cond)/.test(t)) return "AC Technician";
  if (/(plumb|nalk|pipe)/.test(t)) return "Plumber";
  if (/(electric|bijli)/.test(t)) return "Electrician";
  if (/(carpent|barhai|lakri)/.test(t)) return "Carpenter";
  if (/(paint|rang)/.test(t)) return "Painter";
  if (/(clean|safai)/.test(t)) return "Cleaning Services";
  if (/(beautic|salon|parlor|parlour)/.test(t)) return "Beautician";
  if (/(tutor|teacher|ustad)/.test(t)) return "Tutor";
  return "Service";
}

function Message({
  msg,
  onSchedule,
}: {
  msg: ChatMsg;
  onSchedule: (p: Provider, category: string) => void;
}) {
  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm text-primary-foreground shadow-sm">
          {msg.content}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-secondary px-3.5 py-2 text-sm text-secondary-foreground">
        {msg.content}
      </div>
      {msg.providers && msg.providers.length > 0 && (
        <div className="space-y-2">
          {msg.providers.map((p) => (
            <div key={p.id} className="rounded-xl border bg-card p-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{p.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3 w-3" />
                    {p.distanceKm.toFixed(1)} km · {p.address}
                  </p>
                </div>
                {p.rating != null && (
                  <span className="flex shrink-0 items-center gap-1 rounded-md bg-yellow-100 px-1.5 py-0.5 text-xs font-medium text-yellow-900">
                    <Star className="h-3 w-3 fill-current" />
                    {p.rating.toFixed(1)}
                  </span>
                )}
              </div>
              {p.phone && (
                <a href={`tel:${p.phone}`} className="mt-2 inline-flex items-center gap-1 text-xs text-primary">
                  <Phone className="h-3 w-3" /> {p.phone}
                </a>
              )}
              <button
                onClick={() => onSchedule(p, msg.serviceCategory ?? "Service")}
                className="mt-2 ml-2 inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground hover:opacity-90"
              >
                <CalendarPlus className="h-3 w-3" /> Schedule
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}