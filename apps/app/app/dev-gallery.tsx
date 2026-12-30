import { Redirect, useLocalSearchParams } from "expo-router";
import { lazy, Suspense } from "react";
import type { PartName } from "@/gallery/Gallery";

/** The condition is written out so that the gallery stays out of the real app. */
const Gallery = __DEV__ || process.env.EXPO_PUBLIC_DEMO ? lazy(() => import("@/gallery/Gallery")) : null;

/** Every component in every state. `?part=offers` shows one part, `&mode=dark` and `&language=cs` change how. */
export default function DevGalleryRoute() {
  const { part, mode, language } = useLocalSearchParams<{
    part?: PartName;
    mode?: "light" | "dark";
    language?: "en" | "cs" | "sk";
  }>();
  if (!Gallery) return <Redirect href="/" />;
  return (
    <Suspense>
      <Gallery {...(part && { part })} {...(mode && { mode })} {...(language && { language })} />
    </Suspense>
  );
}
