export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <p className="text-sm font-medium uppercase tracking-[0.3em] text-accent">
        Loop Neara
      </p>
      <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
        Discover, create, and share what is near.
      </h1>
      <p className="max-w-md text-base leading-7 text-muted">
        Frontend foundation is in place. Next.js, TypeScript, and Tailwind CSS
        with the App Router.
      </p>
    </main>
  );
}
