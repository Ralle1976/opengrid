import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { BuildVersion } from './BuildVersion';
import { readBuildMeta } from '../../buildMeta';

describe('BuildVersion', () => {
  it('renders version, short git sha, and ISO build-date tooltip', () => {
    const { container } = render(<BuildVersion />);
    const badge = container.querySelector('.og-build-version') as HTMLElement | null;
    expect(badge).toBeTruthy();
    expect(badge!.textContent).toMatch(/^v\d+\.\d+\.\d+ · [0-9a-f]{7,}$/);
    expect(badge!.getAttribute('title')).toMatch(/^Built \d{4}-\d{2}-\d{2}T/);
  });

  it('reads build meta from package.json and git at test time', () => {
    const meta = readBuildMeta();
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version: string };
    expect(meta.__APP_VERSION__).toBe(pkg.version);
    expect(meta.__BUILD_SHA__).toMatch(/^[0-9a-f]{7,}$/);
    expect(Number.isNaN(Date.parse(meta.__BUILD_DATE__))).toBe(false);
  });
});
