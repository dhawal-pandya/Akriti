import { ICONOGRAPHIC_MAP } from '../bodies/iconographic';
import { ICONIC_SKINS } from '../defaults/skinTones';
import { GARMENT_MAP } from '../garments/garments';
import { RAVANA_ARMS, type FigureLook, type ResolvedFigure, type SceneArm, type SceneFigure } from '../scenes/sceneTemplates';

/**
 * Characters (Roadmap 2, Phase 13.5): looks to reuse, as data. A character
 * is a figure without a pose or a place: its body, build, hair, skin, worn
 * items, garments, extra heads and size, and for a few (Ravana) the extra
 * arms with what they hold. Picking one in Body → Type dresses the selected
 * figure in it and keeps its pose (`features/figures/characterActions.ts`);
 * a scene figure names one with `character:` and overrides what it likes.
 *
 * Characters are grouped in classes, the kinds of being the epics describe.
 * Where Valmiki describes a character, the look follows him and the source
 * is given; the rest is a sensible default, said so in the description.
 */

export type CharacterClass = 'rakshasa' | 'vanara' | 'vanara-masked' | 'deva' | 'human';

export interface Character {
  id: string;
  name: string;
  class: CharacterClass;
  description: string;
  /** Where the look comes from (Valmiki first). */
  sources?: string[];
  look: FigureLook;
  /** Extra arms with their items, in place of the figure's own extra arms (Ravana's eighteen). */
  arms?: SceneArm[];
}

export const CHARACTER_CLASSES: readonly { id: CharacterClass; name: string; note: string }[] = [
  { id: 'rakshasa', name: 'Rakshasas', note: 'Ravana’s people, of many forms: very tall or very short, pot-bellied, handsome or misshapen (Sundara Kanda 4).' },
  { id: 'vanara', name: 'Vanaras', note: 'Monkey faces, fur and tails, the Mighty build, arms reaching to the knees.' },
  { id: 'vanara-masked', name: 'Vanaras as men', note: 'An experiment: the reading that takes the vanaras as men, here in monkey masks, with tails worn as jewelled ornaments.' },
  { id: 'deva', name: 'Devas', note: 'The gods, on the daśatāla canon: a larger frame than men’s.' },
  { id: 'human', name: 'People of the Ramayana', note: 'Rama, Lakshmana, Sita and the sage Vasishtha, as the gallery shows them.' },
];

const SHYAMA = ICONIC_SKINS.find((s) => s.id === 'shyama')!;
const DHOTI_ORANGE = GARMENT_MAP.get('dhoti-kaccha')!.look.base;
const DASHATALA = ICONOGRAPHIC_MAP.get('dashatala')!.values;

/** Ravana’s colour, like a dark rain cloud, and his people’s. */
const RAKSHASA_SKIN = { mode: 'custom', rgb: '#2e2c3a' } as const;
const RAKSHASA_JEWELS = ['makara-kundala', 'kantha', 'keyura', 'kankana'];

/** Every vanara with a monkey's face shares one build, so the head is built once for them all; they wear the fighter's kacha. */
const VANARA_BUILD = { body: 'ubc-male', type: 'mighty', shape: { armLength: 1.3 } } as const;
/** The forest people's cloth: a short dhoti of undyed cotton, off-white, with a plain woven border and no gold. */
const UNDYED_DHOTI = { id: 'dhoti-kaccha', colours: { base: '#e2d8c3', border: '#a8916a', motif: '#7d6748' } };
const ape = (fur: string, skin: string, face: string, eyes: string, worn: string[] = []): FigureLook => ({
  ...VANARA_BUILD,
  hair: null,
  skin: { mode: 'custom', rgb: skin },
  colours: { face, eyes },
  worn: ['vanara-head', 'vanara-fur', 'vanara-tail', ...worn],
  wornHair: { 'vanara-head': { colour: fur }, 'vanara-fur': { colour: fur }, 'vanara-tail': { colour: fur } },
  garments: ['kacha'],
});
/** As men of the forest: the short undyed dhoti, the tail worn over it. */
const masked = (mask: string, tail: string, worn: string[] = []): FigureLook => ({
  ...VANARA_BUILD,
  hair: 'hair-short',
  worn: ['mask-vanara', 'tail-ornament', ...worn],
  wornHair: { 'mask-vanara': { colour: mask }, 'tail-ornament': { colour: tail } },
  garments: [UNDYED_DHOTI],
});

/** Vali and Sugriva looked so alike that Rama could not tell them apart in the fight: one look for both, the garland the only difference. */
const BROTHERS_FUR = '#d6a95a';
/** Shurpanakha's misshapen eyes, *virūpākṣī* (Aranya Kanda 17.10): round, bulging, slanting down; a heavy brow and a broad nose. */
const SHURPANAKHA_FACE = { eyeShape: 1, eyeSize: 0.5, eyeTilt: -0.7, eyesOpen: 0.6, brow: 0.6, nose: 0.6, lips: -0.3, jaw: 0.4 } as const;
/** Hanuman stands taller than the brothers. */
const HANUMAN_SCALE = 1.08;

export const CHARACTERS: readonly Character[] = [
  // ---- rakshasas ------------------------------------------------------------------------
  {
    id: 'ravana',
    name: 'Ravana',
    class: 'rakshasa',
    description: 'Ten heads in a row and twenty arms with a weapon in each, a gold crown on every head, a twirled moustache and fangs, the old scars of his wars, red silk with gold. Larger than men.',
    sources: [
      'Valmiki, Ramayana, Aranya Kanda 32.8: twenty arms and ten necks',
      'Valmiki, Ramayana, Sundara Kanda 49.2–5: a great gold crown hung with pearls; large, sharp, bright fangs',
      'Valmiki, Ramayana, Aranya Kanda 32.7–10: the scars of Airavata’s tusks, the vajra and the discus',
      'Valmiki, Ramayana, Sundara Kanda 27: in Trijata’s dream of his end he wears red (raktavāsāḥ)',
    ],
    look: {
      faceType: 'rugged',
      body: 'ubc-male',
      type: 'muscular',
      scale: 1.35,
      hair: null,
      skin: RAKSHASA_SKIN,
      face: { expression: 'fierce', amount: 0.5 },
      worn: ['kirita-mukuta', 'makara-kundala', 'moustache-twirled', 'fangs', 'kantha', 'haar-layered', 'battle-scars', 'keyura', 'kankana', 'udarabandha', 'nupura'],
      heads: { layout: 'row', count: 10 },
      garments: [
        { id: 'dhoti-silk', colours: { base: '#a8191f', motif: '#f0c45a' } },
        { id: 'sash-hips', colours: { base: '#7f0f15' } },
      ],
    },
    arms: RAVANA_ARMS,
  },
  {
    id: 'ravana-court',
    name: 'Ravana in yellow silk',
    class: 'rakshasa',
    description: 'Ravana as Hanuman first sees him in his palace: the ten heads and gold crowns, the gold-coloured and yellow silk, two arms only (add arms in Body → Limbs).',
    sources: ['Valmiki, Ramayana, Sundara Kanda 10 and 49: Ravana’s gold-coloured and yellow garments, his crown and jewels'],
    look: {
      faceType: 'rugged',
      body: 'ubc-male',
      type: 'muscular',
      scale: 1.35,
      hair: null,
      skin: RAKSHASA_SKIN,
      face: { expression: 'fierce', amount: 0.35 },
      worn: ['kirita-mukuta', 'makara-kundala', 'moustache-twirled', 'fangs', 'kantha', 'haar-layered', 'keyura', 'kankana', 'udarabandha', 'nupura'],
      heads: { layout: 'row', count: 10 },
      garments: ['dhoti-silk', 'sash-hips'],
    },
  },
  {
    id: 'kumbhakarna',
    name: 'Kumbhakarna',
    class: 'rakshasa',
    description: 'Ravana’s giant brother, woken from his long sleep for the war: a huge, heavy body, wild hair, fangs, a crown and armlets. Shown here twice a man’s height.',
    sources: ['Valmiki, Ramayana, Yuddha Kanda: Kumbhakarna woken for the war, as huge as a mountain'],
    look: {
      faceType: 'broad',
      body: 'ubc-male',
      type: 'heavy',
      scale: 2,
      hair: 'hair-wild',
      hairParams: { colour: '#1b1410', length: 0.5 },
      skin: { mode: 'custom', rgb: '#3a3540' },
      face: { expression: 'fierce', amount: 0.55 },
      worn: ['karanda-mukuta', 'fangs', ...RAKSHASA_JEWELS],
      garments: [{ id: 'dhoti-silk', colours: { base: '#5b1d1a' } }],
    },
  },
  {
    id: 'indrajit',
    name: 'Indrajit',
    class: 'rakshasa',
    description: 'Ravana’s son, who defeated Indra: a young warrior, handsome and strong, crowned and jewelled. His build and dress are this app’s choice.',
    look: {
      faceType: 'noble',
      vary: 13,
      body: 'ubc-male',
      type: 'superhero',
      scale: 1.1,
      hair: 'hair-long',
      skin: { mode: 'custom', rgb: '#3a3540' },
      face: { expression: 'fierce', amount: 0.25 },
      worn: ['kirita-mukuta', 'moustache', ...RAKSHASA_JEWELS, 'haar-layered'],
      garments: [{ id: 'dhoti-silk', colours: { base: '#a8191f', motif: '#f0c45a' } }],
    },
  },
  {
    id: 'rakshasa-tall',
    name: 'Rakshasa, very tall',
    class: 'rakshasa',
    description: 'A tall, lean rakshasa with a long neck and long limbs, wild hair and fangs.',
    sources: ['Valmiki, Ramayana, Sundara Kanda 4.15–19: rakshasas very tall and very short, lean and pot-bellied'],
    look: {
      faceType: 'ascetic',
      body: 'ubc-male',
      type: 'lean',
      shape: { height: 1.15, neckLength: 1.25, armLength: 1.12, legLength: 1.08, weight: -0.6 },
      scale: 1.2,
      hair: 'hair-wild',
      hairParams: { colour: '#2a1d16', length: 0.5 },
      skin: { mode: 'custom', rgb: '#4a3b35' },
      face: { expression: 'fierce', amount: 0.45 },
      worn: ['fangs', 'kankana'],
      garments: [{ id: 'dhoti-kaccha', colours: { base: '#3d3a2a' } }],
    },
  },
  {
    id: 'rakshasa-pot-bellied',
    name: 'Rakshasa, short and pot-bellied',
    class: 'rakshasa',
    description: 'A short rakshasa with thick limbs, a large head and a great round belly, fangs and wild hair.',
    sources: ['Valmiki, Ramayana, Sundara Kanda 4.15–19: rakshasas very tall and very short, lean and pot-bellied'],
    look: {
      faceType: 'soft-round',
      body: 'ubc-male',
      type: 'dwarf',
      shape: { belly: 1, headSize: 1.2 },
      scale: 0.9,
      hair: 'hair-curly',
      hairParams: { colour: '#1b1410' },
      skin: { mode: 'custom', rgb: '#3a3540' },
      face: { expression: 'fierce', amount: 0.5 },
      worn: ['fangs', 'kantha'],
      garments: [{ id: 'dhoti-kaccha', colours: { base: '#5b1d1a' } }],
    },
  },
  {
    id: 'rakshasa-misshapen',
    name: 'Rakshasa, misshapen',
    class: 'rakshasa',
    description: 'A misshapen rakshasa: a large head on a short neck, a heavy brow, jaw and nose, hunched shoulders, long arms and big hands on short legs, a belly. Valmiki’s rakshasas include the deformed as well as the handsome.',
    sources: ['Valmiki, Ramayana, Sundara Kanda 4.15–19: some misshapen, some handsome'],
    look: {
      faceType: 'broad',
      body: 'ubc-male',
      type: 'heavy',
      shape: { headSize: 1.3, neckLength: 0.75, shoulderWidth: 1.2, muscleShoulders: 1, armLength: 1.3, handSize: 1.3, legLength: 0.85, brow: 1, jaw: 1, nose: 1, cheeks: 0.6, belly: 0.8 },
      scale: 1.1,
      hair: 'hair-dreads',
      hairParams: { colour: '#2a1d16', length: 0.6 },
      skin: { mode: 'custom', rgb: '#4a3b35' },
      face: { expression: 'fierce', amount: 0.7 },
      worn: ['fangs'],
      garments: [{ id: 'dhoti-kaccha', colours: { base: '#3d3a2a' } }],
    },
  },
  {
    id: 'rakshasa-warrior',
    name: 'Rakshasa warrior',
    class: 'rakshasa',
    description: 'A rakshasa of Ravana’s army: big and heavy-muscled, taller than a man, dark, with fangs, a thick moustache and his hair in a topknot, gold at his ears and arms.',
    sources: [
      'Valmiki, Ramayana, Sundara Kanda 4.15–19: rakshasas of many forms, bearing every kind of weapon',
      'Valmiki, Ramayana, Yuddha Kanda 42.36–41: the battalions that rush out of Lanka’s gates',
    ],
    look: {
      faceType: 'rugged',
      body: 'ubc-male',
      type: 'muscular',
      shape: { height: 1.06, shoulderWidth: 1.1, brow: 0.6, jaw: 0.5 },
      scale: 1.12,
      hair: 'hair-topknot',
      hairParams: { colour: '#1d1511' },
      skin: { mode: 'custom', rgb: '#433634' },
      face: { expression: 'fierce', amount: 0.55 },
      worn: ['fangs', 'moustache', 'makara-kundala', 'keyura', 'kankana'],
      garments: [{ id: 'dhoti-kaccha', colours: { base: '#6a2418' } }],
    },
  },
  {
    id: 'shurpanakha',
    name: 'Shurpanakha',
    class: 'rakshasa',
    description: 'Ravana’s sister, as Valmiki sets her against Rama: pot-bellied where he is slim-waisted, with misshapen eyes and copper-coloured hair.',
    sources: ['Valmiki, Ramayana, Aranya Kanda 17.9–10: mahodarī, pot-bellied; virūpākṣī, misshapen-eyed; tāmramūrdhajā, copper-haired'],
    look: {
      body: 'ubc-female',
      type: 'heavy',
      // Misshapen eyes (Phase 13.7): round, bulging and slanting down, under a heavy brow; a broad nose.
      shape: { belly: 1, ...SHURPANAKHA_FACE },
      hair: 'hair-wild',
      hairParams: { colour: '#b5652d', length: 0.7 },
      skin: { mode: 'custom', rgb: '#3a3540' },
      face: { expression: 'fierce', amount: 0.4 },
      worn: ['fangs', 'kantha', 'kankana'],
      garments: [{ id: 'lehenga', colours: { base: '#5b1d1a' } }, 'stanapatta'],
    },
  },
  {
    id: 'shurpanakha-beautiful',
    name: 'Shurpanakha, the lovely form',
    class: 'rakshasa',
    description: 'Shurpanakha as the later tellings have her come to Rama: in a lovely form she takes on, slight and soft, long-haired, in a red silk saree and gold.',
    sources: [
      'Tulsidas, Ramcharitmanas, Aranya Kanda: rucira rūpa dhari prabhu pahiṁ jāī, taking a charming form she went to the Lord',
      'Kamban, Ramavataram, Aranya Kandam, the Surpanakai padalam: she comes to Rama as a lovely young woman',
      'Valmiki has her come in her own form (Aranya Kanda 17): this one is the later tellings’',
    ],
    look: {
      faceType: 'sultry',
      body: 'ubc-female',
      type: 'lean',
      shape: { hipWidth: 1.06, chest: 0.15, muscleArms: -0.3, muscleTorso: -0.3, muscleLegs: -0.3 },
      hair: 'hair-long',
      hairParams: { colour: '#16100c', length: 1.1 },
      skin: { mode: 'natural', tone: 0.55 },
      colours: { lips: '#a3233a', lids: '#6b3a3a' },
      face: { expression: 'smile', amount: 0.35 },
      worn: ['bindi', 'makara-kundala', 'kantha', 'haar-layered', 'kankana', 'nupura'],
      garments: [
        { id: 'kuchabandha', colours: { base: '#b0182a', border: '#e0b04a', motif: '#e0b04a' } },
        { id: 'saree-nivi', colours: { base: '#b0182a', border: '#e0b04a', motif: '#e0b04a' } },
        { id: 'saree-pallu', colours: { base: '#b0182a', border: '#e0b04a', motif: '#e0b04a' } },
      ],
    },
  },
  {
    id: 'shurpanakha-cut',
    name: 'Shurpanakha, nose and ears cut',
    class: 'rakshasa',
    description: 'Shurpanakha after Lakshmana’s sword: her nose and ears cut away, blood running down, crying out as she runs to Khara. Her copper hair drawn back so the wounds show.',
    sources: [
      'Valmiki, Ramayana, Aranya Kanda 18: at Rama’s word Lakshmana draws his sword and cuts off her ears and nose',
      'Valmiki, Ramayana, Aranya Kanda 19: she falls before Khara, streaming with blood',
    ],
    look: {
      body: 'ubc-female',
      type: 'heavy',
      shape: { belly: 1, noseCut: 1, earsCut: 1, ...SHURPANAKHA_FACE },
      // Drawn back, so the wounds show.
      hair: 'hair-ponytail',
      hairParams: { colour: '#b5652d' },
      skin: { mode: 'custom', rgb: '#3a3540' },
      face: { expression: 'fierce', amount: 0.8 },
      worn: ['fangs', 'wounds-nose-ears', 'kantha', 'kankana'],
      garments: [{ id: 'lehenga', colours: { base: '#5b1d1a' } }, 'stanapatta'],
    },
  },
  {
    id: 'rakshasi',
    name: 'Rakshasi guard',
    class: 'rakshasa',
    description: 'One of the rakshasis who guard Sita in the ashoka grove: fierce, heavy, wild-haired, fanged.',
    sources: ['Valmiki, Ramayana, Sundara Kanda 17: the rakshasis round Sita, of fearful forms'],
    look: {
      body: 'ubc-female',
      type: 'muscular',
      faceType: 'broad',
      vary: 3,
      scale: 1.1,
      hair: 'hair-wild',
      hairParams: { colour: '#1b1410', length: 0.6 },
      skin: { mode: 'custom', rgb: '#4a3b35' },
      face: { expression: 'fierce', amount: 0.6 },
      worn: ['fangs', 'kankana'],
      garments: [{ id: 'dhoti-kaccha', colours: { base: '#3d3a2a' } }, 'stanapatta'],
    },
  },

  // ---- vanaras with monkey faces --------------------------------------------------------
  {
    id: 'hanuman',
    name: 'Hanuman',
    class: 'vanara',
    description: 'A monkey’s face, red like the twilight sun, and tawny eyes; tawny fur and tail; the Mighty build, arms to the knees, taller than the brothers. No mace: that is later iconography.',
    sources: ['Valmiki, Ramayana, Sundara Kanda 1: Hanuman’s face, red like the twilight sun, and his tawny eyes'],
    look: { ...ape('#a8743f', '#b98a52', '#a9473a', '#7a3c1c'), scale: HANUMAN_SCALE },
  },
  {
    id: 'sugriva',
    name: 'Sugriva',
    class: 'vanara',
    description: 'King of the vanaras after Vali, golden-furred like his brother. Give him the flower garland to tell him from Vali, as Lakshmana did.',
    sources: ['Valmiki, Ramayana, Kishkindha Kanda 12: the brothers look alike; a flowering creeper is hung on Sugriva’s neck so Rama can tell them apart'],
    look: ape(BROTHERS_FUR, '#b98a52', '#a9473a', '#7a3c1c'),
  },
  {
    id: 'sugriva-garland',
    name: 'Sugriva with the garland',
    class: 'vanara',
    description: 'Sugriva at his second fight with Vali, the flowering creeper round his neck.',
    sources: ['Valmiki, Ramayana, Kishkindha Kanda 12: a flowering creeper is hung on Sugriva’s neck so Rama can tell him from Vali'],
    look: ape(BROTHERS_FUR, '#b98a52', '#a9473a', '#7a3c1c', ['flower-garland']),
  },
  {
    id: 'vali',
    name: 'Vali',
    class: 'vanara',
    description: 'Indra’s son, king of Kishkindha: Sugriva’s double, fur, face, build and size, so that Rama could not tell them apart. Only the garland Sugriva wears at the second fight marks them.',
    sources: ['Valmiki, Ramayana, Kishkindha Kanda 12: the brothers look alike; a flowering creeper is hung on Sugriva’s neck so Rama can tell them apart'],
    look: ape(BROTHERS_FUR, '#b98a52', '#a9473a', '#7a3c1c'),
  },
  {
    id: 'angada',
    name: 'Angada',
    class: 'vanara',
    description: 'Vali’s son, a young prince: armlets (his name means armlet) and a gold necklace, a little smaller than the older vanaras.',
    look: { ...ape(BROTHERS_FUR, '#b98a52', '#a9473a', '#7a3c1c', ['kantha', 'keyura', 'kankana']), scale: 0.95 },
  },
  {
    id: 'vanara',
    name: 'Vanara',
    class: 'vanara',
    description: 'A vanara of the army: brown fur and tail, a dark face.',
    look: ape('#8a5a2b', '#8f6a45', '#5a3a30', '#6b3a1a'),
  },
  {
    id: 'vanara-grey',
    name: 'Vanara, grey',
    class: 'vanara',
    description: 'A grey-furred vanara of the army, with a black face.',
    look: ape('#7d7670', '#6f6660', '#2b2624', '#6b3a1a'),
  },

  // ---- vanaras as men, in masks ---------------------------------------------------------
  {
    id: 'hanuman-masked',
    name: 'Hanuman in a mask',
    class: 'vanara-masked',
    description: 'Hanuman as a man of the forest in a twilight-red monkey mask, a jewelled tail worn as an ornament, taller than the brothers. An experiment, not Valmiki’s description.',
    look: { ...masked('#b5452f', '#a8743f'), scale: HANUMAN_SCALE },
  },
  {
    id: 'sugriva-masked',
    name: 'Sugriva in a mask',
    class: 'vanara-masked',
    description: 'Sugriva in a gold monkey mask, the flower garland on his neck, a golden jewelled tail. An experiment.',
    look: masked('#d6a23c', BROTHERS_FUR, ['flower-garland']),
  },
  {
    id: 'vali-masked',
    name: 'Vali in a mask',
    class: 'vanara-masked',
    description: 'Vali in a gold monkey mask, a golden jewelled tail: Sugriva’s double but for the garland. An experiment.',
    look: masked('#d6a23c', BROTHERS_FUR),
  },
  {
    id: 'vanara-masked',
    name: 'Vanara in a mask',
    class: 'vanara-masked',
    description: 'A vanara of the army in a brown monkey mask, a jewelled tail. An experiment.',
    look: masked('#8a5a2b', '#8a5a2b'),
  },
  {
    id: 'hanuman-mendicant',
    name: 'Hanuman as a mendicant',
    class: 'vanara-masked',
    description: 'Hanuman as he first comes to Rama and Lakshmana, having put aside his monkey form for a mendicant’s: a man’s face, still with the vanara’s build and tawny eyes, a sacred thread and a tuft of hair. No tail.',
    sources: ['Valmiki, Ramayana, Kishkindha Kanda 3: Hanuman comes to the brothers in the form of a mendicant (bhikṣu)'],
    look: {
      faceType: 'boyish',
      ...VANARA_BUILD,
      scale: HANUMAN_SCALE,
      hair: 'hair-shikha',
      skin: { mode: 'natural', tone: 0.6 },
      colours: { eyes: '#7a3c1c' },
      face: { expression: 'serene', amount: 0.3 },
      worn: ['yajnopavita'],
      garments: ['veshti', { id: 'uttariya', colours: { base: '#c8782d' } }],
    },
  },

  // ---- devas ----------------------------------------------------------------------------
  {
    id: 'indra',
    name: 'Indra',
    class: 'deva',
    description: 'King of the devas, on the daśatāla canon and larger than men: a tall crown, earrings and jewels, yellow silk. The vajra goes in his hand from Items.',
    sources: ['T. A. Gopinatha Rao, Elements of Hindu Iconography, vol. 1 part 1 (1914), Appendix B “Tālamāna”: the ten-tāla canon for the principal gods'],
    look: {
      faceType: 'noble',
      vary: 5,
      body: 'ubc-male',
      type: 'athletic',
      shape: { ...DASHATALA, muscleTorso: 0.3, shoulderWidth: 1.08 },
      scale: 1.15,
      hair: 'hair-long',
      skin: { mode: 'custom', rgb: '#e0b98a' },
      face: { expression: 'serene', amount: 0.3 },
      worn: ['kirita-mukuta', 'makara-kundala', 'kantha', 'haar-layered', 'yajnopavita', 'keyura', 'kankana', 'udarabandha', 'nupura'],
      garments: ['dhoti-silk', 'uttariya'],
    },
  },
  {
    id: 'deva',
    name: 'Deva',
    class: 'deva',
    description: 'A god on the daśatāla canon: a crown and jewels, yellow silk, a larger frame than men’s.',
    look: {
      faceType: 'noble',
      body: 'ubc-male',
      type: 'athletic',
      shape: { ...DASHATALA },
      scale: 1.12,
      hair: 'hair-long',
      skin: { mode: 'custom', rgb: '#e0b98a' },
      face: { expression: 'serene', amount: 0.4 },
      worn: ['karanda-mukuta', 'makara-kundala', 'kantha', 'yajnopavita', 'keyura', 'kankana'],
      garments: ['dhoti-silk'],
    },
  },
  {
    id: 'devi',
    name: 'Devi',
    class: 'deva',
    description: 'A goddess on the daśatāla canon: a crown and jewels, a silk saree, a larger frame than women’s.',
    look: {
      faceType: 'regal',
      body: 'ubc-female',
      // The lotus eyes half-lowered under the serene expression, not shut.
      shape: { ...DASHATALA, eyesOpen: 0.7 },
      scale: 1.12,
      hair: 'hair-bun',
      skin: { mode: 'custom', rgb: '#e8c79a' },
      face: { expression: 'serene', amount: 0.4 },
      worn: ['karanda-mukuta', 'makara-kundala', 'kantha', 'haar-layered', 'keyura', 'kankana', 'nupura'],
      garments: [
        { id: 'kuchabandha', colours: { base: '#a3161c', border: '#e3ad26', motif: '#e3ad26' } },
        { id: 'saree-nivi', colours: { base: '#a3161c', border: '#e3ad26', motif: '#e3ad26' } },
        { id: 'saree-pallu', colours: { base: '#a3161c', border: '#e3ad26', motif: '#e3ad26' } },
      ],
    },
  },

  // ---- people of the Ramayana -----------------------------------------------------------
  {
    id: 'rama',
    name: 'Rama',
    class: 'human',
    description: 'Shyama, dark as a rain cloud, with the jata of a forest dweller and a full beard; an orange dhoti and uttariya, the quiver and the sacred thread.',
    sources: [
      'Valmiki, Ramayana, Bala Kanda 1.10–11: broad-shouldered, broad-chested, arms reaching to the knees, dark (śyāma)',
      'Valmiki, Ramayana, Ayodhya Kanda: the brothers put on bark cloth and tie their hair as hermits for the exile',
    ],
    look: {
      faceType: 'noble',
      body: 'ubc-male',
      hair: 'hair-jata',
      skin: { mode: 'custom', rgb: SHYAMA.hex },
      colours: SHYAMA.colours,
      worn: ['beard-full', 'tunira', 'yajnopavita'],
      wornHair: { 'beard-full': { length: 0.6 } },
      garments: ['dhoti-kaccha', { id: 'uttariya', colours: { base: DHOTI_ORANGE } }],
    },
  },
  {
    id: 'rama-bark',
    name: 'Rama in bark cloth',
    class: 'human',
    description: 'Rama in exile, in the bark garments Kaikeyi brought: a bark cloth at the waist and over the shoulder.',
    sources: ['Valmiki, Ramayana, Ayodhya Kanda 37: Kaikeyi brings the bark garments, and Rama and Lakshmana put them on before the court'],
    look: {
      faceType: 'noble',
      body: 'ubc-male',
      hair: 'hair-jata',
      skin: { mode: 'custom', rgb: SHYAMA.hex },
      colours: SHYAMA.colours,
      worn: ['beard-full', 'yajnopavita'],
      wornHair: { 'beard-full': { length: 0.6 } },
      garments: ['valkala', 'valkala-uttariya'],
    },
  },
  {
    id: 'lakshmana',
    name: 'Lakshmana',
    class: 'human',
    description: 'Rama’s brother and companion in exile: fair, with the same jata, beard, orange dhoti and uttariya, quiver and sacred thread.',
    look: {
      faceType: 'noble',
      vary: 21,
      body: 'ubc-male',
      scale: 0.98,
      hair: 'hair-jata',
      skin: { mode: 'natural', tone: 0.667 },
      worn: ['beard-full', 'tunira', 'yajnopavita'],
      wornHair: { 'beard-full': { length: 0.6 } },
      garments: ['dhoti-kaccha', { id: 'uttariya', colours: { base: DHOTI_ORANGE } }],
    },
  },
  {
    id: 'sita',
    name: 'Sita',
    class: 'human',
    description: 'Sita in a yellow silk saree with a red border, her hair in a braid.',
    look: {
      faceType: 'regal',
      body: 'ubc-female',
      hair: 'hair-braid',
      worn: ['kantha', 'kankana'],
      garments: [
        { id: 'kuchabandha', colours: { base: '#e3ad26', border: '#a3161c', motif: '#a3161c' } },
        { id: 'saree-nivi', colours: { base: '#e3ad26', border: '#a3161c', motif: '#a3161c' } },
        { id: 'saree-pallu', colours: { base: '#e3ad26', border: '#a3161c', motif: '#a3161c' } },
      ],
    },
  },
  {
    id: 'vasishtha',
    name: 'Vasishtha',
    class: 'human',
    description: 'The sage, the family priest of the Raghus: an old man with white jata and a long white beard, a deer skin over a veshti, the sacred thread.',
    look: {
      faceType: 'sage',
      body: 'ubc-male',
      type: 'elder',
      hair: 'hair-jata',
      hairParams: { colour: '#d8d4cf' },
      worn: ['beard-full', 'yajnopavita', 'rudraksha-mala'],
      wornHair: { 'beard-full': { colour: '#d8d4cf', length: 0.9 } },
      garments: ['veshti', 'deer-skin'],
    },
  },
];

export const CHARACTER_MAP = new Map(CHARACTERS.map((c) => [c.id, c]));

/**
 * A scene figure that names a character, with the character's look under the
 * figure's own fields (and the character's arms when the figure gives none).
 */
export function withCharacter(f: SceneFigure): ResolvedFigure {
  if (!f.character) {
    if (!f.body) throw new Error(`Scene figure “${f.name}” names neither a body nor a character.`);
    return f as ResolvedFigure;
  }
  const c = CHARACTER_MAP.get(f.character);
  if (!c) throw new Error(`Scene character “${f.character}” does not exist.`);
  const defined = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as SceneFigure;
  const look = structuredClone(c.look);
  // A worn item's settings merge with the character's (a tail swung in one scene keeps its fur colour).
  const wornHair = f.wornHair ? { ...look.wornHair, ...Object.fromEntries(Object.entries(f.wornHair).map(([id, h]) => [id, { ...look.wornHair?.[id], ...h }])) } : look.wornHair;
  return { ...look, ...(c.arms && !f.arms ? { arms: c.arms } : {}), ...defined, ...(wornHair ? { wornHair } : {}) } as ResolvedFigure;
}
