'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, type JSX } from 'react';
import { useAudio } from '@/components/audio/AudioProvider';

/**
 * Minimal matte full-viewport audio initialization gate for fresh `/` landings.
 * Zero glassmorphism, zero blur, zero margin chrome, sharp 0px architectural borders.
 */
export function SoundEntrySlate(): JSX.Element | null {
  const pathname = usePathname();
  const { entryResolved, enterWithSound, enterSilent } = useAudio();
  const soundButtonRef = useRef<HTMLButtonElement | null>(null);
  const silentButtonRef = useRef<HTMLButtonElement | null>(null);

  const isVisible = pathname === '/' && !entryResolved;

  useEffect(() => {
    if (!isVisible) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      soundButtonRef.current?.focus({ preventScroll: true });
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        enterSilent();
        return;
      }

      if (event.key === 'Tab') {
        const primary = soundButtonRef.current;
        const secondary = silentButtonRef.current;
        if (!primary || !secondary) return;

        if (event.shiftKey) {
          if (
            document.activeElement === primary ||
            document.activeElement !== secondary
          ) {
            event.preventDefault();
            secondary.focus();
          }
        } else if (
          document.activeElement === secondary ||
          document.activeElement !== primary
        ) {
          event.preventDefault();
          primary.focus();
        }
        return;
      }

      if (
        event.key === 'Enter' &&
        document.activeElement !== soundButtonRef.current &&
        document.activeElement !== silentButtonRef.current
      ) {
        event.preventDefault();
        enterWithSound();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [enterSilent, enterWithSound, isVisible]);

  if (!isVisible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Audio initialization"
      aria-describedby="sound-entry-desc"
      style={{ cursor: 'default' }}
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center overscroll-none bg-canvas px-6 text-ink touch-none"
    >
      {/* Centered minimal control block — zero margin chrome */}
      <div className="mx-auto flex w-full max-w-xl flex-col items-start gap-8 sm:items-center sm:text-center">
        <p
          id="sound-entry-desc"
          className="font-mono text-sm uppercase tracking-[0.12em] text-ink sm:text-base"
        >
          EXPERIENCE DESIGNED WITH PROCEDURAL SOUND.
        </p>

        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center sm:gap-4">
          <button
            ref={soundButtonRef}
            type="button"
            onClick={enterWithSound}
            style={{ cursor: 'pointer' }}
            className="type-micro border border-ink bg-ink px-6 py-3.5 text-canvas transition-colors hover:border-crimson hover:bg-crimson hover:text-white"
          >
            [ENTER WITH SOUND]
          </button>

          <button
            ref={silentButtonRef}
            type="button"
            onClick={enterSilent}
            style={{ cursor: 'pointer' }}
            className="type-micro border border-hairline bg-canvas px-6 py-3.5 text-muted transition-colors hover:border-crimson hover:text-ink"
          >
            [ENTER SILENT]
          </button>
        </div>
      </div>
    </div>
  );
}
