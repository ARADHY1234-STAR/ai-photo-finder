import Link from "next/link";
import { ArrowRight, Cloud, Search, ShieldCheck, Sparkles, Users } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 px-6 py-4 flex items-center justify-between max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-sm">
            AI
          </div>
          <span className="font-semibold tracking-tight">AI Photo Finder &amp; Group Sorter</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/auth" className="text-sm text-zinc-400 hover:text-white transition-colors">
            Sign in
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 transition-colors"
          >
            Open Workspace <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-20">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-400 mb-6">
            <Sparkles className="h-3.5 w-3.5" /> Local-First AI Computer Vision
          </div>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-tight">
            Find every photo of the people who matter — in seconds.
          </h1>
          <p className="mt-6 text-lg text-zinc-400 leading-relaxed">
            Scan thousands of photos across Google Drive, OneDrive, and local folders. Detect and
            cluster faces locally with SCRFD + ArcFace, run boolean multi-person queries, search by
            natural language, and export curated albums.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-colors"
            >
              Launch Dashboard <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/connections"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-6 py-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 transition-colors"
            >
              Connect Google Drive
            </Link>
          </div>
        </div>

        <div className="mt-20 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Cloud,
              title: "Cloud & Local Sync",
              desc: "Ingest from Google Drive, shared links, OneDrive, or local directories with resume support.",
            },
            {
              icon: Users,
              title: "Face Clustering",
              desc: "Automatic HDBSCAN person grouping powered by 512-d ArcFace embeddings in pgvector.",
            },
            {
              icon: Search,
              title: "Boolean Group Search",
              desc: "Find Alice AND Bob AND NOT Charlie, or upload a reference selfie to rank matches.",
            },
            {
              icon: ShieldCheck,
              title: "Private Local Inference",
              desc: "All facial recognition runs locally on your hardware with encrypted OAuth tokens.",
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6"
              >
                <Icon className="h-6 w-6 text-blue-400 mb-4" />
                <h3 className="font-semibold text-base">{f.title}</h3>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
