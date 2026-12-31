/**
 * Pure SSR Frame-0 Boot Shell (zero 'use client', zero JS required for first paint).
 * Renders a visually circular ASCII Sun (aspect-ratio compensated for IBM Plex Mono ~0.6)
 * whose matte #0D0D0F occulting disc tracks real-time resource milestones via `--boot-progress`.
 */
const SUN_ASCII = [
  '          ..::--::..          ',
  '      .:-=+*#%%%%#*+=-:.      ',
  '    .-=+*#%%@@@@@@%%#*+=-.    ',
  '   -=+*#%@@@@@@@@@@@@%#*+=-   ',
  '  :=+*#%@@@@@@@@@@@@@@%#*+=:  ',
  ' .-+*#%@@@@@@@@@@@@@@@@%#*+-. ',
  ' -=+*#%@@@@@@@@@@@@@@@@%#*+=- ',
  ' -=+*#%@@@@@@@@@@@@@@@@%#*+=- ',
  ' .-+*#%@@@@@@@@@@@@@@@@%#*+-. ',
  '  :=+*#%@@@@@@@@@@@@@@%#*+=:  ',
  '   -=+*#%@@@@@@@@@@@@%#*+=-   ',
  '    .-=+*#%%@@@@@@%%#*+=-.    ',
  '      .:-=+*#%%%%#*+=-:.      ',
  '          ..::--::..          ',
].join('\n');

const BOOT_PREPAINT_SCRIPT = `(function(){try{var d=document.documentElement;if(location.pathname!=='/'||sessionStorage.getItem('sid-intro-seen')==='1'||matchMedia('(prefers-reduced-motion: reduce)').matches){d.setAttribute('data-boot-skip','1');window.__sidBootSettled=true;return;}document.addEventListener('click',function(e){var t=e.target;if(t&&t.id==='boot-bypass-btn'){try{sessionStorage.setItem('sid-intro-seen','1');}catch(err){}window.__sidBypassEffects=true;var b=document.getElementById('boot-shell');if(b){b.style.setProperty('--boot-progress','1');b.setAttribute('data-boot-state','exiting');}window.dispatchEvent(new CustomEvent('sid:bypass-effects'));}});}catch(e){}})();`;

export function BootShell() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: BOOT_PREPAINT_SCRIPT }} />
      <div
        id="boot-shell"
        role="status"
        aria-live="polite"
        aria-label="Loading interactive experience"
        style={{ ['--boot-progress' as string]: '0.12' }}
        className="boot-shell fixed inset-0 z-[90] flex flex-col items-center justify-center bg-canvas px-6 text-ink select-none"
      >
        <div className="flex w-full max-w-md flex-col items-center text-center">
          {/* Visually circular ASCII Sun + real-time eclipse occulting disc */}
          <div className="boot-eclipse relative flex aspect-square h-[156px] w-[156px] items-center justify-center overflow-hidden sm:h-[188px] sm:w-[188px]">
            <pre
              aria-hidden="true"
              className="boot-corona font-mono text-[8.5px] leading-[1.08] tracking-[0.02em] tabular-nums text-ink/90 sm:text-[10px]"
            >
              {SUN_ASCII}
            </pre>

            {/* Outer totality scaler (smoothly locks eclipse at 100%) */}
            <div
              aria-hidden="true"
              className="boot-totality-wrap pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              {/* Real-time matte #0D0D0F occulting disc driven by --boot-progress (0 -> 1) */}
              <div className="boot-disc relative aspect-square h-[88%] rounded-full bg-canvas">
                <span className="boot-bead absolute top-1/2 -right-1.5 font-mono text-xs leading-none text-crimson">
                  *
                </span>
              </div>
            </div>
          </div>

          {/* Option B progressive copy in one zero-CLS CSS grid cell */}
          <div className="boot-copy-stack mt-8 grid w-full max-w-[34ch] place-items-center font-sans text-sm leading-relaxed text-muted">
            <p className="boot-msg boot-msg-1">Setting up the interactive view.</p>
            <p className="boot-msg boot-msg-2">
              First load is a little slower — it&apos;s smoother after this.
            </p>
            <p className="boot-msg boot-msg-3">
              Running slow on this screen? No problem.
            </p>
            <p className="boot-msg boot-msg-4">
              Taking longer than usual on this device.
            </p>
          </div>

          {/* 6.5s+ plain-English fallback escape hatch */}
          <button
            id="boot-bypass-btn"
            type="button"
            className="boot-bypass-btn mt-5 border border-hairline bg-canvas px-4 py-2 font-sans text-xs text-ink transition-colors hover:border-crimson hover:text-crimson-text"
          >
            View without effects
          </button>
        </div>
      </div>
    </>
  );
}
