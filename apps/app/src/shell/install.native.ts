import type * as Web from "./install";

/** An app from a store is installed already. */
export const isInstalled: boolean = false;
export const hasOwnStorage: boolean = false;
export const useInstallWay: typeof Web.useInstallWay = () => null;
export const askToInstall = () => {};
