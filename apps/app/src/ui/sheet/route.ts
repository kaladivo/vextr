/** Options for a route whose screen is a SheetScreen. The sheet moves itself, so the route does not. */
export const sheetRoute = {
  presentation: "transparentModal",
  animation: "none",
  contentStyle: { backgroundColor: "transparent" },
} as const;
