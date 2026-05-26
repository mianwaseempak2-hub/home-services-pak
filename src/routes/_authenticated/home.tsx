import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Wrench,
  Zap,
  Snowflake,
  Scissors,
  GraduationCap,
  Hammer,
  PaintBucket,
  Sparkles as SparkIcon,
  Search,
  LogOut,
  MessageSquare,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/home")({ component: HomePage });

const CATEGORIES = [
  { key: "Plumber", label: "Plumber", icon: Wrench, color: "oklch(0.72 0.16 230)" },
  { key: "Electrician", label: "Electrician", icon: Zap, color: "oklch(0.78 0.18 80)" },
  { key: "AC Technician", label: "AC Tech", icon: Snowflake, color: "oklch(0.7 0.14 200)" },
  { key: "Beautician", label: "Beautician", icon: Scissors, color: "oklch(0.72 0.16 0)" },
  { key: "Tutor", label: "Tutor", icon: GraduationCap, color: "oklch(0.65 0.18 280)" },
  { key: "Carpenter", label: "Carpenter", icon: Hammer, color: "oklch(0.6 0.13 50)" },
  { key: "Painter", label: "Painter", icon: PaintBucket, color: "oklch(0.7 0.16 140)" },
  { key: "Cleaning Services", label: "Cleaning", icon: SparkIcon, color: "oklch(0.7 0.13 170)" },
];

function HomePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-md">
      <header
        className="rounded-b-3xl px-5 pt-10 pb-8 text-white"
        style={{ background: "var(--gradient-brand)" }}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-white/75">As-salaam-alaikum</p>
            <h1 className="text-xl font-semibold">{user?.user_metadata?.full_name ?? "Welcome"}</h1>
          </div>
          <button
            onClick={async () => {
              await signOut();
              navigate({ to: "/login" });
            }}
            className="rounded-full bg-white/15 p-2 hover:bg-white/25"
            aria-label="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <Link
          to="/chat"
          className="mt-6 flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur-sm hover:bg-white/25"
        >
          <Search className="h-5 w-5" />
          <span className="text-sm text-white/90">Tell our AI what you need…</span>
        </Link>
      </header>

      <section className="px-5 pt-6">
        <h2 className="mb-3 text-sm font-semibold text-foreground">Services</h2>
        <div className="grid grid-cols-4 gap-3">
          {CATEGORIES.map((c) => {
            const Icon = c.icon;
            return (
              <Link
                key={c.key}
                to="/chat"
                search={{ q: `I need a ${c.key} near me` }}
                className="flex flex-col items-center gap-1.5 rounded-2xl border bg-card p-3 text-center shadow-sm transition hover:shadow-md"
              >
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                  style={{ background: c.color }}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-[11px] leading-tight text-foreground">{c.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="px-5 pt-6">
        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span
              className="flex h-12 w-12 items-center justify-center rounded-xl text-white"
              style={{ background: "var(--gradient-brand)" }}
            >
              <MessageSquare className="h-6 w-6" />
            </span>
            <div>
              <h3 className="font-semibold">AI Service Assistant</h3>
              <p className="text-xs text-muted-foreground">
                Urdu, Roman Urdu, English. Voice & text.
              </p>
            </div>
          </div>
          <Button asChild className="mt-4 w-full">
            <Link to="/chat">Start a request</Link>
          </Button>
        </div>
      </section>

      <section className="px-5 pt-6">
        <div className="rounded-2xl border bg-secondary/40 p-4 text-sm">
          <p className="font-medium">How it works</p>
          <ol className="mt-2 list-decimal pl-5 text-muted-foreground">
            <li>Tell the AI what you need</li>
            <li>It searches real nearby providers</li>
            <li>Ranks them by distance + rating</li>
            <li>Books the best match for you</li>
          </ol>
        </div>
      </section>
    </div>
  );
}