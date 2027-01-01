import { type Translate, useI18n } from "@/i18n";
import type { Connection, Id } from "@/model";
import { Button } from "@/ui/Button";
import { Joined } from "@/ui/Joined";
import { arrow, Row } from "@/ui/Row";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { hideCircle } from "../hiddenNotice";

/** Everybody who reached me over the same connection. A person has two when they are a friend and a contact in common. */
export type Circle = { readonly ids: readonly Id[]; readonly name: string };

const nameOf = (connection: Connection, t: Translate) => {
  switch (connection.via) {
    case "contact":
    case "friend of":
      return connection.person.name;
    case "club":
      return connection.name;
    case "my number":
      return t("offerDetail.actions.hideCircleConfirm.myNumber");
    case "friend":
      return t("offerDetail.actions.hideCircleConfirm.friend");
    case "unproven":
      return "";
  }
};

export const circlesOf = (connections: readonly Connection[], t: Translate): readonly Circle[] => {
  const circles = new Map<Id, Circle>();
  for (const connection of connections) {
    if (connection.via === "unproven") continue;
    const key = "person" in connection ? connection.person.id : connection.circle;
    const ids = circles.get(key)?.ids ?? [];
    circles.set(key, { ids: [...ids, connection.circle], name: nameOf(connection, t) });
  }
  return [...circles.values()];
};

/** "your number" also stands in the middle of a sentence. */
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** An offer can reach me through very many of them. */
export function ChooseCircleSheet({
  circles,
  open,
  onClose,
  onChoose,
}: {
  readonly circles: readonly Circle[];
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onChoose: (circle: Circle) => void;
}) {
  const { t } = useI18n();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("offerDetail.actions.hideCircleChoice.title")}
      intro={t("offerDetail.actions.hideCircleChoice.body")}
    >
      <CircleRows circles={circles} onChoose={onChoose} />
    </Sheet>
  );
}

function CircleRows({ circles, onChoose }: { readonly circles: readonly Circle[]; readonly onChoose: (circle: Circle) => void }) {
  const close = useCloseSheet();
  return (
    <Joined>
      {circles.map((circle) => (
        <Row key={circle.ids.join()} compact trailing={arrow} onPress={() => close(() => onChoose(circle))}>
          <Text strong>{capital(circle.name)}</Text>
        </Row>
      ))}
    </Joined>
  );
}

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
            hideCircle(circle.ids);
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
