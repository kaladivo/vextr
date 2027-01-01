import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { IconButton } from "./IconButton";
import { useKeyboardIsOpen } from "./keyboard";
import { type Anchor, useAnchor } from "./Menu";
import { HiddenAvatar } from "./people/HiddenPerson";
import type { Look } from "./people/look";
import { Text } from "./Text";
import { usePane, useRoom } from "./theme";
import { TARGET, Touch } from "./Touch";

export type HeaderTab = {
  readonly label: string;
  readonly chosen: boolean;
  /** The address of the other list, for a new tab. */
  readonly href?: string;
  readonly onPress: () => void;
};

/** Two tabs stay on one line on a small phone with large text. */
const TWO_TABS_CAP = 1.15;

/** The top of the three main screens. With two tabs the quiet one opens the other list. */
export function MainHeader({
  tabs,
  onSearch,
  me,
}: {
  readonly tabs: readonly HeaderTab[];
  /** On a wide screen the search field is always there. */
  readonly onSearch?: (() => void) | undefined;
  /** Opens Account. It does not show next to the rail, which has it too. */
  readonly me?: { readonly picture: ReactNode; readonly onPress: () => void } | undefined;
}) {
  const { t } = useI18n();
  const { hasRail, isLow } = useRoom();
  const [first] = tabs;
  return (
    <View style={[styles.main, isLow && styles.low]}>
      <View style={styles.tabs} {...(tabs.length > 1 && { role: "tablist" })}>
        {tabs.length === 1 && first ? (
          <View style={styles.tab}>
            <Text variant="page">{first.label}</Text>
          </View>
        ) : (
          tabs.map(({ label, chosen, href, onPress }) => (
            <Touch
              key={label}
              role="tab"
              href={href}
              aria-selected={chosen}
              aria-label={label}
              onPress={onPress}
              style={styles.tab}
            >
              <Text variant={chosen ? "page" : "quietPage"} colour={chosen ? "ink" : "ink2"} cap={TWO_TABS_CAP}>
                {label}
              </Text>
            </Touch>
          ))
        )}
      </View>
      {onSearch && <IconButton icon="search" label={t("common.a11y.search")} onPress={onSearch} />}
      {me && !hasRail && (
        <Touch onPress={me.onPress} aria-label={t("nav.a11y.openAccount")} style={styles.me}>
          {me.picture}
        </Touch>
      )}
    </View>
  );
}

/** The top of every other screen. Settings pages have the title here, steps of a flow have it in the page. */
export function BackHeader({
  title,
  icon = "back",
  onBack,
  action,
}: {
  readonly title?: string;
  /** `close` for a page that came from below. */
  readonly icon?: "back" | "close";
  /** Without it there is no arrow, as in the detail next to its list. */
  readonly onBack?: (() => void) | undefined;
  /** IconButtons, or a small text Button such as "Not now". */
  readonly action?: ReactNode;
}) {
  const { t } = useI18n();
  const { isLow } = useRoom();
  const { left } = usePane();
  return (
    <View style={[styles.back, isLow && styles.low]}>
      {onBack && <IconButton icon={icon} label={t(`common.a11y.${icon}`)} onPress={onBack} />}
      <View style={[styles.grow, styles.title, !onBack && { paddingLeft: left / 2 }]}>
        {title !== undefined && <Text variant="page">{title}</Text>}
      </View>
      {action}
    </View>
  );
}

/** Who you talk to and about what. The name is shorter when the keyboard of a small phone needs the room. */
export function ChatHeader({
  look,
  photo,
  name,
  about,
  onBack,
  onOpen,
  onMore,
}: {
  readonly look: Look;
  /** RoundPhoto or Initials after they showed who they are. */
  readonly photo?: ReactNode;
  readonly name: string;
  readonly about: string;
  readonly onBack?: (() => void) | undefined;
  /** Opens the offer. */
  readonly onOpen?: () => void;
  /** With the place of the button, for a Menu. */
  readonly onMore?: (anchor: Anchor) => void;
}) {
  const { t } = useI18n();
  const { ref, measure } = useAnchor();
  const { isShort } = useRoom();
  const isCut = useKeyboardIsOpen() && isShort;
  const content = (
    <>
      {photo ?? <HiddenAvatar look={look} size={44} />}
      <View style={styles.grow}>
        <Text variant="large" strong cap={1.3} numberOfLines={isCut ? 1 : 3}>
          {name}
        </Text>
        <Text variant="meta" colour="ink2" cap={1.3} numberOfLines={1}>
          {about}
        </Text>
      </View>
    </>
  );
  return (
    <View style={styles.chat}>
      {onBack && <IconButton icon="back" label={t("common.a11y.back")} onPress={onBack} />}
      <View role="heading" aria-label={`${name}, ${about}`} style={styles.grow}>
        {onOpen ? (
          <Touch onPress={onOpen} aria-label={`${name}, ${about}`} style={[styles.person, !onBack && styles.alone]}>
            {content}
          </Touch>
        ) : (
          <View style={[styles.person, !onBack && styles.alone]}>{content}</View>
        )}
      </View>
      {onMore && (
        <View ref={ref}>
          <IconButton icon="more" label={t("common.a11y.moreOptions")} onPress={() => measure(onMore)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  main: { minHeight: 56, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 8 },
  low: { minHeight: 48 },
  tabs: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", columnGap: 16 },
  tab: { minHeight: TARGET, minWidth: 48, justifyContent: "center", borderRadius: 12 },
  me: { width: TARGET, height: TARGET, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  title: { paddingVertical: 6 },
  back: { minHeight: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  alone: { paddingLeft: 8 },
  chat: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 4,
    paddingRight: 8,
    paddingVertical: 6,
  },
  person: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 },
});
