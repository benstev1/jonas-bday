/** Photos of Jonas, cut out on transparent backgrounds (public/elements; originals stay out of the offline cache). */
const at = (file: string) => `${import.meta.env.BASE_URL}elements/${file}`;

export const PHOTOS = {
  /** Greeting page: white shirt, holding a can. */
  hello: at('jonas.webp'),
  /** The "Cheers, Jonas!" moment: velvet blazer, raising a flute. */
  cheers: at('jonas-cheers.webp'),
  /** Ingredient setup: pouring gin into a jigger. */
  pour: at('jonas-pour.webp'),
  /** Settings keepsake: with two friends and the bottles. */
  crew: at('jonas-crew.webp'),
};
