import { type Translate, useI18n } from "@/i18n";
import type { Connection, Id } from "@/model";
import { Button } from "@/ui/Button";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { hideCircle } from "../hiddenNotice";

/** Everybody who reached me over the same connection. */
export type Circle = { readonly id: Id; readonly name: string };

export const circleOf = (connection: Connection, t: Translate): Circle | null => {
  switch (connection.via) {
    case "contact":
    case "friend of":
      return { id: connection.circle, name: connection.person.name };
    case "club":
      return { id: connection.circle, name: connection.name };
    case "my number":
      return { id: connection.circle, name: t("offerDetail.actions.hideCircleConfirm.myNumber") };
    case "friend":
      return { id: connection.circle, name: t("offerDetail.actions.hideCircleConfirm.friend") };
    case "unproven":
      return null;
  }
};

export function HideCircleSheet({
  circle,
  open,
  onClose,
  onHidden,
}: {
  readonly circle: Circle;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onHidden: () => void;
}) {
  const { t } = useI18n();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("offerDetail.actions.hideCircleConfirm.title")}
      intro={t("offerDetail.actions.hideCircleConfirm.body", { circle: circle.name })}
      footer={
        <Buttons
          onHide={() => {
            hideCircle(circle.id);
            onHidden();
          }}
        />
      }
    />
  );
}

function Buttons({ onHide }: { readonly onHide: () => void }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <>
      <Button
        kind="quiet"
        danger
        label={t("offerDetail.actions.hideCircleConfirm.confirm")}
        onPress={() => close(onHide)}
      />
      <Button kind="text" label={t("common.actions.cancel")} onPress={() => close()} />
    </>
  );
}
