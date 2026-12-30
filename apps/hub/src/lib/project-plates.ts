/** Each plate links to a real step on the page. The hero summary still comes
 * from the publication, including changes published through Sanity. */
interface Plate {
  label: string;
  lead?: string;
  example?: { title: string; description: string };
}

export const plates: Partial<Record<string, Plate>> = {
  'aetheris-rs': {
    label: 'Check disk activity',
    lead: 'How much does a model write to disk?',
    example: {
      title: 'Writes above idle',
      description:
        'Compare a local model run with an equally long idle period on the same SSD. Select a reading to see how the estimate works.',
    },
  },
  'agent-graph': {
    label: 'Trace a file',
    example: {
      title: 'Who edited the file?',
      description:
        'Follow a file across coding sessions. Select an edit to see exactly what changed in this sample.',
    },
  },
  'alexandria-mcp': {
    label: 'Explore sources',
    lead: 'Go from a question to a citation.',
    example: {
      title: 'Source selection',
      description:
        'Switch between papers, medicine, and news to see which libraries could answer each sample query.',
    },
  },
  'audio-forge': {
    label: 'Adjust gain',
    lead: 'Is your track ready for release?',
    example: {
      title: 'Signal level',
      description:
        'Move the slider to see how gain changes the amplitude of a sample waveform. This preview is silent.',
    },
  },
  caravanserai: {
    label: 'Move a task',
    example: {
      title: 'Task handoff',
      description:
        'Advance a card through the three lanes. Reset the sample board to try a different order.',
    },
  },
  codecalc: {
    label: 'Convert a number',
    lead: 'Check the answer your agent gives you.',
    example: {
      title: 'Number systems',
      description:
        'Enter a whole number from 0 to 65,535 to see the same value in hexadecimal and binary.',
    },
  },
  'deepmind-math-ds': {
    label: 'Order tasks',
    example: {
      title: 'Which step is ready?',
      description:
        'Build a valid task order. Each step unlocks once all of its prerequisites are complete.',
    },
    lead: 'Match the problem to a solver.',
  },
  github: {
    label: 'Reporting guide',
    example: {
      title: 'Choose a reporting path',
      description: 'Select the kind of report. Always check the project’s own policy first.',
    },
    lead: 'Where should a report go?',
  },
  'homebrew-tap': { label: 'Check a version' },
  'own-the-house': {
    label: 'Prepare the host',
    example: {
      title: 'Host readiness',
      description:
        'Check off the prerequisites before configuring the gateway. This checklist stays in this tab.',
    },
  },
  'scoop-bucket': { label: 'Check commands' },
  specter: { label: 'Map the services' },
  morgiana: { label: 'Explore source' },
  'suavecitos-soundboost-ai-toolkit': {
    label: 'Audit a mix',
    lead: 'Start with the audio on your machine.',
  },
  'the40thieves-dev': {
    label: 'Trace a change',
    example: {
      title: 'Follow a publication',
      description: 'Inspect each step from a repository change to the public project catalog.',
    },
    lead: 'How does a commit reach this page?',
  },
};
