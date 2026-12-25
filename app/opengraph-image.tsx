import { OG_ALT, OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "./og-shared";

export const runtime = "edge";
export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function OpenGraphImage() {
  return renderOgImage();
}
