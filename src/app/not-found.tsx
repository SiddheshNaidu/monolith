import Link from 'next/link';
import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';

export default function NotFound() {
  return (
    <main className="relative z-10 flex min-h-dvh items-center pt-[var(--header-height)]">
      <div className="swiss-container py-16">
        <div className="max-w-2xl border border-hairline bg-surface/70 p-8 sm:p-12">
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-crimson" />
            <p className="type-micro tabular-nums text-crimson">
              STATUS 404 {'//'} SIGNAL LOST
            </p>
          </div>

          <AsciiDecodeText
            as="h1"
            text="404 // ROUTE NOT FOUND"
            trigger="mount"
            durationMs={700}
            className="type-section mt-5 text-ink"
          />

          <p className="mt-4 max-w-[48ch] font-sans text-sm leading-[1.65] text-muted sm:text-base">
            The requested route does not exist in this index or may have been relocated.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/"
              data-cursor="HOME"
              className="type-micro border border-ink bg-ink px-4 py-2.5 text-canvas transition-colors hover:border-crimson hover:bg-crimson hover:text-ink"
            >
              [RETURN HOME]
            </Link>
            <Link
              href="/lab"
              data-cursor="OPEN"
              className="type-micro border border-hairline bg-canvas px-4 py-2.5 text-ink transition-colors hover:border-crimson hover:text-crimson"
            >
              [OPEN LAB]
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
