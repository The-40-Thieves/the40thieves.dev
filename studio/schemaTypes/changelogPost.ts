import { DocumentTextIcon } from '@sanity/icons/DocumentText';
import { defineField, defineType } from 'sanity';

import { category } from './showcase';
import { body, editorialSlug, project, publishedAt } from './body';

/** One entry on the40thieves.dev/changelog, newest first. */
export const changelogPost = defineType({
  name: 'changelogPost',
  title: 'Changelog post',
  type: 'document',
  icon: DocumentTextIcon,
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      validation: (Rule) => Rule.required().max(120),
    }),
    editorialSlug,
    defineField({
      name: 'summary',
      title: 'Summary',
      type: 'text',
      rows: 3,
      validation: (Rule) => Rule.required().max(280),
    }),
    category,
    body,
    project,
    publishedAt,
  ],
  orderings: [
    {
      title: 'Newest first',
      name: 'publishedAtDesc',
      by: [{ field: 'publishedAt', direction: 'desc' }],
    },
  ],
  preview: {
    select: { title: 'title', subtitle: 'summary' },
  },
});
