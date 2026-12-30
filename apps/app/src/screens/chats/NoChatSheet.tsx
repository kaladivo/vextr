import { useI18n } from "@/i18n";
import { SheetScreen } from "@/ui/sheet";

/** For a link to a sheet of a chat that is not here. */
export function NoChatSheet({ isLoading }: { readonly isLoading: boolean }) {
  const { t } = useI18n();
  if (isLoading) return null;
  return <SheetScreen fallback="/chats" title={t("chats.gone.title")} intro={t("chats.gone.body")} />;
}
