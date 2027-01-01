import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useI18n } from "@/i18n";
import type { Delivery } from "@/model/chats";
import type { TradeTerm } from "@/model/trade";
import { Button } from "../Button";
import { Icon, type IconName } from "../Icon";
import { Joined, useCorners } from "../Joined";
import { TodoDot } from "../Notes";
import { arrow, Row } from "../Row";
import { Text } from "../Text";
import { radius, useColours, useTextScale } from "../theme";
import { Tile } from "../Tile";
import { Touch } from "../Touch";
import { useIsSettled } from "../useIsSettled";
import { deliveryWords } from "./Bubble";

export type TradeState = "nothingYet" | "theyProposed" | "youProposed" | "agreed" | "changed" | "done";

export type TermLine = {
  readonly term: TradeTerm;
  readonly label: string;
  /** Instead of the one of its term. */
  readonly icon?: IconName;
  readonly value: string;
  /** Under the amount what it makes in bitcoin, under the rate how far it is from the market. */
  readonly note?: string | undefined;
  /** Compared with the last proposal. Null when there is nothing to compare with. */
  readonly changed: boolean | null;
  /** "Was 17:00", or what the offer says when this is the first proposal. */
  readonly was?: string | undefined;
};

const icons: Readonly<Record<TradeTerm, IconName>> = {
  amount: "price",
  rate: "bitcoin",
  place: "pin",
  time: "time",
  payment: "cash",
};

const appearing = FadeIn.duration(160);

/** `unsent`: what I last did has not left this device, so nothing is agreed yet. */
function StateLine({ state, unsent }: { readonly state: TradeState; readonly unsent: Delivery | null }) {
  const i18n = useI18n();
  const text = i18n.t(`chats.trade.states.${state}`);
  const waiting = deliveryWords(i18n, unsent);
  if (waiting !== undefined)
    return (
      <View style={styles.state}>
        <Icon name="time" size={14} colour="ink2" />
        <Text variant="meta" colour="ink2" style={styles.shrink}>
          {waiting}
        </Text>
      </View>
    );
  if (state === "agreed" || state === "done")
    return (
      <Animated.View entering={appearing} style={styles.state}>
        <Icon name="check" size={16} colour="ok" />
        <Text variant="meta" strong colour="ok">
          {text}
        </Text>
      </Animated.View>
    );
  if (state === "changed")
    return (
      <View style={styles.state}>
        <TodoDot />
        <Text variant="meta" strong>
          {text}
        </Text>
      </View>
    );
  return (
    <Text variant="meta" colour="ink2">
      {text}
    </Text>
  );
}

function Changed() {
  const { t } = useI18n();
  return (
    <View style={styles.state}>
      <TodoDot />
      <Text variant="meta" strong>
        {t("chats.trade.changed")}
      </Text>
    </View>
  );
}

function Terms({
  lines,
  marked,
  oneColumn,
}: {
  readonly lines: readonly TermLine[];
  readonly marked: boolean;
  readonly oneColumn: boolean;
}) {
  const halfWidth = 9 * 15 * useTextScale();
  const columnWidth = oneColumn ? "100%" : halfWidth;
  return (
    <View style={styles.terms}>
      {lines.map(({ label, value, note, changed, was }) => (
        <View key={label} style={[styles.term, { flexBasis: columnWidth }]}>
          <View style={styles.termLabel}>
            <Text variant="meta" colour="ink2">
              {marked && changed ? `${label} · ` : label}
            </Text>
            {marked && changed && <Changed />}
          </View>
          <Text strong>{value}</Text>
          {note !== undefined && (
            <Text variant="meta" colour="ink2">
              {note}
            </Text>
          )}
          {marked && was !== undefined && (
            <Text variant="meta" colour="ink2">
              {was}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

const Title = () => {
  const { t } = useI18n();
  return <Text variant="trade">{t("chats.trade.rowLabel")}</Text>;
};

/** "You are both still hidden" and the button that opens the reveal sheet. Never a part of the terms. */
export function RevealRow({
  text,
  action,
  onPress,
  picture = <Icon name="hidden" size={22} colour="ink2" />,
  strong = false,
  main = false,
}: {
  readonly text: string;
  /** Without it there is nothing to do but wait. */
  readonly action?: string | undefined;
  readonly onPress?: () => void;
  readonly picture?: ReactNode;
  readonly strong?: boolean;
  /** The next step of this chat. */
  readonly main?: boolean;
}) {
  return (
    <Row
      compact
      leading={<View style={styles.revealPicture}>{picture}</View>}
      {...(action !== undefined &&
        onPress && {
          trailing: (
            <Button
              kind={main ? "main" : "raised"}
              small
              label={action}
              onPress={onPress}
              style={styles.revealButton}
            />
          ),
        })}
    >
      <Text strong={strong}>{text}</Text>
    </Row>
  );
}

type TradeSummaryProps = {
  readonly state: TradeState;
  readonly unsent?: Delivery | null;
  readonly lines: readonly TermLine[];
  /** "Agree to 10 000 Kč, Mon 4 Jan, 17:30" */
  readonly agreeLabel: string;
  readonly onAgree: () => void;
  /** Opens the trade sheet. */
  readonly onOpen: () => void;
  /** Without a time there is nothing for a calendar. */
  readonly onCalendar?: (() => void) | undefined;
  /** Once it can have happened. The sheet always has it. */
  readonly onDone?: (() => void) | undefined;
  readonly onSuggest: () => void;
  /** Sends what both had agreed to before. */
  readonly onKeep?: (() => void) | undefined;
  /** Something else in this chat waits for an answer first. */
  readonly canWait?: boolean;
  /** In the column beside the messages: one term below the other, and a line that says what the state means. */
  readonly beside?: boolean;
  /** Under the terms of a finished trade: "End offer". */
  readonly onEndOffer?: (() => void) | undefined;
};

/** Under the chat header: the terms, one button for all of them, and the reveal as a row of its own. */
export function TradeBlock({
  reveal,
  ...summary
}: TradeSummaryProps & { /** A RevealRow. */ readonly reveal?: ReactNode }) {
  const colours = useColours();
  return (
    <View style={[styles.block, { backgroundColor: colours.page }]}>
      <Joined>
        <TradeSummary {...summary} />
        {reveal}
      </Joined>
    </View>
  );
}

const explanations = {
  nothingYet: null,
  theyProposed: null,
  youProposed: "chats.trade.pinned.waiting",
  changed: "chats.trade.pinned.reviewChange",
  agreed: null,
  done: "chats.trade.done.body",
} as const;

/** The trade as one row of a Joined group. */
export function TradeSummary({
  state,
  unsent = null,
  lines,
  agreeLabel,
  onAgree,
  onOpen,
  onCalendar,
  onDone,
  onSuggest,
  onKeep,
  canWait = false,
  beside = false,
  onEndOffer,
}: TradeSummaryProps) {
  const { t } = useI18n();
  const isSettled = useIsSettled(state);
  const settled = (press: () => void) => () => {
    if (isSettled()) press();
  };
  const suggest = (
    <Button kind="raised" small grow label={t("chats.trade.pinned.change")} onPress={settled(onSuggest)} />
  );
  const keep = onKeep && (
    <Button kind="raised" small grow label={t("chats.trade.pinned.keepAgreed")} onPress={settled(onKeep)} />
  );
  const agree = (
    <>
      <Button small grow label={agreeLabel} onPress={onAgree} />
      {keep}
      {suggest}
    </>
  );
  const buttons = {
    nothingYet: (
      <Button
        kind={canWait ? "raised" : "main"}
        small
        grow
        label={t("chats.trade.pinned.proposeAction")}
        onPress={onOpen}
      />
    ),
    theyProposed: agree,
    changed: agree,
    youProposed: (
      <>
        {keep}
        {suggest}
      </>
    ),
    agreed: (
      <>
        {onCalendar && (
          <Button
            kind="raised"
            small
            grow
            label={t("chats.trade.pinned.addCalendar")}
            onPress={settled(onCalendar)}
          />
        )}
        {onDone && (
          <Button kind="raised" small grow label={t("chats.trade.pinned.markDone")} onPress={settled(onDone)} />
        )}
        {suggest}
      </>
    ),
    done: onEndOffer && <Button kind="raised" small grow label={t("chats.trade.done.endOffer")} onPress={onEndOffer} />,
  }[state];
  const explanation = beside || state === "changed" ? explanations[state] : null;
  const isEmpty = state === "nothingYet";
  const spoken = [
    t("chats.trade.rowLabel"),
    t(`chats.trade.states.${state}`),
    ...lines.map(({ label, value }) => `${label} ${value}`),
  ];
  return (
    <TradeTile>
      <Touch onPress={onOpen} aria-label={spoken.join(", ")} style={styles.summary}>
        <View style={styles.head}>
          <Title />
          <View style={styles.opens}>
            {!isEmpty && <StateLine state={state} unsent={unsent} />}
            {arrow}
          </View>
        </View>
        {isEmpty ? (
          <Text variant="meta" colour="ink2">
            {t("chats.trade.pinned.propose")}
          </Text>
        ) : (
          <Terms
            lines={lines}
            marked={state !== "agreed" && state !== "done"}
            oneColumn={beside}
          />
        )}
        {explanation && (
          <Text variant="meta" colour="ink2">
            {t(explanation)}
          </Text>
        )}
      </Touch>
      {buttons && <View style={styles.buttons}>{buttons}</View>}
    </TradeTile>
  );
}

function TradeTile({ children }: { readonly children: ReactNode }) {
  const colours = useColours();
  return <View style={[styles.tile, useCorners(), { backgroundColor: colours.tile }]}>{children}</View>;
}

/** The short form of the block: the word Trade, what changed, and Review. It has no Agree, because it does not show all the terms. */
export function TradeStrip({
  state,
  unsent = null,
  changed,
  canWait = false,
  onReview,
}: {
  readonly state: TradeState;
  readonly unsent?: Delivery | null;
  /** The labels of the terms that changed, for example "Time". */
  readonly changed: readonly string[];
  /** Something else in this chat waits for an answer first. */
  readonly canWait?: boolean;
  readonly onReview: () => void;
}) {
  const { t } = useI18n();
  const isTheirTurn = state === "youProposed" || state === "agreed" || state === "done";
  const action = isTheirTurn ? "waitingAction" : state === "nothingYet" ? "proposeAction" : "reviewAction";
  const [term] = changed;
  const textWidth = 100 * useTextScale();
  return (
    <Tile style={styles.strip}>
      <Title />
      <View style={[styles.stripText, { flexBasis: state === "nothingYet" ? 0 : textWidth }]}>
        {state === "theyProposed" && term !== undefined ? (
          <View style={styles.state}>
            <TodoDot />
            <Text variant="meta" strong style={styles.shrink}>
              {`${changed.length > 1 ? changed.length : `${term}:`} ${t("chats.trade.changed").toLowerCase()}`}
            </Text>
          </View>
        ) : (
          state !== "nothingYet" && <StateLine state={state} unsent={unsent} />
        )}
      </View>
      <View style={styles.stripButton}>
        <Button
          kind={isTheirTurn || (state === "nothingYet" && canWait) ? "raised" : "main"}
          small
          label={t(`chats.trade.pinned.${action}`)}
          onPress={onReview}
        />
      </View>
    </Tile>
  );
}

/** The terms in the sheet, with the value before a change. */
export function TradeTerms({ lines }: { readonly lines: readonly TermLine[] }) {
  const { t } = useI18n();
  return (
    <Joined>
      {lines.map(({ term, label, icon = icons[term], value, note, changed, was }) => (
        <Row
          key={label}
          leading={<Icon name={icon} size={20} colour="ink2" />}
          {...(changed !== null && {
            trailing: changed ? (
              <Changed />
            ) : (
              <Text variant="meta" colour="ink2">
                {t("chats.trade.unchanged")}
              </Text>
            ),
          })}
        >
          <Text variant="meta" colour="ink2">
            {label}
          </Text>
          <Text variant="large" strong>
            {value}
          </Text>
          {note !== undefined && <Text variant="meta">{note}</Text>}
          {was !== undefined && (
            <Text variant="meta" colour="ink2">
              {was}
            </Text>
          )}
        </Row>
      ))}
    </Joined>
  );
}

const styles = StyleSheet.create({
  block: { marginHorizontal: 16, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  tile: { paddingTop: 10, paddingBottom: 8, paddingLeft: 14, paddingRight: 14, gap: 10 },
  summary: { gap: 6 },
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 8,
  },
  state: { flexDirection: "row", alignItems: "center", gap: 4 },
  opens: { flexDirection: "row", alignItems: "center", gap: 6 },
  terms: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 10 },
  term: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  termLabel: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  revealPicture: { width: 24, alignItems: "center" },
  revealButton: { marginRight: -10 },
  strip: {
    marginHorizontal: 16,
    minHeight: 52,
    borderRadius: radius.button,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
    paddingLeft: 14,
    paddingRight: 4,
  },
  // The text takes the free room, but a button that falls to its own line fills that line.
  // The room before the button is a part of the text, so on its own line the button has the same margin on both sides.
  stripText: { flexGrow: 1000, flexShrink: 1, minWidth: 0, paddingRight: 10 },
  stripButton: { flexGrow: 1, marginLeft: -10 },
  shrink: { flexShrink: 1 },
});
