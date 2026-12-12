import { EyeOpenIcon } from '@sanity/icons/EyeOpen';
import { defineField, defineType } from 'sanity';

/**
 * Moderation queue for the40thieves.dev (PLAN Phase 7). Items arrive from the site's Workers;
 * editors approve or reject them here. Nothing on the site renders them before Phase 7.
 */
export const moderationItem = defineType({
  name: 'moderationItem',
  title: 'Moderation item',
  type: 'document',
  icon: EyeOpenIcon,
  fields: [
    defineField({
      name: 'kind',
      title: 'Kind',
      type: 'string',
      options: {
        list: [
          { title: 'Comment', value: 'comment' },
          { title: 'Submission', value: 'submission' },
          { title: 'Report', value: 'report' },
        ],
        layout: 'radio',
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'status',
      title: 'Status',
      type: 'string',
      options: {
        list: [
          { title: 'Pending', value: 'pending' },
          { title: 'Approved', value: 'approved' },
          { title: 'Rejected', value: 'rejected' },
        ],
        layout: 'radio',
      },
      initialValue: 'pending',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'source',
      title: 'Source',
      type: 'url',
      description: 'The page or repository the item came from.',
      validation: (Rule) => Rule.uri({ scheme: ['https', 'http'] }),
    }),
    defineField({
      name: 'submittedAt',
      title: 'Submitted at',
      type: 'datetime',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'submitter',
      title: 'Submitter',
      type: 'string',
      description: 'Display name or handle as given; never an email address.',
    }),
    defineField({
      name: 'content',
      title: 'Content',
      type: 'text',
      rows: 6,
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'notes',
      title: 'Moderator notes',
      type: 'text',
      rows: 3,
    }),
  ],
  orderings: [
    {
      title: 'Newest first',
      name: 'submittedAtDesc',
      by: [{ field: 'submittedAt', direction: 'desc' }],
    },
  ],
  preview: {
    select: { title: 'content', subtitle: 'status' },
  },
});
