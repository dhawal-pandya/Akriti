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
}

export const GALLERY_PIECES: readonly GalleryPiece[] = [
  {
    id: 'durga-mahishasuramardini',
    scene: 'deity.durga-mahishasura',
    title: 'Durga, slayer of Mahisha',
    tradition: 'Devi Mahatmya',
    summary: 'The eight-armed goddess springs at the buffalo demon and drives her trishul into his chest.',
    story: [
      'The buffalo demon Mahisha has driven the gods out of heaven. In the Devi Mahatmya their anger pours out as a great light, and the light takes the form of the Goddess. Each god gives her a weapon: Shiva his trident, Vishnu his discus, Varuna his conch, Agni a spear, Vayu a bow and quivers of arrows, Indra the thunderbolt. Himavat gives her the lion she rides.',
      'Mahisha fights her in one form after another: buffalo, lion, a man with a sword, an elephant. At the end she leaps on him, pins him under her foot and strikes him with her trident, and as he half emerges from the buffalo’s mouth she cuts off his head with her sword.',
      'Here she springs at him, one foot lifted, the trishul in his chest, her other hands fanned out with the weapons of the gods: discus, sword, bow and arrow, shield and conch. He fights back, horned, turning away.',
    ],
    note: 'Inspired by Mahishasuramardini (“slayer of the buffalo demon”) images. Iconography varies between regions and periods (eight, ten or eighteen arms; the lion; the buffalo’s head); this is an approximation for reference, not a canonical depiction. The lion is not here yet: it comes with the creatures.',
    sources: [
      'Devi Mahatmya (Markandeya Purana, chapters 81–93), the battle with Mahishasura in chapters 2–3; the gods’ gifts in F. E. Pargiter’s translation (1904), canto 82',
      'T. A. Gopinatha Rao, “Elements of Hindu Iconography”, vol. 1 (1914): the Shilparatna’s Mahishasura-mardini (pp. 345–347)',
      'Mahishasuramardini panel, Mahishasuramardini Mandapa, Mamallapuram (7th century)',
      'Durga as Slayer of the Buffalo Demon Mahishasura, Pala period — Metropolitan Museum of Art, New York (1986.498): she grips the demon by the hair and transfixes him with the trident',
      'The Goddess Durga Slaying the Buffalo Demon (Mahisasura Mardini) — Metropolitan Museum of Art, New York (38418)',
    ],
  },
  {
    id: 'nataraja-with-shivakami',
    scene: 'deity.nataraja-group',
    title: 'Nataraja with Shivakami',
    tradition: 'Chola processional bronzes',
    summary: 'Shiva dances in his ring of fire on the dwarf Apasmara; Shivakami stands beside him and a devotee kneels with folded hands.',
    story: [
      'In the temples of the Chola country, the bronze Nataraja was carried out in procession with his consort Shivakami, Uma, who stands on his left in the thrice-bent pose, tribhanga, her right hand raised as if holding a flower.',
      'Shiva dances the dance of bliss within his ring of fire, his right foot on the back of the dwarf Apasmara. A devotee kneels before them, hands folded in anjali.',
    ],
    note: 'Inspired by the Chola bronze groups of Nataraja and Shivakami (Uma) made for temple processions. Figures and placement are approximations for reference, not a canonical depiction.',
    sources: [
      'Nataraja, Shiva as the Lord of Dance, Chola period, c. 11th century — Cleveland Museum of Art (1930.331), open access; Nataraja’s pose measured from its photographs',
      'Shiva as Lord of Dance (Nataraja), Chola period, c. 11th century — Metropolitan Museum of Art, New York (1987.80.1)',
      'Standing Parvati, Chola period, c. first quarter of the 10th century — Metropolitan Museum of Art, New York (57.51.3); Shivakami’s arms measured from it',
      'T. A. Gopinatha Rao, “Elements of Hindu Iconography”, vol. 2 (1916): the Amsumadbhedagama on Nataraja (pp. 224–227); the Sritatva-nidhi on the Devi beside Shiva (p. 121)',
      'Vidya Dehejia, “Art of the Imperial Cholas” (1990)',
    ],
  },
  {
    id: 'nataraja',
    scene: 'single.nataraja',
    title: 'Nataraja, Lord of the Dance',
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
}
