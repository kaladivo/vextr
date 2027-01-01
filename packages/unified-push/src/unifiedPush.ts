import type { GooglePush, UnifiedPush } from "./types";

// Web and iOS. Metro picks unifiedPush.android.ts on Android.
export const unifiedPush: UnifiedPush | null = null;
export const googlePush: GooglePush | null = null;
