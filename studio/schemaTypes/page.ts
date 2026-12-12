import { DocumentIcon } from '@sanity/icons/Document';
import { defineField, defineType } from 'sanity';

import { body } from './body';

/** A standalone editorial page for the40thieves.dev (rendered once the site routes them). */
export const page = defineType({
  name: 'page',
  title: 'Page',
  type: 'document',
  icon: DocumentIcon,
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      validation: (Rule) => Rule.required().max(120),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      options: { source: 'title' },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'summary',
      title: 'Summary',
      type: 'text',
      rows: 3,
      description: 'Meta description and the line under the title.',
      validation: (Rule) => Rule.required().max(280),
    }),
    body,
  ],
  preview: {
    select: { title: 'title', subtitle: 'slug.current' },
  },
});
