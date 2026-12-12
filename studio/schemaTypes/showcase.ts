import { defineArrayMember, defineField, defineType } from 'sanity';
import { body } from './body';
import { checkMedia } from './media';

const requiredText = (name: string, title: string, length: number) =>
  defineField({
    name,
    title,
    type: 'string',
    validation: (rule) => rule.required().max(length).regex(/\S/, { name: 'descriptive text' }),
  });

const image = (name: string, title: string) =>
  defineField({
    name,
    title,
    type: 'object',
    fields: [
      defineField({
        name: 'asset',
        title: 'Cloudinary image',
        type: 'cloudinary.asset',
        validation: (rule) => rule.required().custom((value) => checkMedia(value)),
      }),
      requiredText('alt', 'Alt text', 200),
    ],
    preview: { select: { title: 'alt' } },
  });

const seo = defineField({
  name: 'seo',
  group: 'sharing',
  title: 'Search and sharing',
  type: 'object',
  fields: [
    defineField({
      name: 'title',
      title: 'Page title',
      type: 'string',
      validation: (r) => r.max(80),
    }),
    defineField({
      name: 'description',
      type: 'text',
      rows: 3,
      validation: (r) => r.max(180),
    }),
    image('image', 'Social preview image'),
  ],
});

export const hubHome = defineType({
  name: 'hubHome',
  title: 'Homepage',
  groups: [
    { name: 'content', title: 'Introduction', default: true },
    { name: 'team', title: 'Team' },
    { name: 'sharing', title: 'Search and sharing' },
  ],
  type: 'document',
  description: 'Edit the flagship introduction, team and homepage metadata.',
  fields: [
    defineField({
      name: 'intro',
      group: 'content',
      title: 'Reliquary introduction',
      type: 'text',
      rows: 3,
      validation: (r) => r.max(240),
    }),
    defineField({
      name: 'team',
      group: 'team',
      title: 'Team profiles',
      type: 'array',
      of: [
        defineArrayMember({
          name: 'member',
          type: 'object',
          fields: [
            requiredText('name', 'Display name', 80),
            requiredText('role', 'Role', 90),
            defineField({
              name: 'bio',
              type: 'text',
              rows: 3,
              validation: (r) => r.max(360),
            }),
            defineField({
              name: 'link',
              type: 'url',
              validation: (r) => r.uri({ scheme: ['https'] }),
            }),
            image('portrait', 'Portrait'),
          ],
          preview: { select: { title: 'name', subtitle: 'role' } },
        }),
      ],
    }),
    seo,
  ],
  preview: {
    select: { subtitle: 'intro' },
    prepare: ({ subtitle }) => ({ title: 'The 40 Thieves', subtitle }),
  },
});

export const projectShowcase = defineType({
  name: 'projectShowcase',
  title: 'Project showcase',
  groups: [
    { name: 'content', title: 'Overview', default: true },
    { name: 'media', title: 'Media' },
    { name: 'sharing', title: 'Search and sharing' },
  ],
  type: 'document',
  fields: [
    defineField({
      name: 'slug',
      group: 'content',
      title: 'Repository slug',
      type: 'slug',
      description:
        'Match the project URL exactly, for example reliquary-tc. Use one showcase per project.',
      validation: (r) =>
        r
          .required()
          .custom(
            (s) =>
              !s ||
              /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.current ?? '') ||
              'Enter a lowercase project slug.',
          ),
    }),
    defineField({
      name: 'summary',
      group: 'content',
      title: 'Project introduction',
      type: 'text',
      rows: 3,
      validation: (r) => r.required().max(280),
    }),
    { ...body, group: 'content' },
    defineField({
      name: 'gallery',
      group: 'media',
      description:
        'The first item spans the content column. Drag to reorder. The first screenshot doubles as the sharing image unless you choose another. Videos play without sound.',
      title: 'Screenshots and silent demos',
      type: 'array',
      of: [
        defineArrayMember({
          name: 'media',
          type: 'object',
          fields: [
            defineField({
              name: 'asset',
              title: 'Cloudinary asset',
              type: 'cloudinary.asset',
              validation: (r) => r.required().custom((value) => checkMedia(value, true)),
            }),
            requiredText('alt', 'Image description or video text equivalent', 500),
            defineField({
              name: 'caption',
              type: 'string',
              validation: (r) => r.max(280),
            }),
          ],
          preview: {
            select: {
              caption: 'caption',
              alt: 'alt',
              type: 'asset.resource_type',
              width: 'asset.width',
              height: 'asset.height',
            },
            prepare({ caption, alt, type, width, height }) {
              return {
                title: caption || alt || 'Choose media',
                subtitle: [type, width && height ? String(width) + ' × ' + String(height) : null]
                  .filter(Boolean)
                  .join(' · '),
              };
            },
          },
        }),
      ],
    }),
    seo,
  ],
  preview: { select: { title: 'slug.current', subtitle: 'summary' } },
});

export const category = defineField({
  name: 'category',
  title: 'Entry type',
  type: 'string',
  initialValue: 'Update',
  options: {
    list: ['Update', 'Journal', 'Article', 'Roadmap', 'Announcement'],
  },
});
