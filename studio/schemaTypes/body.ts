import { defineArrayMember, defineField } from 'sanity';
import { checkMedia } from './media';
import { checkSlug, slugPattern } from './slug';

/**
 * Rich text for the40thieves.dev. The site reduces the rendered HTML to a strict allowlist, so
 * the editor offers only what survives it: headings two levels down, lists, quotes, code,
 * emphasis and https links.
 */
export const body = defineField({
  name: 'body',
  title: 'Body',
  type: 'array',
  of: [
    defineArrayMember({
      type: 'block',
      styles: [
        { title: 'Normal', value: 'normal' },
        { title: 'Heading', value: 'h2' },
        { title: 'Subheading', value: 'h3' },
        { title: 'Quote', value: 'blockquote' },
      ],
      lists: [
        { title: 'Bullet', value: 'bullet' },
        { title: 'Numbered', value: 'number' },
      ],
      marks: {
        decorators: [
          { title: 'Strong', value: 'strong' },
          { title: 'Emphasis', value: 'em' },
          { title: 'Code', value: 'code' },
        ],
        annotations: [
          defineArrayMember({
            name: 'link',
            type: 'object',
            title: 'Link',
            fields: [
              defineField({
                name: 'href',
                title: 'URL',
                type: 'url',
                validation: (Rule) => Rule.required().uri({ scheme: ['https', 'http', 'mailto'] }),
              }),
            ],
          }),
        ],
      },
    }),
    defineArrayMember({
      name: 'figure',
      title: 'Image',
      type: 'object',
      fields: [
        defineField({
          name: 'asset',
          title: 'Image',
          type: 'cloudinary.asset',
          validation: (Rule) => Rule.required().custom((value) => checkMedia(value)),
        }),
        defineField({
          name: 'alt',
          title: 'Alt text',
          type: 'string',
          description: 'What the image shows, for readers who cannot see it.',
          validation: (Rule) => Rule.required().max(200).regex(/\S/, { name: 'descriptive text' }),
        }),
        defineField({
          name: 'caption',
          title: 'Caption',
          type: 'string',
          validation: (Rule) => Rule.max(280),
        }),
      ],
      preview: {
        select: { title: 'alt', subtitle: 'caption' },
      },
    }),
  ],
});

export const editorialSlug = defineField({
  name: 'slug',
  title: 'Slug',
  type: 'slug',
  options: { source: 'title' },
  validation: (rule) => rule.required().custom(checkSlug),
});

/** Slug of a project listed in the hub manifest, for example `codecalc`. */
export const project = defineField({
  name: 'project',
  title: 'Project',
  type: 'string',
  description:
    'Manifest slug of the project this is about (for example codecalc). Leave empty for site-wide notes.',
  validation: (Rule) =>
    Rule.regex(slugPattern, {
      name: 'project slug',
      invert: false,
    }),
});

export const publishedAt = defineField({
  name: 'publishedAt',
  title: 'Published at',
  type: 'datetime',
  initialValue: () => new Date().toISOString(),
  validation: (Rule) => Rule.required(),
});
