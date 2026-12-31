/** Every photo is stored in up to three widths. scripts/add-photo.mjs makes them. */
export const MIDDLE = 960;
export const src = (file: string) => `/photos/${file}.webp`;
export const small = (file: string) => `/photos/${file}-s.webp`;
/** Lets the browser take the smallest copy that still looks sharp in the space it has. */
export const srcSet = (file: string, width: number) =>
  width > 480 ? `${small(file)} 480w, ${width > MIDDLE ? `/photos/${file}-m.webp ${MIDDLE}w, ` : ""}${src(file)} ${width}w` : `${small(file)} ${width}w`;
