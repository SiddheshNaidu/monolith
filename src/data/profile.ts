import type { ProfileContent } from '@/types/content';

// Draft copy for review in Phase 4 — direct, technical, zero banned buzzwords.
export const PROFILE_CONTENT: ProfileContent = {
  headline: 'From frame-level UI engineering to application trust boundaries.',
  paragraphs: [
    'I am a third-year Information Technology student in Mumbai working across high-refresh web interfaces, applied AI pipelines, and offensive security.',
    'Most of my work starts with a concrete constraint: grounding LLM answers to exact document spans in NeXus, designing voice-first flows for older adults in SaarthiRX, or mapping linear university syllabi into directed prerequisite graphs in KDG.',
  ],
  focusNote:
    'Currently deepening practical skills in web application pentesting, threat modeling, and GPU-accelerated browser rendering.',
  capabilities: [
    {
      index: '01',
      title: 'INTERFACE',
      description:
        'Layout systems, typographic hierarchy, and compositor-bound interaction built for 90–120fps displays.',
      items: [
        'Next.js & TypeScript (Strict)',
        'GSAP / Lenis Choreography',
        'WebGL2 / GLSL Shaders',
        'WCAG AA & Motion Fallbacks',
      ],
    },
    {
      index: '02',
      title: 'SYSTEMS',
      description:
        'Data modeling, retrieval pipelines, and deterministic static architectures that stay maintainable.',
      items: [
        'RAG & Citation Pipelines',
        'Directed Graph Modeling',
        'MDX Content Architecture',
        'Core Web Vitals Engineering',
      ],
    },
    {
      index: '03',
      title: 'SECURITY',
      description:
        'Offensive testing mindset applied to web surfaces, auth boundaries, and client-side hardening.',
      items: [
        'Web App Recon & Enumeration',
        'OWASP Top 10 Testing',
        'Threat Modeling (STRIDE)',
        'CSP & Browser Hardening',
      ],
    },
  ],
};
