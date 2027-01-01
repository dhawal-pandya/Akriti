import type { SceneSet } from '../../types/set';
import type { Wind } from '../../types/figure';

/**
 * Gallery pieces (Roadmap 2, Phase 8). A piece is a finished composition,
 * staged once and frozen, like a pandal: everyone sees the same thing, at its
 * own address (`/gallery/<id>/`).
 *
 * Each piece is staged from a scene template (`scene`), which the studio
 * opens as an editable copy (*Open in studio*: `?scene=<scene>`). Publishing
 * (`scripts/publish-gallery.mjs`) bakes the staged scene into files under
 * `public/gallery/<id>/`: the frozen model, its cover and share images, and
 * the view it is shown from.
 *
 * This module is plain data with no imports: the gallery page and the build
 * (`vite/galleryPages.ts`) read it without loading the studio.
 */

export interface GalleryPiece {
  /** The piece's address: `/gallery/<id>/` (lower case, digits and hyphens). */
  id: string;
  /** The scene template it is staged from. */
  scene: string;
  title: string;
  /** The text or tradition it draws on, in a few words. */
  tradition: string;
  /** One sentence: shown on the card and in a shared link. */
  summary: string;
  /** The story, paragraph by paragraph. */
  story: string[];
  /** What it is inspired by, and how it departs from it. Never presented as canonical. */
  note: string;
  sources: string[];
  /**
   * Lighter publishing, for a crowded piece whose model would be over its budget (scripts/publish-gallery.mjs).
   * Hair, fur and leaves keep every n-th whole strand, tuft or leaf (none is cut): `strands`, or more for a
   * dense one (at most `strandCap` vertices a mesh), and `farStrands` for a figure more than `far` metres
   * from the piece's camera. Solid meshes are simplified within `error` of their size, and the crowd's light
   * copies within `crowdError`. Without it, nothing is thinned and solid meshes are simplified within 0.0004.
   */
  lod?: { strands: number; strandCap: number; far: number; farStrands: number; error: number; crowdError: number };
}

export const GALLERY_PIECES: readonly GalleryPiece[] = [
  {
    id: 'rama-ravana',
    scene: 'deity.rama-ravana',
    title: 'Rama and Ravana',
    tradition: 'Valmiki’s Ramayana',
    summary: 'Rama draws the Kodanda to his ear and aims the Brahma weapon at Ravana’s heart; the ten-headed king stands square to him, fists on his hips, his other arms bristling with weapons.',
    story: [
      'Ravana, king of Lanka, has carried Sita away. Rama and his brother Lakshmana, with the army of the vanaras, have bridged the sea and laid siege to the city. One by one Ravana’s brothers, sons and generals have fallen, and at last the king himself comes out to fight.',
      'Valmiki describes him as the gods saw him: ten heads and twenty arms, dark as a rain cloud, a great gold crown hung with pearls, his chest scarred by the tusks of Indra’s elephant Airavata, by the thunderbolt and by Vishnu’s discus. He is terrible, and splendid too.',
      'The fight goes on until Matali, Indra’s charioteer, reminds Rama of the Brahma weapon, the arrow the sage Agastya gave him. Rama fits it to the string and looses it. It falls on Ravana’s chest, tears through his heart and goes on into the earth.',
      'Here Rama has drawn the arrow back to his ear. Lakshmana stands at his side with his own bow and an arrow, and Ravana faces them, unafraid.',
    ],
    note: 'Inspired by Valmiki’s Ramayana. In Valmiki, Rama fights from Indra’s chariot, driven by Matali; here everyone stands on the ground until chariots come to the studio. They meet on the field before Lanka, the city on Trikuta’s summit behind Ravana; the trampled field, its trees, rocks and spent arrows are ours. The arrow is aimed at the heart, as in Valmiki; in Tulsidas’s Ramcharitmanas, one of Rama’s arrows dries the nectar in Ravana’s navel. Rama and Lakshmana wear the matted hair of forest dwellers and, after years in the forest, full beards, which Valmiki does not describe; he does tell of the barbers who attend Rama once the exile is over (6.128.13). Rama draws the bow to the ear, as the Dhanurveda teaches. The brothers’ orange dhoti and uttariya follow popular painting, not Valmiki’s bark cloth. Ravana wears red silk, as Trijata sees him in her dream of his end (raktavāsāḥ); elsewhere Valmiki dresses him in yellow and gold, and white silk. It is lit as a clear day: the Sun watches the duel and, as Ravana falls, the sky clears and the sun shines steady; Valmiki names no hour, so the sun’s height and side are ours. Valmiki says only that Lakshmana resembles his brother; his fairer skin follows the paintings. Ravana is about a third taller than Rama, his ten heads equal and in one row, as on Dussehra effigies. Which hand holds which weapon is ours. An approximation for reference, not a canonical depiction.',
    sources: [
      'Valmiki, Ramayana, Yuddha Kanda 108: Rama looses the Brahma weapon; it falls on Ravana’s chest (108.17) and tears through his heart (108.18)',
      'Valmiki, Ramayana, Aranya Kanda 32.7–10: twenty arms and ten necks (viṃśadbhujaṃ daśagrīvaṃ); scars from Airavata’s tusks, the thunderbolt and Vishnu’s discus',
      'Valmiki, Ramayana, Sundara Kanda 35.16: Rama’s dark complexion (śyāmaṃ varṇam); 35.22: Lakshmana resembles his brother in form',
      'Valmiki, Ramayana, Sundara Kanda 49.2–7: Ravana’s gold crown hung with pearls, his fangs and ornaments',
      'Valmiki, Ramayana, Sundara Kanda 2–3: Lanka on the summit of Trikuta, ringed with ramparts of gold',
      'Valmiki, Ramayana, Sundara Kanda 27.22: in Trijata’s dream of his end, Ravana in red clothes (raktavāsāḥ) and garlands of oleander',
      'Valmiki, Ramayana, Yuddha Kanda 105.31: the Sun, among the gods, sees Rama and urges him to hurry; 108.32: as Ravana falls the sky clears and the sun shines with a steady light',
      'Tulsidas, Ramcharitmanas, Lanka Kand, doha 102: Rama draws the bow to his ear and looses thirty-one arrows, one of which dries the nectar in the navel (the telling not followed here)',
      'Valmiki, Ramayana, Yuddha Kanda 128.13–15: skilled barbers (śmaśruvardhakāḥ) attend Rama at Shatrughna’s word, and his matted locks are undone, before the coronation',
      'Agni Purana, Dhanurveda, chapters 249–250 (tr. N. Gangadharan): the archer’s stances, the head erect, the draw',
      'Ravana addresses Sita in the garden of Lanka, Pahari (Guler), c. 1725 — Cleveland Museum of Art (1966.143)',
    ],
  },
  {
    id: 'rama-vali',
    scene: 'deity.rama-vali',
    title: 'Rama shoots Vali',
    tradition: 'Valmiki’s Ramayana',
    summary: 'Vali and Sugriva grapple, Vali gaining; from the thickets Rama, down on one knee, draws his bow to the ear at Vali’s chest, Lakshmana low beside him.',
    story: [
      'Sugriva, driven out of Kishkindha by his elder brother Vali, has made a pact with Rama: Rama will kill Vali and give Sugriva back his kingdom, and Sugriva’s vanaras will search the world for Sita.',
      'At the first fight Rama does not shoot. The brothers are so alike, in face, build and strength, that he cannot tell one from the other, and Sugriva, beaten, flees. So Lakshmana pulls a flowering creeper and hangs it round Sugriva’s neck.',
      'Again Sugriva roars his challenge at Kishkindha, while Rama and Lakshmana wait in the thickets of trees. Vali comes out, though his wife Tara warns him. The brothers fight with fists, nails, knees, feet and arms. Vali gains, and Sugriva, giving way, looks about for Rama.',
      'Here Rama has drawn the bow full. The arrow will strike Vali in the chest.',
    ],
    note: 'Inspired by Valmiki’s Ramayana, Kishkindha Kanda 12–16. Valmiki names no hold: the grapple, Vali gaining and Sugriva looking over his shoulder for help, is our staging of 16.26–31. He does not say how Rama stood; kneeling in cover is ours. Lakshmana is not named at the shot; he is with Rama in hiding (14.1). The brothers are one look, as Rama saw them, and only Sugriva’s garland tells them apart; Valmiki also gives Vali a golden garland, not shown. They have the faces of apes, one reading of the vanaras. Rama and Lakshmana wear the orange of the first piece, not Valmiki’s bark cloth. The forest is ours, after Hampi, where tradition places Kishkindha: sal, palmyra, kadamba and a banyan among heaps of granite boulders, the boulder hills behind. Valmiki names no hour, so the morning light is ours. An approximation for reference, not a canonical depiction.',
    sources: [
      'Valmiki, Ramayana, Kishkindha Kanda 12: the brothers so alike that Rama cannot tell them apart; 12.39–40: the flowering gaja-pushpi creeper hung on Sugriva’s neck',
      'Valmiki, Ramayana, Kishkindha Kanda 14.1: Rama and Lakshmana hide in the thickets of trees by Kishkindha; 14.8–9: the garland',
      'Valmiki, Ramayana, Kishkindha Kanda 16.26–31: the fight, Vali gaining, Sugriva looking about for Rama; 16.33–35: Rama draws the bow full, and the arrow strikes Vali’s chest',
    ],
  },
  {
    id: 'durga-mahishasuramardini',
    scene: 'deity.durga-pandal',
    title: 'Mahishasuramardini',
    tradition: 'Durga Puja, Bengal',
    summary: 'The ten-armed goddess on her pandal’s stage, as Kolkata’s images stand: her right foot on her lion’s back, her trishul driven into Mahisha’s chest, the serpent noose round his neck.',
    story: [
      'The buffalo demon Mahisha has driven the gods out of heaven. In the Devi Mahatmya their anger pours out as a great light, and the light takes the form of the Goddess. Each god gives her a weapon: Shiva his trident, Vishnu his discus, Varuna his conch and noose, Agni a spear, Vayu a bow and quivers of arrows, Indra the thunderbolt and a bell. Himavat gives her the lion she rides.',
      'Mahisha fights her in one form after another: buffalo, lion, a man with a sword, an elephant. At the end she leaps on him and pins him under her foot, and as he half emerges from the buffalo she strikes him down.',
      'Every autumn Bengal worships her in this moment. Images of clay, painted and dressed, stand for the days of the Puja in pandals, halls put up for the festival, and are then carried to the river. She stands tall before a gold arch, the chalchitra, her right foot on the back of her lion, which springs at the demon; her left rests on the slain buffalo. In her right hands are the trishul, the discus, the sword, the spear and the arrow; in her left, the serpent noose, the bow, the elephant goad, the shield and the bell. Mahisha has risen from the buffalo on one knee, sword raised at her, the trishul’s blade in his chest and the snake round his neck. She looks on, calm.',
    ],
    note: 'Inspired by the Durga Puja image of Ekdalia Evergreen Club, Kolkata, in 2017, with the crouching lion of College Square Sarbojanin; the ten weapons as the Shilparatna lists them. An approximation for reference, not a canonical depiction. Her four children and their mounts, who stand beside her in most pandals, are not here yet; the chalchitra is a simpler arch than the pandals’ worked pith and gold, and the buffalo lies whole, where many images show only its severed head.',
    sources: [
      'Durga Puja image of Ekdalia Evergreen Club, Ekdalia Road, Kolkata (2017), photographs on Wikimedia Commons: “Durga - Ekdalia Evergreen - Ekdalia Road - Kolkata 2017-09-27 4112.JPG” (Durga), “Asura - Durga Puja Pandal - Ekdalia Evergreen - Ekdalia Road - Kolkata 2017-09-26 4116.JPG” (Mahisha), “DurgaPuja2017 - Durga Idol of Ekdalia Evergreen Club 01.jpg” (the whole image)',
      'Durga Puja image of College Square Sarbojanin, Kolkata, photograph on Wikimedia Commons: “College Square Sarbojanin Durga.JPG” (the lion crouched under her foot)',
      'Devi Mahatmya (Markandeya Purana, chapters 81–93), the battle with Mahishasura in chapters 2–3; the gods’ gifts in F. E. Pargiter’s translation (1904), canto 82',
      'T. A. Gopinatha Rao, “Elements of Hindu Iconography”, vol. 1 (1914): the Shilparatna’s Mahishasura-mardini, her ten weapons (pp. 345–347)',
    ],
  },
  {
    id: 'lanka-sortie',
    scene: 'deity.lanka-sortie',
    title: 'The sortie at Lanka’s gates',
    tradition: 'Valmiki’s Ramayana',
    summary: 'The vanaras storm Lanka’s golden walls with trees, rocks and mountain peaks; the rakshasas pour out of the gate to meet them with maces, spears, harpoons and axes, and a vanara is flung through the air onto a rakshasa, nails and teeth first.',
    story: [
      'Rama’s army has crossed the sea on the bridge the vanaras built and camped before Lanka. Hanuman has told Rama what guards the city: four great gates with strong doors and huge bars, engines and iron shataghnis kept at them; a rampart of gold set with gems, coral, cat’s-eyes and pearls; deep moats of cold water full of crocodiles, and bridges over them at the gates, the chief one on pillars of gold.',
      'Then the vanaras storm the city. They lift mountain peaks and huge rocks and pull up trees; they fill the moats with sand, rocks, grass and logs, climb the walls, tear at the golden arches and break down gates as high as the peak of Kailasa, roaring “Victory to Rama and to Lakshmana!” Their generals besiege the four gates, Rama, Lakshmana and Sugriva at the northern one.',
      'Ravana sends his army out. To kettle-drums beaten with sticks of gold and conches blown by the thousand, the rakshasas rush out of the gates. They strike the vanaras with flaming maces, spears, harpoons and axes, and the vanaras strike back with trees, mountain-tops, nails and teeth.',
      'Here the two armies meet on the plain before the gate. Nila swings a great sal, Hanuman lifts a mountain’s peak, a vanara hurls a boulder and another is flung through the air onto a rakshasa, his claws at the rakshasa’s neck. The rakshasas come at them with the mace, the spear, the axe, the harpoon and the shataghni. Behind them the vanara host presses in towards the gate, and more rakshasas pour out over the bridge.',
    ],
    note: 'Inspired by Valmiki’s Ramayana: the assault and the sortie of Yuddha Kanda 42, and Hanuman’s account of Lanka’s defences in Yuddha Kanda 3. Valmiki gives the weapons on both sides, the gold of the rampart and its gems, the moat and the gold pillars of the bridge. Who fights whom, where anyone stands, how a rock or a tree is held, the gate tower’s form, the round bastions and the wall at the mountain’s foot are our staging, and he names no hour (the fighting runs on into the night). The hosts behind are copies of the near fighters, turned and varied.',
    sources: [
      'Valmiki, Ramayana, Yuddha Kanda 3.11–18: Lanka’s four gates with strong doors and huge bars, engines and iron shataghnis at them; a rampart of gold set with gems, coral, cat’s-eyes and pearls; deep moats with crocodiles; bridges at the gates, the chief one with gold pillars and pedestals',
      'Valmiki, Ramayana, Yuddha Kanda 42.11–18: the vanaras lift peaks and rocks and pull up trees, fill the moats, climb the walls, tear up the golden arches and break down the gates',
      'Valmiki, Ramayana, Yuddha Kanda 42.19–27: the war-cry; the four gates besieged',
      'Valmiki, Ramayana, Yuddha Kanda 42.33–36: kettle-drums and conches; the rakshasas rush out of the gates',
      'Valmiki, Ramayana, Yuddha Kanda 42.41–43: flaming maces, spears, harpoons and axes; trees, mountain-tops, nails and teeth',
      'Valmiki, Ramayana, Yuddha Kanda 52 and 58: Hanuman’s mountain peak; Nila’s sal tree',
      'Valmiki, Ramayana, Sundara Kanda 2: Lanka on the summit of Trikuta, its gates white as clouds',
      'K. M. K. Murthy’s translation of Yuddha Kanda 3 and 42 (valmikiramayan.net); Hari Prasad Shastri’s translation of Yuddha Kanda 42 (wisdomlib)',
    ],
    // Twelve fighters and two hosts: 15 MB as baked, about 8 once thinned (the three in the middle distance most).
    lod: { strands: 2, strandCap: 60000, far: 18, farStrands: 4, error: 0.0012, crowdError: 0.01 },
  },
  {
    id: 'nataraja',
    scene: 'single.nataraja',
    title: '[WIP] Nataraja, Lord of the Dance',
    tradition: 'Chola bronzes',
    summary: 'Shiva dances the dance of bliss within a ring of fire, his foot on the dwarf of forgetfulness.',
    story: [
      'At Chidambaram, Shiva dances the ananda tandava, the dance of bliss, in which the world is made, kept and dissolved. The Chola bronzes of the 10th and 11th centuries gave the dance the form that is still made today.',
      'In the upper right hand is the damaru, the drum whose beat is the first sound of creation; on the upper left palm, the fire that ends it. The lower right hand is raised in abhaya, “fear not”. The lower left swings across the body in gaja hasta, the elephant’s trunk, pointing to the lifted foot, which offers release. The matted locks fly out with the turn of the dance, with the crescent moon among them, and a ring of fire, the prabha, frames him.',
      'His right foot stands on the back of Apasmara, also called Muyalaka, the dwarf of forgetfulness and ignorance. He lies face down with his head on Shiva’s right, as the Amsumadbhedagama describes, and raises it to look up, untroubled, at the dance that holds him down.',
    ],
    note: 'Inspired by Chola bronzes of Shiva as Nataraja, Lord of the Dance (10th–11th century). Shown in bronze, as they were cast. The pose is measured from the Cleveland bronze: the sway and turn of the hips, the four hands and the lifted leg. Apasmara is built as a dwarf (short, thick limbs, a large head and a round belly) lying on his belly; on the bronzes he often plays with a snake, which comes later. An approximation for reference, not a canonical depiction.',
    sources: [
      'Nataraja, Shiva as the Lord of Dance, Chola period, c. 11th century — Cleveland Museum of Art (1930.331), open access; the pose measured from its photographs',
      'Shiva as Lord of Dance (Nataraja), Chola period, c. 11th century — Metropolitan Museum of Art, New York (1987.80.1)',
      'T. A. Gopinatha Rao, “Elements of Hindu Iconography”, vol. 2 (1916): the Amsumadbhedagama on Nataraja (pp. 224–227)',
      'Ananda Coomaraswamy, “The Dance of Shiva” (1918)',
    ],
  },
];

export const GALLERY_PIECE_MAP: ReadonlyMap<string, GalleryPiece> = new Map(GALLERY_PIECES.map((p) => [p.id, p]));

/** The piece staged from a scene template, if any. */
export function pieceForScene(sceneId: string): GalleryPiece | undefined {
  return GALLERY_PIECES.find((p) => p.scene === sceneId);
}

/** A piece's note and sources, as a scene template's `inspiredBy`. */
export function pieceCredit(id: string): { note: string; sources: string[] } {
  const p = GALLERY_PIECE_MAP.get(id);
  if (!p) throw new Error(`No gallery piece ${id}`);
  return { note: p.note, sources: p.sources };
}

/** Files a published piece has, under `<base>gallery/<id>/`. */
export const PIECE_FILES = {
  model: 'piece.glb',
  cover: 'cover.webp',
  card: 'card.webp',
  share: 'share.jpg',
  view: 'view.json',
} as const;

/** How a published piece is shown in 3D (written by the publish step). */
export interface PieceView {
  camera: { position: [number, number, number]; target: [number, number, number] };
  lighting: string;
  lightIntensity: number;
  /** Background colour, or null for the page's theme. */
  background: string | null;
  floor: 'shadow' | 'solid' | 'none';
  /** Vertical field of view (degrees) of the staged view. */
  fov: number;
  /** Width / height of the view the camera was set in; a narrower view widens its angle to keep the sides. */
  aspect: number;
  /** The set behind the piece (Phase 15), drawn live from its data: nothing more to download. */
  set?: SceneSet | null;
  /** Where its figures stand (x, z), so the set's scatter keeps clear of them as it did when staged. */
  spots?: [number, number][];
  /** The wind it was staged in, for the set's trees (Phase 15.5). */
  wind?: Wind;
}
