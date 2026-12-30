type Actions = { readonly hasAccount: boolean; readonly openNewOffer: (() => void) | undefined };

/** A phone has no shortcuts, and its system moves the focus of a keyboard itself. */
export const useKeyboard = (_actions: Actions) => () => {};
