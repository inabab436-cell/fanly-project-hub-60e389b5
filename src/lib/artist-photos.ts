import ahlam from "@/assets/artists/ahlam.webp.asset.json";
import angham from "@/assets/artists/angham.webp.asset.json";
import nancy from "@/assets/artists/nancy.webp.asset.json";
import nadine from "@/assets/artists/nadine.webp.asset.json";
import carole from "@/assets/artists/carole.webp.asset.json";
import najwa from "@/assets/artists/najwa.webp.asset.json";
import sherine from "@/assets/artists/sherine.webp.asset.json";

/**
 * Portraits by artist id; an artist without one falls back to her letter monogram.
 * Each is a square CDN asset pointer under src/assets/artists/.
 */
const PHOTOS: Readonly<Record<string, string>> = {
  ahlam: ahlam.url,
  angham: angham.url,
  nancy: nancy.url,
  nadine: nadine.url,
  carole: carole.url,
  najwa: najwa.url,
  sherine: sherine.url,
};

export function artistPhoto(id: string): string | undefined {
  return PHOTOS[id];
}
