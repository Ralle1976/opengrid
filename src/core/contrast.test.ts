import { describe, expect, it } from 'vitest';
import { PAPER_COLOR } from '../components/chart/theme';

interface RGB {
  r: number;
  g: number;
  b: number;
}

function readTokensCss(): string {
  const proc = (
    globalThis as {
      process?: {
        cwd: () => string;
        getBuiltinModule?: (name: string) => {
          readFileSync: (path: string, encoding: string) => string;
        };
      };
    }
  ).process;
  const fsMod = proc?.getBuiltinModule?.('node:fs');
  if (!fsMod || !proc) {
    throw new Error('node:fs builtin module unavailable in test runtime');
  }
  return fsMod.readFileSync(`${proc.cwd()}/src/styles/tokens.css`, 'utf-8');
}

function parseTokensCss(content: string): Record<string, string> {
  const rawTokens: Record<string, string> = {};

  const regex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    rawTokens[match[1].trim()] = match[2].trim();
  }

  // Resolve var(--...) aliases
  const resolved: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawTokens)) {
    const varMatch = /^var\((--[a-z0-9-]+)\)$/i.exec(value);
    resolved[key] = varMatch ? (rawTokens[varMatch[1]] ?? value) : value;
  }
  return resolved;
}

function parseColor(color: string, backdrop: RGB = { r: 255, g: 255, b: 255 }): RGB {
  const hex = color.trim();
  if (hex.startsWith('#')) {
    const clean = hex.slice(1);
    const full =
      clean.length === 3
        ? clean
            .split('')
            .map((c) => c + c)
            .join('')
        : clean;
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
    };
  }

  const rgbaMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(
    color
  );
  if (rgbaMatch) {
    const r = Number(rgbaMatch[1]);
    const g = Number(rgbaMatch[2]);
    const b = Number(rgbaMatch[3]);
    const a = rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : 1;
    return {
      r: Math.round(r * a + backdrop.r * (1 - a)),
      g: Math.round(g * a + backdrop.g * (1 - a)),
      b: Math.round(b * a + backdrop.b * (1 - a)),
    };
  }

  throw new Error(`Unsupported color format: ${color}`);
}

function relativeLuminance({ r, g, b }: RGB): number {
  const linearize = (channel: number): number => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(fg: RGB, bg: RGB): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('WCAG 2.1 Contrast Gate (Warm-Stone & --os-* Suite Tokens)', () => {
  const tokens = parseTokensCss(readTokensCss());

  it('defines all required --os-* semantic suite tokens with OpenGrid accent #1b5e3f', () => {
    expect(tokens['--os-accent']).toBe('#1b5e3f');
    expect(tokens['--os-canvas']).toBe('#fafaf8');
    expect(tokens['--os-surface']).toBe('#ffffff');
    expect(tokens['--os-header']).toBe('#f3f2ee');
    expect(tokens['--os-text']).toBe('#18181b');
    expect(tokens['--os-text-secondary']).toBe('#474642');
    expect(tokens['--os-text-muted']).toBe('#71706a');
    expect(tokens['--og-accent']).toBe('#1b5e3f');
    // What a chart lays over its picture is rimmed with the canvas its card shows.
    expect(PAPER_COLOR).toBe(tokens['--os-canvas']);
  });

  it('meets >= 4.5:1 normal-text contrast across Paper, Header, Accent, Command Palette, Selection, and Grid Badges', () => {
    const white = parseColor('#ffffff');
    const paper = parseColor(tokens['--os-surface']);
    const canvas = parseColor(tokens['--os-canvas']);
    const header = parseColor(tokens['--os-header']);
    const text = parseColor(tokens['--os-text']);
    const textSecondary = parseColor(tokens['--os-text-secondary']);
    const textMuted = parseColor(tokens['--os-text-muted']);
    const accent = parseColor(tokens['--os-accent']);
    const accentHover = parseColor(tokens['--os-accent-hover']);
    const selectionSoft = parseColor(tokens['--os-accent-soft'], paper);
    const selectionTint = parseColor(tokens['--os-accent-tint'], paper);
    const danger = parseColor(tokens['--os-danger']);
    const dangerSoft = parseColor(tokens['--os-danger-soft']);

    const normalTextPairs: Array<[string, RGB, RGB]> = [
      ['Paper primary text (--os-text on --os-surface)', text, paper],
      ['Paper secondary text (--os-text-secondary on --os-surface)', textSecondary, paper],
      ['Paper muted text (--os-text-muted on --os-surface)', textMuted, paper],
      ['Canvas primary text (--os-text on --os-canvas)', text, canvas],
      ['Canvas muted text (--os-text-muted on --os-canvas)', textMuted, canvas],
      ['Header & Grid-Badge primary text (--os-text on --os-header)', text, header],
      ['Header secondary text (--os-text-secondary on --os-header)', textSecondary, header],
      ['Accent button label (#ffffff on --os-accent)', white, accent],
      ['Accent hover button label (#ffffff on --os-accent-hover)', white, accentHover],
      ['Accent link/text on Paper (--os-accent on --os-surface)', accent, paper],
      ['Command Palette active item (--os-accent on --os-accent-soft)', accent, selectionSoft],
      ['Selection cell text (--os-text on --os-accent-soft)', text, selectionSoft],
      ['Selection range text (--os-text on --os-accent-tint)', text, selectionTint],
      ['Formula error text (--os-danger on --os-danger-soft)', danger, dangerSoft],
    ];

    for (const [label, fg, bg] of normalTextPairs) {
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} contrast ${ratio.toFixed(2)}:1 must be >= 4.5:1`).toBeGreaterThanOrEqual(
        4.5
      );
    }
  });

  it('meets >= 3.0:1 UI-component contrast for Accent borders, focus rings, and muted icons on Header/Surface', () => {
    const paper = parseColor(tokens['--os-surface']);
    const header = parseColor(tokens['--os-header']);
    const accent = parseColor(tokens['--os-accent']);
    const textMuted = parseColor(tokens['--os-text-muted']);
    const warning = parseColor(tokens['--os-warning']);
    const success = parseColor(tokens['--os-success']);

    const uiPairs: Array<[string, RGB, RGB]> = [
      ['Active cell & focus outline (--os-accent on --os-surface)', accent, paper],
      ['Active tab indicator (--os-accent on --os-header)', accent, header],
      ['Muted icon/caption on Header (--os-text-muted on --os-header)', textMuted, header],
      ['Success indicator (--os-success on --os-surface)', success, paper],
      ['Warning indicator (--os-warning on --os-surface)', warning, paper],
    ];

    for (const [label, fg, bg] of uiPairs) {
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} UI contrast ${ratio.toFixed(2)}:1 must be >= 3.0:1`).toBeGreaterThanOrEqual(
        3.0
      );
    }
  });

  it('uses >= 4.5:1 tokens for row headers, clean audit pill, and input placeholders', () => {
    const proc = (globalThis as { process?: { cwd: () => string; getBuiltinModule?: (n: string) => { readFileSync: (p: string, e: string) => string } } }).process;
    const fsMod = proc?.getBuiltinModule?.('node:fs');
    if (!fsMod || !proc) throw new Error('node:fs unavailable');
    const headsCss = fsMod.readFileSync(`${proc.cwd()}/src/styles/grid.heads.css`, 'utf-8');
    const auditCss = fsMod.readFileSync(`${proc.cwd()}/src/styles/formulaAudit.css`, 'utf-8');
    const baseCss = fsMod.readFileSync(`${proc.cwd()}/src/styles/base.css`, 'utf-8');

    expect(headsCss).toMatch(/\.og-row-header\s*\{[^}]*color:\s*var\(--og-text-secondary\)/s);
    expect(auditCss).toMatch(/\.og-audit-count-pill\.is-clean\s*\{[^}]*color:\s*var\(--og-accent\)/s);
    expect(baseCss).toMatch(/::placeholder\s*\{[^}]*color:\s*var\(--og-text-muted\)/s);
  });
});
