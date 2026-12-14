// The shape of the interface texts: every key that `en` has, `de` has too —
// the compiler enforces it, the parity test pins it down twice.

import type { en } from './en';

export type Messages = { [K in keyof typeof en]: string } & Record<string, string>;
export type Locale = 'de' | 'en';
