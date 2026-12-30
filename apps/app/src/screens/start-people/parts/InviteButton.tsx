import { useI18n } from "@/i18n";
import { model } from "@/model";
import { Button, type ButtonProps } from "@/ui/Button";
import { useShare } from "./share";

/** Sends the address of the app. It carries no invitation, because codes last only 15 minutes. */
export function InviteButton({ label, kind, grow }: Pick<ButtonProps, "label" | "kind" | "grow">) {
  const { t } = useI18n();
  const { copied, share } = useShare();
  return (
    <Button
      kind={kind}
      grow={grow}
      icon={copied ? "check" : undefined}
      label={copied ? t("common.actions.copied") : label}
      onPress={() => share(t("people.inviteMessage", { link: model.invites.appLink }))}
    />
  );
}
