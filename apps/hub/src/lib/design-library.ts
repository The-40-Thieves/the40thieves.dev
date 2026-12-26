import {
  DESIGN_USES,
  designLibrarySchema,
  type DesignCategory,
  type DesignItem,
  type DesignLibrary,
  type DesignUse,
} from '@the40thieves/schemas';

import raw from '../../../../data/design-library.json' with { type: 'json' };

/**
 * `data/design-library.json`, validated once at build time. The `/design/library/` page, its
 * Markdown twin and the JSON route all read this one value, so they never disagree.
 */
export const designLibrary: DesignLibrary = designLibrarySchema.parse(raw);

/** Compare the normalized origin and case-sensitive path of the validated HTTPS deed. */
export function licenceLabel(url: string): string {
  const { origin, pathname } = new URL(url);
  return origin === 'https://creativecommons.org' &&
    pathname.replace(/\/$/, '') === '/licenses/by/4.0'
    ? 'CC BY 4.0'
    : 'Source licence';
}

/** The label and one-line meaning of each use status, in schema order. */
export const USE_NOTES: Record<DesignUse, { label: string; note: string }> = {
  clear: {
    label: 'Clear',
    note: 'commercial use is allowed under the stated terms. Keep required notices with distributed copies',
  },
  conditions: {
    label: 'Conditions',
    note: 'check attribution, plan limits, revenue thresholds or source disclosure before use',
  },
  study: {
    label: 'Study',
    note: 'for reference only until you confirm permission for your specific use',
  },
};

/** `205 resources: 61 clear, 19 conditions, 125 study.` */
export function useSummary(file: DesignLibrary): string {
  const parts = DESIGN_USES.map(
    (use) => `${String(file.items.filter((item) => item.use === use).length)} ${use}`,
  );
  return `${String(file.items.length)} resources: ${parts.join(', ')}.`;
}

/** Items grouped by category, in the file's category order; empty categories are left out. */
export function byCategory(
  file: DesignLibrary,
): Array<{ category: DesignCategory; items: DesignItem[] }> {
  return file.categories
    .map((category) => ({
      category,
      items: file.items.filter((item) => item.category === category.id),
    }))
    .filter((group) => group.items.length > 0);
}

/** `example.com` for `https://www.example.com/path`. */
export function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./, '');
}
