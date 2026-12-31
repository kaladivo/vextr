import type { ReactNode } from "react";
import { useI18n } from "@/i18n";
import { Button } from "@/ui/Button";
import { Sheet, useCloseSheet } from "@/ui/sheet";

type Answers = {
  readonly confirm: string;
  /** Something is lost by it, so the button is quiet and red. */
  readonly danger?: boolean;
  readonly onConfirm: () => void;
  /** Instead of "Cancel", where that could mean the thing itself. */
  readonly keep?: string;
  /** A softer way to get what they want. It is the main button. */
  readonly instead?: { readonly label: string; readonly onPress: () => void };
};

/** A question with one answer that does something, and sometimes a second one. */
export function ConfirmSheet({
  title,
  body,
  open,
  onClose,
  children,
  ...answers
}: Answers & {
  readonly title: string;
  readonly body?: string;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly children?: ReactNode;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title} intro={body} width={440} footer={<Buttons {...answers} />}>
      {children}
    </Sheet>
  );
}

function Buttons({ confirm, danger = false, onConfirm, keep, instead }: Answers) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <>
      {instead && <Button label={instead.label} onPress={() => close(instead.onPress)} />}
      <Button
        kind={danger ? "quiet" : "main"}
        danger={danger}
        label={confirm}
        onPress={() => close(onConfirm)}
        style={instead && { marginTop: 8 }}
      />
      <Button kind="text" label={keep ?? t("common.actions.cancel")} onPress={() => close()} />
    </>
  );
}
