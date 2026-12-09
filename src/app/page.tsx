import { createContainer } from "@/infrastructure/container";

export default function HomePage() {
  const { metadata } = createContainer();

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
      <span className="mb-4 inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
        v{metadata.version} · Clean Architecture + TDD
      </span>
      <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
        {metadata.displayName}
      </h1>
      <p className="mt-4 max-w-xl text-base text-slate-400">
        {metadata.description}
      </p>
      <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900/70 px-5 py-4 text-left text-sm text-slate-300">
        <p className="font-mono text-xs text-emerald-400">
          Mock Runtime Endpoint Pattern
        </p>
        <p className="mt-1 font-mono text-slate-100">
          /m/:projectSlug/:path*
        </p>
      </div>
    </main>
  );
}
