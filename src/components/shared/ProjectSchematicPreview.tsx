'use client';

import type { AsciiMorphId } from '@/types/ascii';

interface ProjectSchematicPreviewProps {
  readonly slug: string;
  readonly title: string;
  readonly morphId: AsciiMorphId;
  readonly compact?: boolean;
  readonly className?: string;
}

/**
 * Clean architectural wireframe schematic placeholder for v1 projects.
 * // TODO: DROP IN SCREENSHOT & URLS inside content/work/<slug>.mdx (set placeholderVisual: false)
 */
export function ProjectSchematicPreview({
  slug,
  title,
  morphId,
  compact = false,
  className = '',
}: ProjectSchematicPreviewProps) {
  return (
    <div
      data-schematic={slug}
      className={`relative w-full overflow-hidden border border-hairline bg-surface ${
        compact ? 'aspect-[16/10]' : 'aspect-[16/9]'
      } ${className}`}
    >
      {/* Top schematic chrome bar */}
      <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2 font-mono text-xs tracking-[0.06em] uppercase text-muted">
        <span className="flex items-center gap-2">
          <span className="inline-block h-1.5 w-1.5 bg-crimson" />
          <span>{title} {'//'} SCHEMATIC</span>
        </span>
        <span className="hidden sm:inline">[{morphId}]</span>
      </div>

      {/* Distinct architectural SVG per project */}
      <div className="relative flex h-[calc(100%-33px)] w-full items-center justify-center p-4 sm:p-6">
        {slug === 'nexus' ? (
          <svg
            viewBox="0 0 640 320"
            className="h-full w-full"
            role="img"
            aria-label={`${title} RAG citation architecture schematic`}
          >
            {/* Source document stack */}
            <rect x="24" y="40" width="146" height="62" fill="none" stroke="#232329" strokeWidth="1.5" />
            <text x="38" y="64" fill="#8A8A93" fontFamily="var(--font-mono)" fontSize="13">DOC_01.PDF</text>
            <line x1="38" y1="78" x2="146" y2="78" stroke="#8A8A93" strokeOpacity="0.45" strokeWidth="1.5" />
            <line x1="38" y1="88" x2="118" y2="88" stroke="#8A8A93" strokeOpacity="0.3" strokeWidth="1.5" />

            <rect x="24" y="128" width="146" height="62" fill="none" stroke="#EDEDEB" strokeOpacity="0.55" strokeWidth="1.5" />
            <text x="38" y="152" fill="#EDEDEB" fontFamily="var(--font-mono)" fontSize="13">SPEC_02.DOCX</text>
            <line x1="38" y1="166" x2="152" y2="166" stroke="#D92638" strokeWidth="2" />
            <line x1="38" y1="176" x2="132" y2="176" stroke="#8A8A93" strokeOpacity="0.4" strokeWidth="1.5" />

            <rect x="24" y="216" width="146" height="62" fill="none" stroke="#232329" strokeWidth="1.5" />
            <text x="38" y="240" fill="#8A8A93" fontFamily="var(--font-mono)" fontSize="13">NOTES_03.TXT</text>
            <line x1="38" y1="254" x2="138" y2="254" stroke="#8A8A93" strokeOpacity="0.45" strokeWidth="1.5" />
            <line x1="38" y1="264" x2="108" y2="264" stroke="#8A8A93" strokeOpacity="0.3" strokeWidth="1.5" />

            {/* Converging retrieval rays */}
            <path d="M170 71 C250 71, 270 159, 340 159" fill="none" stroke="#8A8A93" strokeOpacity="0.45" strokeDasharray="4 4" />
            <path d="M170 159 L340 159" fill="none" stroke="#D92638" strokeWidth="1.5" />
            <path d="M170 247 C250 247, 270 159, 340 159" fill="none" stroke="#8A8A93" strokeOpacity="0.45" strokeDasharray="4 4" />

            {/* Retrieval node */}
            <circle cx="340" cy="159" r="24" fill="#0D0D0F" stroke="#EDEDEB" strokeWidth="1.5" />
            <circle cx="340" cy="159" r="6" fill="#D92638" />
            <text x="340" y="206" textAnchor="middle" fill="#8A8A93" fontFamily="var(--font-mono)" fontSize="13">SPAN RANK</text>

            {/* Grounded answer pane */}
            <line x1="364" y1="159" x2="416" y2="159" stroke="#EDEDEB" strokeWidth="1.5" />
            <rect x="416" y="72" width="200" height="174" fill="#0D0D0F" stroke="#232329" strokeWidth="1.5" />
            <text x="434" y="102" fill="#EDEDEB" fontFamily="var(--font-mono)" fontSize="13">GROUNDED OUTPUT</text>
            <line x1="434" y1="122" x2="588" y2="122" stroke="#EDEDEB" strokeOpacity="0.65" strokeWidth="2" />
            <line x1="434" y1="138" x2="562" y2="138" stroke="#8A8A93" strokeOpacity="0.5" strokeWidth="2" />
            <line x1="434" y1="154" x2="578" y2="154" stroke="#8A8A93" strokeOpacity="0.5" strokeWidth="2" />
            <rect x="434" y="182" width="84" height="24" fill="none" stroke="#D92638" strokeWidth="1" />
            <text x="476" y="198" textAnchor="middle" fill="#D92638" fontFamily="var(--font-mono)" fontSize="13">[CIT 02.4]</text>
            <text x="532" y="198" fill="#8A8A93" fontFamily="var(--font-mono)" fontSize="13">P.14</text>
          </svg>
        ) : slug === 'saarthirx' ? (
          <svg
            viewBox="0 0 640 320"
            className="h-full w-full"
            role="img"
            aria-label={`${title} voice-first interface schematic`}
          >
            {/* Central voice waveform frame */}
            <rect x="40" y="38" width="560" height="170" fill="none" stroke="#232329" strokeWidth="1.5" />
            <line x1="60" y1="123" x2="580" y2="123" stroke="#232329" strokeWidth="1" />
            {Array.from({ length: 27 }).map((_, i) => {
              const x = 82 + i * 18.5;
              const centerDist = Math.abs(i - 13) / 13;
              const h = Math.round((1 - centerDist * centerDist) * 58 + (i % 3 === 0 ? 12 : 4));
              const isPeak = i === 13 || i === 12 || i === 14;
              return (
                <g key={i}>
                  <line
                    x1={x}
                    y1={123 - h}
                    x2={x}
                    y2={123 + h}
                    stroke={isPeak ? '#EDEDEB' : '#8A8A93'}
                    strokeOpacity={isPeak ? 1 : 0.65}
                    strokeWidth="4"
                  />
                  {isPeak && (
                    <>
                      <rect x={x - 3} y={123 - h - 10} width="6" height="4" fill="#D92638" />
                      <rect x={x - 3} y={123 + h + 6} width="6" height="4" fill="#D92638" />
                    </>
                  )}
                </g>
              );
            })}
            {/* Accessible large-type confirmation blocks */}
            <rect x="40" y="226" width="268" height="62" fill="#0D0D0F" stroke="#EDEDEB" strokeOpacity="0.4" strokeWidth="1.5" />
            <text x="60" y="254" fill="#EDEDEB" fontFamily="monospace" fontSize="13">VOICE CAPTURE</text>
            <text x="60" y="274" fill="#8A8A93" fontFamily="var(--font-mono)" fontSize="13">SLOW-SPEECH TOLERANT</text>

            <rect x="332" y="226" width="268" height="62" fill="#0D0D0F" stroke="#D92638" strokeWidth="1.2" />
            <text x="352" y="254" fill="#EDEDEB" fontFamily="monospace" fontSize="13">AUDIO CONFIRM</text>
            <text x="352" y="274" fill="#D92638" fontFamily="var(--font-mono)" fontSize="13">HIGH-CONTRAST 60–80+</text>
          </svg>
        ) : slug === 'kdg' ? (
          <svg
            viewBox="0 0 640 320"
            className="h-full w-full"
            role="img"
            aria-label={`${title} directed prerequisite graph schematic`}
          >
            {/* Directed edges */}
            <line x1="90" y1="90" x2="255" y2="62" stroke="#8A8A93" strokeOpacity="0.55" strokeWidth="1.5" />
            <line x1="90" y1="90" x2="255" y2="160" stroke="#D92638" strokeWidth="1.5" />
            <line x1="90" y1="230" x2="255" y2="160" stroke="#D92638" strokeWidth="1.5" />
            <line x1="90" y1="230" x2="255" y2="256" stroke="#8A8A93" strokeOpacity="0.55" strokeWidth="1.5" />
            <line x1="255" y1="62" x2="420" y2="112" stroke="#8A8A93" strokeOpacity="0.55" strokeWidth="1.5" />
            <line x1="255" y1="160" x2="420" y2="112" stroke="#EDEDEB" strokeOpacity="0.85" strokeWidth="1.5" />
            <line x1="255" y1="160" x2="420" y2="208" stroke="#EDEDEB" strokeOpacity="0.85" strokeWidth="1.5" />
            <line x1="255" y1="256" x2="420" y2="208" stroke="#8A8A93" strokeOpacity="0.55" strokeWidth="1.5" />
            <line x1="420" y1="112" x2="560" y2="160" stroke="#8A8A93" strokeOpacity="0.7" strokeWidth="1.5" />
            <line x1="420" y1="208" x2="560" y2="160" stroke="#8A8A93" strokeOpacity="0.7" strokeWidth="1.5" />

            {/* Nodes */}
            {[
              { x: 90, y: 90, label: 'M1.A', hot: false },
              { x: 90, y: 230, label: 'M1.B', hot: false },
              { x: 255, y: 62, label: 'M2.A', hot: false },
              { x: 255, y: 160, label: 'BOTTLENECK', hot: true },
              { x: 255, y: 256, label: 'M2.C', hot: false },
              { x: 420, y: 112, label: 'M3.A', hot: false },
              { x: 420, y: 208, label: 'M3.B', hot: false },
              { x: 560, y: 160, label: 'MASTERY', hot: false },
            ].map((node) => (
              <g key={node.label}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.hot ? 22 : 15}
                  fill="#0D0D0F"
                  stroke={node.hot ? '#D92638' : '#EDEDEB'}
                  strokeWidth={node.hot ? 2 : 1.5}
                />
                {node.hot && <circle cx={node.x} cy={node.y} r="5" fill="#D92638" />}
                <text
                  x={node.x}
                  y={node.y + (node.hot ? 38 : 30)}
                  textAnchor="middle"
                  fill={node.hot ? '#D92638' : '#8A8A93'}
                  fontFamily="monospace"
                  fontSize="10"
                >
                  {node.label}
                </text>
              </g>
            ))}
          </svg>
        ) : (
          <svg
            viewBox="0 0 640 320"
            className="h-full w-full"
            role="img"
            aria-label={`${title} packet flow schematic`}
          >
            {[72, 128, 184, 240].map((y, idx) => (
              <g key={y}>
                <line x1="36" y1={y} x2="604" y2={y} stroke="#232329" strokeWidth="1.5" />
                <rect
                  x={120 + idx * 92}
                  y={y - 7}
                  width="64"
                  height="14"
                  fill="#0D0D0F"
                  stroke={idx === 1 ? '#D92638' : '#EDEDEB'}
                  strokeWidth="1.2"
                />
              </g>
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}

/**
 * Generates an offscreen high-contrast Canvas texture matching each project schematic
 * so `/work/[slug]`'s [ASCII / UI] toggle feeds real pixel luminance into the WebGL2
 * `uImageTex` shader even while placeholder screenshots are active.
 */
export function buildSchematicCanvasTexture(slug: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#0D0D0F';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#EDEDEB';
  ctx.fillStyle = '#EDEDEB';

  if (slug === 'nexus') {
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 56, 150, 68);
    ctx.strokeRect(48, 146, 150, 68);
    ctx.strokeRect(48, 236, 150, 68);
    ctx.fillRect(68, 84, 108, 12);
    ctx.fillRect(68, 174, 114, 12);
    ctx.fillRect(68, 264, 96, 12);
    ctx.beginPath();
    ctx.moveTo(198, 90); ctx.lineTo(340, 180);
    ctx.moveTo(198, 180); ctx.lineTo(340, 180);
    ctx.moveTo(198, 270); ctx.lineTo(340, 180);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(340, 180, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeRect(416, 78, 176, 204);
    ctx.fillRect(438, 112, 130, 14);
    ctx.fillRect(438, 142, 110, 12);
    ctx.fillRect(438, 170, 124, 12);
  } else if (slug === 'saarthirx') {
    for (let i = 0; i < 27; i += 1) {
      const x = 68 + i * 19;
      const d = Math.abs(i - 13) / 13;
      const h = (1 - d * d) * 105 + (i % 3 === 0 ? 18 : 8);
      ctx.fillRect(x, 180 - h, 8, h * 2);
    }
  } else {
    const pts: readonly [number, number, number][] = [
      [100, 100, 22], [100, 260, 22], [260, 74, 20],
      [260, 180, 34], [260, 282, 20], [420, 126, 22],
      [420, 234, 22], [552, 180, 28],
    ];
    const edges: readonly [number, number][] = [
      [0, 2], [0, 3], [1, 3], [1, 4], [2, 5], [3, 5], [3, 6], [4, 6], [5, 7], [6, 7],
    ];
    ctx.lineWidth = 4;
    for (const [a, b] of edges) {
      const pa = pts[a];
      const pb = pts[b];
      if (!pa || !pb) continue;
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.stroke();
    }
    for (const [x, y, r] of pts) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return canvas;
}
