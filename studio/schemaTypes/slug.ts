// Keep this in sync with the hub's packages/schemas/src/editorial.ts.
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function checkSlug(value: { current?: string } | undefined) {
  return (
    slugPattern.test(value?.current ?? '') ||
    'Use lowercase letters, numbers and single hyphens between words.'
  );
}
