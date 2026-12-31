export type Box = { readonly width: number; readonly height: number };

/** The largest size with the shape of the photo. */
export const fit = ({ width, height }: Box, box: Box): Box => {
  if (width <= 0 || height <= 0) return box;
  const scale = Math.min(box.width / width, box.height / height);
  return { width: width * scale, height: height * scale };
};
