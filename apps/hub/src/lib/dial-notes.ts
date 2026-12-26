// Each fictional notebook holds twenty one-section Markdown notes. No vault input.
const projects = [
  ['Alder', 'trail maps', 'contours'],
  ['Birch', 'field recordings', 'waveforms'],
  ['Cedar', 'harbor charts', 'tides'],
  ['Dune', 'weather logs', 'pressure'],
  ['Elm', 'type specimens', 'ligatures'],
  ['Flint', 'star charts', 'constellations'],
  ['Grove', 'garden plans', 'seedlings'],
  ['Heath', 'photo essays', 'negatives'],
  ['Iris', 'color studies', 'pigments'],
  ['Juniper', 'bird sightings', 'migrations'],
] as const;

export function sampleNotes() {
  return projects.flatMap(([name, subject, tag]) => {
    const notes = [
      [
        'Offline index',
        `Build a local index of the ${subject}. Keep the titles searchable when the connection drops.`,
      ],
      [
        'Deploy checklist',
        `Check the ${subject} on a phone before we deploy. Open the first entry under ${tag}.`,
      ],
      [
        'Offline field guide',
        `Pack the ${subject} with the field guide so the team can read them offline.`,
      ],
      [
        'Index rebuild',
        `Rebuild the index after renaming ${tag}. Confirm the old links still resolve.`,
      ],
      [
        'Deploy rollback',
        `If the next deploy loses the ${tag} collection, restore the last snapshot and record the revision.`,
      ],
      [
        'Import guide',
        `Import the ${subject} in small batches. Use ${name} as the notebook title.`,
      ],
      [
        'Tag index',
        `Add ${tag} to the index. Cross-link the collection with the original ${subject}.`,
      ],
      [
        'Offline edits',
        `Save offline changes to ${tag} separately. Compare timestamps before merging.`,
      ],
      [
        'Cache policy',
        `Keep the latest ${subject} in the cache for offline reading. Drop older revisions first.`,
      ],
      ['Quick start guide', `Open the ${name} notebook, select ${tag} and pin a favorite entry.`],
      [
        'Preview guide',
        `Use the preview to compare ${subject} on a narrow display and a large monitor.`,
      ],
      [
        'Export guide',
        `Export the ${subject} as Markdown. Preserve relative links and the ${tag} folder.`,
      ],
      [
        'Search index',
        `Search the index for ${tag}. Rank titles before passing mentions in a longer note.`,
      ],
      [
        'Field review',
        `The ${subject} need a second review. Mark any uncertain entries in pencil.`,
      ],
      [
        'Backup schedule',
        `Archive the ${name} notebook every Friday. Check the backup by restoring one entry.`,
      ],
      [
        'Restore guide',
        `Open a copy of the ${subject} and verify the ${tag} links before replacing any files.`,
      ],
      [
        'Sync conflicts',
        `Keep both copies of a disputed entry in ${tag}. Ask the last editor to compare them.`,
      ],
      [
        'Keyboard shortcuts',
        `Use the arrow keys to browse ${subject}. Return to the search field with Escape.`,
      ],
      [
        'Archive layout',
        `Organize ${subject} by year. Keep the original filenames inside each folder.`,
      ],
      [
        'Release notes',
        `The ${name} collection now includes a short introduction to ${tag} and a printable summary.`,
      ],
    ] as const;
    return notes.map(([title, text]) => ({
      path: `${name}/${title}.md`,
      title,
      text,
      body: `# ${title} · ${name}\n\n${text}`,
    }));
  });
}
