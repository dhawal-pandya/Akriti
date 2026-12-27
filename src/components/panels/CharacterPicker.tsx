import { useMemo, useState } from 'react';
import { CHARACTER_CLASSES, CHARACTERS, type CharacterClass } from '../../data/characters/characters';
import { applyCharacter, matchingCharacters } from '../../features/figures/characterActions';
import { useFigureStore } from '../../store/figureStore';

const heading = 'text-xs font-medium uppercase tracking-wider text-fg-subtle';

/**
 * Characters (Phase 13.5): ready looks by class, the rakshasas, the vanaras
 * in both readings, the devas and the Ramayana's people. Picking one dresses
 * the selected figure in it; the pose stays.
 */
export function CharacterPicker() {
  // Re-render when the figure's look changes, so the matching character shows as picked.
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const shape = useFigureStore((s) => s.shape);
  const attachments = useFigureStore((s) => s.attachments);
  const limbs = useFigureStore((s) => s.limbs);
  const garments = useFigureStore((s) => s.garments);
  const matches = useMemo(() => matchingCharacters(), [bodyModelId, shape, attachments, limbs, garments]);
  // Two characters can share a look (Vali and Sugriva): the one picked here shows as picked.
  const [picked, setPicked] = useState<string | null>(null);
  const active = picked && matches.includes(picked) ? picked : (matches[0] ?? null);
  const [cls, setCls] = useState<CharacterClass>(() => CHARACTERS.find((c) => c.id === active)?.class ?? 'rakshasa');
  const info = CHARACTER_CLASSES.find((c) => c.id === cls)!;
  return (
    <section className="space-y-2" aria-label="Characters">
      <h3 className={heading}>Characters</h3>
      <p className="text-xs text-fg-subtle">A whole look at once: body, build, hair, skin, worn items and clothes. The pose, and what the hands hold, stay.</p>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Character classes">
        {CHARACTER_CLASSES.map((c) => (
          <button
            key={c.id}
            type="button"
            data-testid={`character-class-${c.id}`}
            aria-pressed={cls === c.id}
            onClick={() => setCls(c.id)}
            className={`h-7 rounded-full border px-2.5 text-xs font-medium ${cls === c.id ? 'border-accent bg-accent text-accent-fg' : 'border-line text-fg-muted hover:text-fg'}`}
          >
            {c.name}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-fg-subtle">{info.note}</p>
      <ul className="space-y-1" aria-label={info.name}>
        {CHARACTERS.filter((c) => c.class === cls).map((c) => (
          <li key={c.id}>
            <button
              type="button"
              data-testid={`character-${c.id}`}
              aria-pressed={active === c.id}
              onClick={() => {
                setPicked(c.id);
                applyCharacter(c.id);
              }}
              title={[c.description, ...(c.sources ?? []).map((s) => `Source: ${s}`)].join('\n')}
              className={`w-full rounded-md border p-2 text-left ${active === c.id ? 'border-accent bg-accent/10' : 'border-line hover:bg-surface-hover'}`}
            >
              <span className="block text-sm font-medium text-fg">{c.name}</span>
              <span className="line-clamp-2 block text-[11px] leading-tight text-fg-subtle">{c.description}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
