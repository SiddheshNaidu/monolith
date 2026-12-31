'use client';

import { useEffect, useRef, useState } from 'react';
import { useAudio } from '@/components/audio/AudioProvider';
import { AsciiDecodeText } from '@/components/motion/AsciiDecodeText';
import { SITE_CONFIG } from '@/config/site';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea fallback
    }
  }

  if (typeof document === 'undefined') return false;

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'true');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return copied;
}

export function ContactFooterSection() {
  const { playCopyConfirm } = useAudio();
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopyEmail = async () => {
    const ok = await copyTextToClipboard(SITE_CONFIG.email);
    setCopyState(ok ? 'copied' : 'error');
    if (ok) {
      playCopyConfirm();
    }

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      timerRef.current = null;
    }, 2400);
  };

  const statusMessage =
    copyState === 'copied'
      ? SITE_CONFIG.emailIsPlaceholder
        ? 'Contact email not yet configured — check back soon.'
        : `Copied ${SITE_CONFIG.email} to clipboard.`
      : copyState === 'error'
        ? 'Clipboard unavailable. Please try again.'
        : '';

  return (
    <footer
      id="contact"
      data-morph-section="contact"
      aria-label="Contact and footer"
      className="swiss-container relative flex min-h-[78dvh] flex-col justify-between overflow-x-clip border-t border-hairline pt-10 pb-6 sm:min-h-[86dvh] sm:pt-12 sm:pb-8 lg:min-h-[92dvh]"
    >
      {/* Top minimal chrome line */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
        <AsciiDecodeText
          as="span"
          text="05 // CONTACT & COLOPHON"
          trigger="inView"
          durationMs={580}
          className="type-micro text-crimson-text"
        />
        <AsciiDecodeText
          as="span"
          text="DIRECT CHANNEL"
          trigger="inView"
          delayMs={100}
          durationMs={520}
          className="type-micro text-muted"
        />
      </div>

      {/* Mobile (< 640px): crisp high-contrast SIDDHESH display wordmark.
          Tablet/Desktop (sm+): pure open negative space for the sculpted WebGL2 ASCII wordmark. */}
      <div className="flex min-h-[30dvh] flex-1 items-center justify-center sm:min-h-[42vh]">
        <div
          aria-hidden="true"
          className="flex w-full flex-col items-center justify-center py-8 sm:hidden"
        >
          <span className="mb-5 h-px w-10 bg-crimson/80" />
          <AsciiDecodeText
            as="span"
            text={SITE_CONFIG.wordmark.toUpperCase()}
            trigger="inView"
            durationMs={680}
            className="select-none whitespace-nowrap font-display text-[clamp(2.4rem,15.5vw,5.25rem)] font-medium leading-none tracking-[-0.02em] text-ink"
          />
          <span className="mt-5 h-px w-10 bg-hairline" />
        </div>
      </div>

      {/* Screen-reader semantic heading for the visual wordmark */}
      <h2 className="sr-only">Contact {SITE_CONFIG.name}</h2>

      {/* Bottom Action & Colophon Rail */}
      <div className="border-t border-hairline bg-canvas pt-5 sm:pt-6">
        <div className="flex flex-col gap-5 sm:gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-4">
            <button
              type="button"
              onClick={handleCopyEmail}
              data-cursor="COPY"
              className="type-micro border border-ink bg-ink px-3.5 py-2.5 text-canvas transition-colors hover:border-crimson hover:bg-crimson hover:text-white sm:px-4"
            >
              {copyState === 'copied'
                ? '[COPIED ✓]'
                : copyState === 'error'
                  ? '[COPY FAILED]'
                  : '[COPY EMAIL]'}
            </button>

            <a
              href={SITE_CONFIG.social.github}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="OPEN"
              className="type-micro border border-hairline px-3.5 py-2.5 text-ink transition-colors hover:border-crimson hover:text-crimson-text sm:px-4"
            >
              [GITHUB]
            </a>

            {!SITE_CONFIG.social.linkedinIsPlaceholder && (
              <a
                href={SITE_CONFIG.social.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="OPEN"
                className="type-micro border border-hairline px-3.5 py-2.5 text-ink transition-colors hover:border-crimson hover:text-crimson-text sm:px-4"
              >
                [LINKEDIN]
              </a>
            )}
          </div>

          <AsciiDecodeText
            as="p"
            text={`© 2026 ${SITE_CONFIG.name.toUpperCase()} // ${SITE_CONFIG.location}`}
            trigger="inView"
            delayMs={120}
            durationMs={720}
            className="type-micro break-words text-muted"
          />
        </div>

        {/* Accessible status announcement */}
        <p
          role="status"
          aria-live="polite"
          className={`mt-4 font-mono text-xs uppercase tracking-[0.06em] ${
            copyState === 'error' ? 'text-crimson-text' : 'text-muted'
          }`}
        >
          {statusMessage || '\u00A0'}
        </p>
      </div>
    </footer>
  );
}
