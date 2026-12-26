/**
 * i18nParity.test.ts
 *
 * Tests that EN and HI i18n key sets are identical (no key present in one
 * but absent from the other), that all placeholders used in EN are present
 * in HI, and that Hindi strings contain no raw Latin letters except inside
 * `{{…}}` interpolation placeholders.
 *
 * Also tests voice-selection priority logic extracted from useSpeechSynthesis.
 */

import { describe, it, expect } from 'vitest';

// ── Import all six i18n files directly ────────────────────────────────────────
import enCommon from '../i18n/en/common.json';
import hiCommon from '../i18n/hi/common.json';
import enChild  from '../i18n/en/child.json';
import hiChild  from '../i18n/hi/child.json';
import enParent from '../i18n/en/parent.json';
import hiParent from '../i18n/hi/parent.json';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Extract all {{placeholder}} names from a string. */
function extractPlaceholders(s: string): string[] {
  return [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
}

/**
 * Returns true if the string contains any Latin letters outside of
 * {{…}} placeholders.  Numbers and punctuation are allowed.
 * English/technical abbreviations in the allow-list are also excluded.
 */
/**
 * Known-legitimate Latin snippets in Hindi strings:
 * - API/tech proper nouns, brand names, individual letter names in error labels.
 * - Individual Latin letters used as phoneme/letter labels in echo_error_* keys
 *   (these appear in parent progress reports referencing English letter pairs).
 * - Email address in demo_login_hint (a dev-only setting, not child-facing).
 */
const ALLOWED_LATIN_SNIPPETS = [
  // Tech/brand proper nouns
  'API', 'Chrome', 'Edge', 'Azure', 'DPDP', 'NeuroLexia', 'PIN',
  'Speech', 'Act',
  // Dev-mode badge
  'env=',
  // Email address in demo hint
  'demo.parent@neurolexia.app',
  // "AI" in ai_report_link and reports_disclaimer
  'AI',
  // Individual English letter names used in error category labels
  // (e.g. "B और D की आवाज़ में भ्रम" — the letters are correct to keep as Latin)
  '/K ', '/E ', '/D ', ' B ', ' D ', ' P ', ' Q ', ' C ', ' K ', ' I ', ' E ',
  ' M ', ' N ', ' W ', ' V ', ' A ', ' U ', 'B/', 'C/', 'I/', 'B/',
];

/**
 * Keys whose values intentionally contain Latin letters (full key allow-list).
 * Use sparingly — prefer fixing the string or expanding ALLOWED_LATIN_SNIPPETS.
 */
const ALLOWED_LATIN_KEYS = new Set([
  // Error category labels for English letter confusion pairs shown in parent dashboard
  'echo_error_b_d_swap', 'echo_error_b_p_swap', 'echo_error_c_k_swap',
  'echo_error_i_e_swap', 'echo_error_m_n_swap', 'echo_error_w_v_swap',
  'echo_error_p_q_swap', 'echo_error_a_u_swap', 'echo_error_a_e_swap',
  'error_category_c_k_swap', 'error_category_i_e_swap', 'error_category_b_d_reversal',
  // Dev/tech strings that legitimately contain proper names
  'api_status_ok', 'consent_text', 'reports_disclaimer', 'demo_login_hint', 'ai_report_link',
]);

function hasRawLatin(key: string, value: string): boolean {
  // Per-key allow-list
  if (ALLOWED_LATIN_KEYS.has(key)) return false;
  // Remove all {{placeholders}}
  const stripped = value.replace(/\{\{[^}]+\}\}/g, '');
  // Check for any Latin letter
  if (!/[a-zA-Z]/.test(stripped)) return false;
  // Allow if the match is part of an allow-listed snippet
  for (const allowed of ALLOWED_LATIN_SNIPPETS) {
    if (stripped.includes(allowed)) {
      const rest = stripped.split(allowed).join('');
      if (!/[a-zA-Z]/.test(rest)) return false;
    }
  }
  return true;
}

type StringRecord = Record<string, string>;

/**
 * Check that every key in `en` exists in `hi` and vice-versa.
 * Returns array of mismatch descriptions.
 */
function parityCheck(en: StringRecord, hi: StringRecord, ns: string): string[] {
  const errors: string[] = [];
  for (const key of Object.keys(en)) {
    if (!(key in hi)) errors.push(`[${ns}] Missing in HI: "${key}"`);
  }
  for (const key of Object.keys(hi)) {
    if (!(key in en)) errors.push(`[${ns}] Missing in EN: "${key}"`);
  }
  return errors;
}

/**
 * Check that every {{placeholder}} in the EN value also appears in HI value.
 */
function placeholderCheck(en: StringRecord, hi: StringRecord, ns: string): string[] {
  const errors: string[] = [];
  for (const key of Object.keys(en)) {
    if (!(key in hi)) continue; // already flagged by parityCheck
    const enPH = new Set(extractPlaceholders(en[key]));
    const hiPH = new Set(extractPlaceholders(hi[key]));
    for (const ph of enPH) {
      if (!hiPH.has(ph)) {
        errors.push(`[${ns}] "${key}": placeholder "{{${ph}}}" present in EN but missing in HI`);
      }
    }
  }
  return errors;
}

/**
 * Check that HI strings don't contain raw Latin letters (except allow-list and placeholders).
 */
function latinCheck(hi: StringRecord, ns: string): string[] {
  const errors: string[] = [];
  for (const [key, value] of Object.entries(hi)) {
    if (hasRawLatin(key, value)) {
      errors.push(`[${ns}] Hindi string "${key}" contains raw Latin characters: "${value}"`);
    }
  }
  return errors;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('i18n key parity — EN vs HI', () => {
  it('common namespace: EN and HI have the same keys', () => {
    const errors = parityCheck(enCommon as StringRecord, hiCommon as StringRecord, 'common');
    expect(errors, errors.join('\n')).toHaveLength(0);
  });

  it('child namespace: EN and HI have the same keys', () => {
    const errors = parityCheck(enChild as StringRecord, hiChild as StringRecord, 'child');
    expect(errors, errors.join('\n')).toHaveLength(0);
  });

  it('parent namespace: EN and HI have the same keys', () => {
    const errors = parityCheck(enParent as StringRecord, hiParent as StringRecord, 'parent');
    expect(errors, errors.join('\n')).toHaveLength(0);
  });
});

describe('i18n placeholder parity — {{vars}} present in both languages', () => {
  it('common namespace: all EN placeholders exist in HI', () => {
    const errors = placeholderCheck(enCommon as StringRecord, hiCommon as StringRecord, 'common');
    expect(errors, errors.join('\n')).toHaveLength(0);
  });

  it('child namespace: all EN placeholders exist in HI', () => {
    const errors = placeholderCheck(enChild as StringRecord, hiChild as StringRecord, 'child');
    expect(errors, errors.join('\n')).toHaveLength(0);
  });

  it('parent namespace: all EN placeholders exist in HI', () => {
    const errors = placeholderCheck(enParent as StringRecord, hiParent as StringRecord, 'parent');
    expect(errors, errors.join('\n')).toHaveLength(0);
  });
});

describe('Hindi strings contain no raw Latin letters', () => {
  it('common HI: no raw Latin', () => {
    const errors = latinCheck(hiCommon as StringRecord, 'common');
    expect(errors, errors.join('\n')).toHaveLength(0);
  });

  it('child HI: no raw Latin (except allow-list)', () => {
    const errors = latinCheck(hiChild as StringRecord, 'child');
    expect(errors, errors.join('\n')).toHaveLength(0);
  });

  it('parent HI: no raw Latin (except allow-list)', () => {
    const errors = latinCheck(hiParent as StringRecord, 'parent');
    expect(errors, errors.join('\n')).toHaveLength(0);
  });
});

// ── Voice selection logic (pure, no DOM) ─────────────────────────────────────
// We re-implement the same priority logic from useSpeechSynthesis here as a
// pure function so it can be tested without a browser.

type FakeVoice = { lang: string; name: string };

function pickVoicePure(lang: 'en' | 'hi', voices: FakeVoice[]): FakeVoice | null {
  if (!voices.length) return null;

  if (lang === 'hi') {
    const hiIN = voices.find((v) => v.lang.toLowerCase() === 'hi-in');
    if (hiIN) return hiIN;
    const hiGoogle = voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith('hi') &&
        (v.name.toLowerCase().includes('google') || v.name.toLowerCase().includes('microsoft')),
    );
    if (hiGoogle) return hiGoogle;
    return voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ?? null;
  }

  // English — prefer en-US to avoid accent mismatch
  const enUS = voices.find((v) => v.lang.toLowerCase() === 'en-us');
  if (enUS) return enUS;
  const enGB = voices.find((v) => v.lang.toLowerCase() === 'en-gb');
  if (enGB) return enGB;
  return voices.find((v) => v.lang.toLowerCase().startsWith('en')) ?? null;
}

describe('voice selection priority', () => {
  const hiIN: FakeVoice  = { lang: 'hi-IN', name: 'Google हिन्दी' };
  const hiAny: FakeVoice = { lang: 'hi',    name: 'Hindi' };
  const enUS: FakeVoice  = { lang: 'en-US', name: 'Google US English' };
  const enGB: FakeVoice  = { lang: 'en-GB', name: 'Google UK English' };

  it('hi: picks hi-IN before any other Hindi voice', () => {
    const result = pickVoicePure('hi', [hiAny, hiIN, enUS]);
    expect(result?.lang).toBe('hi-IN');
  });

  it('hi: falls back to any hi-* when hi-IN is absent', () => {
    const result = pickVoicePure('hi', [enUS, hiAny]);
    expect(result?.lang).toBe('hi');
  });

  it('hi: returns null when no Hindi voice exists', () => {
    const result = pickVoicePure('hi', [enUS, enGB]);
    expect(result).toBeNull();
  });

  it('en: picks en-US before en-GB', () => {
    const result = pickVoicePure('en', [enGB, enUS]);
    expect(result?.lang).toBe('en-US');
  });

  it('en: picks en-US when en-IN is present (en-IN is not preferred)', () => {
    const enIN: FakeVoice = { lang: 'en-IN', name: 'Google English (India)' };
    const result = pickVoicePure('en', [enIN, enUS, enGB]);
    expect(result?.lang).toBe('en-US');
  });

  it('en: picks en-GB when en-US is absent', () => {
    const result = pickVoicePure('en', [enGB]);
    expect(result?.lang).toBe('en-GB');
  });

  it('en: returns null when no English voice exists', () => {
    const result = pickVoicePure('en', [hiIN]);
    expect(result).toBeNull();
  });
});
