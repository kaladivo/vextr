import { type Href, useCanGoBack, useRouter } from "expo-router";
import { BackHeader } from "./Header";
import { Intro } from "./Notes";
import { Screen } from "./Screen";
import { SheetScreen } from "./sheet";

/** Stands for a screen that is not built yet. Delete this file when nothing uses it. */
export function Placeholder({ title, note }: { readonly title: string; readonly note?: string }) {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return (
    <Screen header={<BackHeader {...(canGoBack && { onBack: () => router.back() })} />}>
      <Intro title={title}>{note}</Intro>
    </Screen>
  );
}

export function SheetPlaceholder({
  title,
  note,
  fallback,
}: {
  readonly title: string;
  readonly note?: string;
  readonly fallback: Href;
}) {
  return (
    <SheetScreen title={title} fallback={fallback}>
      <Intro title={note ?? ""} />
    </SheetScreen>
  );
}
