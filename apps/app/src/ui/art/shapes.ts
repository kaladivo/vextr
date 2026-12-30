export type Hex = `#${string}`;

/** A flat piece of a drawing. Colours are names that the drawing resolves for light and dark, or fixed values. */
export type Shape<Ink extends string = string> = {
  readonly d: string;
  readonly fill?: Ink | Hex;
  readonly stroke?: Ink | Hex;
  readonly width?: number;
  /** Lines have round ends unless this is set. */
  readonly flat?: boolean;
  readonly opacity?: number;
  readonly evenOdd?: boolean;
};

export type Moved<Ink extends string = string> = {
  readonly transform: string;
  readonly shapes: Picture<Ink>;
};

export type Picture<Ink extends string = string> = ReadonlyArray<Shape<Ink> | Moved<Ink>>;
