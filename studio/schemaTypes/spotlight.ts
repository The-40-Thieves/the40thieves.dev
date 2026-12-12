import { StarIcon } from '@sanity/icons/Star';
import { defineField, defineType } from 'sanity';

import { body, project, publishedAt } from './body';
import { checkMedia } from './media';

/** One highlighted item on the the40thieves.dev home page; the newest published one shows. */
export const spotlight = defineType({
  name: 'spotlight',
  title: 'Spotlight',
  type: 'document',
  icon: StarIcon,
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
      description: 'One or two sentences shown under the title.',
      validation: (Rule) => Rule.required().max(280),
    }),
    body,
    project,
    defineField({
      name: 'image',
      title: 'Image',
      type: 'cloudinary.asset',
      validation: (rule) => rule.custom((value) => checkMedia(value)),
      description: 'Optional image for the spotlight and the default homepage sharing image.',
    }),
    defineField({
      name: 'imageAlt',
      title: 'Image alt text',
      type: 'string',
      description: 'What the image shows, for readers who cannot see it. Required with an image.',
      validation: (Rule) =>
        Rule.max(200).custom((alt, context) => {
          const image = (context.document as { image?: unknown } | undefined)?.image;
          if (image && !alt?.trim()) return 'Alt text is required when an image is set.';
          return true;
        }),
    }),
    defineField({
      name: 'link',
      title: 'Link',
      type: 'url',
      description:
        'Where the title points. Without it the title links to the project page, if any.',
      validation: (Rule) => Rule.uri({ scheme: ['https', 'http'] }),
    }),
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
