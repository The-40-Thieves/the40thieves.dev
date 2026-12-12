import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import MiniSearch from 'minisearch';
import { ArrowUpRight, CornerDownLeft } from 'lucide-react';
import type { Destination } from '../pages/search.json.ts';
import { Command, CommandInput, CommandList, CommandItem } from './ui/command';

function Palette({
  items,
  index,
  dialog,
}: {
  items: Destination[];
  index: MiniSearch;
  dialog: HTMLDialogElement;
}) {
  const [query, setQuery] = useState('');
  const results = query.trim()
    ? index
        .search(query.trim(), {
          prefix: true,
          fuzzy: query.length > 3 ? 0.2 : false,
          boost: { title: 5 },
          boostDocument: (id) => {
            const item = items[Number(id)];
            const project = item.kind === 'Project' || item.kind === 'In development';
            return project && item.title.toLowerCase().startsWith(query.trim().toLowerCase())
              ? 3
              : 1;
          },
          combineWith: 'AND',
        })
        .slice(0, 15)
        .map((hit) => items[Number(hit.id)])
    : items.slice(0, 11);
  return (
    <Command label="Search the site" loop shouldFilter={false}>
      <CommandInput
        autoFocus
        placeholder="Search projects, docs and resources"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        {results.length === 0 && (
          <p role="status" className="p-6 text-muted-foreground">
            No results. Try a project or tool name.
          </p>
        )}
        {results.map((item) => (
          <CommandItem
            key={item.href}
            value={item.href}
            onSelect={() => {
              dialog.close();
              window.location.assign(item.href);
            }}
          >
            <span className="min-w-0 wrap-anywhere">{item.title}</span>
            <span className="ml-auto shrink-0 max-w-1/2 text-xs text-muted-foreground">
              {item.kind}
            </span>
            {item.href.startsWith('https:') ? (
              <ArrowUpRight aria-hidden />
            ) : (
              <CornerDownLeft aria-hidden />
            )}
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  );
}

export async function createPalette(dialog: HTMLDialogElement, host: HTMLElement) {
  const response = await fetch('/search.json');
  if (!response.ok) throw new Error('Search unavailable');
  const items = await response.json<Destination[]>();
  const index = new MiniSearch({ fields: ['title', 'kind', 'text'] });
  index.addAll(items.map((item, id) => ({ ...item, id })));
  const root = createRoot(host);
  let key = 0;
  return () => {
    root.render(<Palette key={++key} items={items} index={index} dialog={dialog} />);
  };
}
