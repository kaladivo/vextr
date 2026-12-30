const ALPHABET = "0123456789bcdefghjkmnpqrstuvwxyz";

/** Five characters are a cell of about 5 km. Longer geohashes would show a position, so they are never sent or read. */
const PRECISION = 5;

export function isGeohashCell(value: string): boolean {
  return value.length === PRECISION && [...value].every((char) => ALPHABET.includes(char));
}

export function geohashCell(latitude: number, longitude: number): string {
  const lat = { min: -90, max: 90 };
  const lon = { min: -180, max: 180 };
  let cell = "";
  let bits = 0;
  for (let i = 0; i < PRECISION * 5; i++) {
    const range = i % 2 === 0 ? lon : lat;
    const middle = (range.min + range.max) / 2;
    const upper = (i % 2 === 0 ? longitude : latitude) >= middle;
    if (upper) range.min = middle;
    else range.max = middle;
    bits = bits * 2 + Number(upper);
    if (i % 5 === 4) {
      cell += ALPHABET.charAt(bits);
      bits = 0;
    }
  }
  return cell;
}

/** The middle of the cell, for distances and maps. */
export function geohashCenter(cell: string): { readonly latitude: number; readonly longitude: number } {
  const lat = { min: -90, max: 90 };
  const lon = { min: -180, max: 180 };
  const bits = [...cell].flatMap((char) => {
    const value = ALPHABET.indexOf(char);
    return [16, 8, 4, 2, 1].map((bit) => (value & bit) !== 0);
  });
  bits.forEach((upper, i) => {
    const range = i % 2 === 0 ? lon : lat;
    const middle = (range.min + range.max) / 2;
    if (upper) range.min = middle;
    else range.max = middle;
  });
  return { latitude: (lat.min + lat.max) / 2, longitude: (lon.min + lon.max) / 2 };
}
