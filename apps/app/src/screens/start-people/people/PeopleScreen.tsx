import { FlashList, type ListRenderItemInfo } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import {
  type ClubRow as Club,
  type ConnectingRow,
  type FriendRow as Friend,
  type Lookup,
  type People,
  useClubs,
  useConnecting,
  useFriends,
  useLookup,
  usePeople,
} from "@/model";
import { matches } from "@/model/search";
import { useDetail } from "@/shell/navigation";
import { MyPicture } from "@/shell/MyPicture";
import { OfflineNotice } from "@/shell/OfflineNotice";
import { Crowd, FriendsArt } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { SearchField } from "@/ui/Field";
import { MainHeader } from "@/ui/Header";
import { IconButton } from "@/ui/IconButton";
import { Joined } from "@/ui/Joined";
import { listKeyboard } from "@/ui/keyboard";
import { Snack } from "@/ui/Messages";
import { SectionHeading } from "@/ui/Notes";
import { arrow, Row, SettingsRow } from "@/ui/Row";
import { Screen, UNDER_HEADER } from "@/ui/Screen";
import { SearchHeader } from "@/ui/SearchHeader";
import { Text } from "@/ui/Text";
import { radius, useColours, usePane, useRoom, useTextScale } from "@/ui/theme";
import { ShowPictures } from "../parts/ContactPicture";
import { JoinClubSheet } from "./JoinClubSheet";
import { ClubRow, ConnectingPerson, FriendRow } from "./peopleRows";
import { QuestionCard } from "./QuestionCard";

const ADD_FRIEND = "/bring/qr";
/** Below it, large text needs the room next to the button. */
const WITH_ART = 320;
/** On the page itself, and the open one. The others are one tap away, so that clubs are not far down. */
const FRIENDS_SHOWN = 5;

/** The friends in one tile, with the way to more of them. */
function FriendsTile({ friends }: { readonly friends: number }) {
  const { t } = useI18n();
  const colours = useColours();
  const router = useRouter();
  const hasArt = usePane().width / useTextScale() >= WITH_ART;
  return (
    <View style={[styles.tile, { backgroundColor: colours.art }]}>
      {hasArt && (
        <View style={styles.art}>
          <FriendsArt />
        </View>
      )}
      <View style={hasArt && styles.besideArt}>
        <Text variant="price">
          {friends === 0 ? t("people.empty.title") : t("start.loading.found.friends", { count: friends })}
        </Text>
        {friends > 0 && (
          <Text variant="meta" colour="ink2" style={styles.note}>
            {t("people.circleNote", { count: friends })}
          </Text>
        )}
        <Button
          small
          label={t("people.addFriend")}
          onPress={() => router.push(ADD_FRIEND)}
          style={styles.add}
        />
      </View>
    </View>
  );
}

/** How far an offer gets through them. */
function Reach({ people }: { readonly people: number }) {
  const { t } = useI18n();
  const colours = useColours();
  return (
    <View style={[styles.reach, { backgroundColor: colours.tile }]}>
      <Text variant="trade">{t("people.reach.title", { count: people })}</Text>
      <Text variant="meta" colour="ink2" style={styles.note}>
        {t("people.reach.body")}
      </Text>
    </View>
  );
}

function NoFriends() {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  return (
    <View style={styles.noFriends}>
      {!isWide && <Crowd picture="alone" height={190} />}
      <View style={styles.emptyWords}>
        <Text variant="empty">{t("people.empty.title")}</Text>
        <Text variant="large" colour="ink2">
          {t("people.empty.body")}
        </Text>
      </View>
      <Button label={t("people.addFriend")} onPress={() => router.push(ADD_FRIEND)} />
    </View>
  );
}

function Clubs({ clubs }: { readonly clubs: readonly Club[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [isJoining, setIsJoining] = useState(false);
  return (
    <>
      <SectionHeading>{t("people.clubs.heading")}</SectionHeading>
      {clubs.length === 0 && (
        <Text colour="ink2" style={styles.noClubs}>
          {t("people.clubs.empty.body")}
        </Text>
      )}
      {clubs.map((club) => (
        <ClubRow key={club.id} club={club} />
      ))}
      {clubs.length > 0 && (
        <Text variant="meta" colour="ink2" style={styles.members}>
          {t("people.clubs.detail.membersNote")}
        </Text>
      )}
      <View style={styles.clubButtons}>
        <Button
          small
          grow
          kind="quiet"
          label={t("people.clubs.empty.create")}
          onPress={() => router.push("/club/new")}
        />
        <Button small grow kind="quiet" label={t("people.clubs.empty.join")} onPress={() => setIsJoining(true)} />
      </View>
      <JoinClubSheet open={isJoining} onClose={() => setIsJoining(false)} />
    </>
  );
}

/** At the limit of lookups. The rest goes on by itself. */
function UncheckedContacts({ done, total, moreAt }: Extract<Lookup, { state: "limit reached" }>) {
  const { t, format } = useI18n();
  const router = useRouter();
  return (
    <Row onPress={() => router.push("/bring/lookup")} trailing={arrow}>
      <Text variant="large" strong>
        {t("bringPeople.lookup.progress", { done, total })}
      </Text>
      {moreAt !== null && (
        <Text variant="meta" colour="ink2">
          {t("bringPeople.lookup.quotaReached.moreAt", { when: format.dayTime(moreAt) })}
        </Text>
      )}
    </Row>
  );
}

function Overview({
  people: { friends, connecting, reach, questions },
  onKeptOld,
}: {
  readonly people: People;
  readonly onKeptOld: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  const rows = useFriends("");
  const clubs = useClubs();
  const lookup = useLookup();
  const { openId } = useDetail("friend");
  const hasFriends = rows.length > 0;
  return (
    <>
      {!hasFriends && <NoFriends />}
      <View style={styles.top}>
        {hasFriends && !isWide && <FriendsTile friends={friends} />}
        {reach !== null && <Reach people={reach} />}
      </View>
      {questions.length > 0 && <SectionHeading>{t("people.keyChange.heading")}</SectionHeading>}
      {questions.map((question) => (
        <QuestionCard
          key={question.id}
          question={question}
          onAnswer={(isYes) => question.type === "new key" && !isYes && onKeptOld()}
        />
      ))}
      {hasFriends && (
        <SectionHeading
          {...(rows.length > FRIENDS_SHOWN && {
            action: { label: t("people.seeAll"), onPress: () => router.push("/friends") },
          })}
        >
          {friends === 0
            ? t("people.waitingHeading")
            : isWide
              ? t("start.loading.found.friends", { count: friends })
              : t("people.friendsHeading")}
        </SectionHeading>
      )}
      {hasFriends && <ShowPictures ids={rows.map(({ id }) => id)} />}
      {rows
        .filter(({ id }, index) => index < FRIENDS_SHOWN || id === openId)
        .map((friend) => (
          <FriendRow key={friend.id} friend={friend} />
        ))}
      <View style={styles.group}>
        <Joined>
          {connecting > 0 && (
            <Row
              onPress={() => router.push("/connecting")}
              trailing={arrow}
              aria-label={`${t("people.connecting.heading")}, ${t("people.connecting.count", { count: connecting })}`}
            >
              <Text variant="large" strong>
                {t("people.connecting.heading")}
              </Text>
              {!isWide && (
                <Text variant="meta" colour="ink2">
                  {t("people.connecting.subtitle")}
                </Text>
              )}
              <Text variant="meta" strong={!isWide} colour={isWide ? "ink2" : "ink"} style={styles.inUse}>
                {t("people.connecting.count", { count: connecting })}
              </Text>
            </Row>
          )}
          {lookup.state === "limit reached" && <UncheckedContacts {...lookup} />}
          <SettingsRow
            icon="plus"
            label={t("people.moreWays")}
            onPress={() => router.push("/bring?from=people")}
          />
        </Joined>
      </View>
      <Clubs clubs={clubs} />
      <View style={styles.last}>
        <Joined>
          <SettingsRow icon="hidden" label={t("people.blocked.heading")} onPress={() => router.push("/blocked")} />
          {hasFriends && (
            <SettingsRow
              icon="retry"
              label={t("people.resetCircle.action")}
              onPress={() => router.push("/reset-circle")}
            />
          )}
        </Joined>
      </View>
    </>
  );
}

type Found =
  | { readonly type: "overview"; readonly id: "overview" }
  | { readonly type: "heading"; readonly id: string; readonly text: string }
  | { readonly type: "nothing"; readonly id: "nothing" }
  | { readonly type: "friend"; readonly id: string; readonly friend: Friend }
  | { readonly type: "connecting"; readonly id: string; readonly person: ConnectingRow }
  | { readonly type: "club"; readonly id: string; readonly club: Club };

const useFound = (search: string): readonly Found[] => {
  const { t } = useI18n();
  const friends = useFriends(search);
  const connecting = useConnecting(search);
  const clubs = useClubs().filter(({ name }) => matches(search, [name]));
  if (friends.length + connecting.length + clubs.length === 0) return [{ type: "nothing", id: "nothing" }];
  const group = (text: string, rows: readonly Found[]): readonly Found[] =>
    rows.length > 0 ? [{ type: "heading", id: text, text }, ...rows] : [];
  return [
    ...group(
      t("people.friendsHeading"),
      friends.map((friend) => ({ type: "friend", id: `friend-${friend.id}`, friend })),
    ),
    ...group(
      t("people.connecting.heading"),
      connecting.map((person) => ({ type: "connecting", id: `connecting-${person.id}`, person })),
    ),
    ...group(
      t("people.clubs.heading"),
      clubs.map((club) => ({ type: "club", id: `club-${club.id}`, club })),
    ),
  ];
};

function Nothing() {
  const { t } = useI18n();
  return (
    <Text colour="ink2" style={styles.nothing}>
      {t("people.noMatch")}
    </Text>
  );
}

function FoundRow({ item }: ListRenderItemInfo<Found>) {
  switch (item.type) {
    case "heading":
      return <SectionHeading>{item.text}</SectionHeading>;
    case "friend":
      return <FriendRow friend={item.friend} />;
    case "connecting":
      return <ConnectingPerson person={item.person} />;
    case "club":
      return <ClubRow club={item.club} />;
    default:
      return <Nothing />;
  }
}

const renderFound = (info: ListRenderItemInfo<Found>) => <FoundRow {...info} />;
const typeOf = ({ type }: Found) => type;
const idOf = ({ id }: Found) => id;

function SearchResults({ search }: { readonly search: string }) {
  return (
    <FlashList
      data={useFound(search)}
      renderItem={renderFound}
      keyExtractor={idOf}
      getItemType={typeOf}
      keyboardShouldPersistTaps="handled"
      {...listKeyboard}
      contentContainerStyle={styles.results}
    />
  );
}

export function PeopleScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  const people = usePeople();
  const [search, setSearch] = useState<string | null>(null);
  const [hasKeptOld, setHasKeptOld] = useState(false);
  const isSearching = search !== null && search.trim() !== "";
  const hasPeople = people.friends + people.connecting > 0;

  const field = (
    <View style={styles.search}>
      <SearchField
        label={t("people.searchPlaceholder")}
        clearLabel={t("common.a11y.clearSearch")}
        value={search ?? ""}
        onChange={setSearch}
      />
    </View>
  );
  const header = isWide ? (
    <>
      <View style={styles.wideHeader}>
        <View style={styles.grow}>
          <MainHeader tabs={[{ label: t("people.title"), chosen: true, onPress: () => {} }]} />
        </View>
        <IconButton icon="plus" label={t("people.addFriend")} onPress={() => router.push(ADD_FRIEND)} />
      </View>
      {hasPeople && field}
    </>
  ) : search !== null ? (
    <SearchHeader
      label={t("people.searchPlaceholder")}
      value={search}
      onChange={setSearch}
      onClose={() => setSearch(null)}
    />
  ) : (
    <MainHeader
      tabs={[{ label: t("people.title"), chosen: true, onPress: () => {} }]}
      onSearch={hasPeople ? () => setSearch("") : undefined}
      me={{ picture: <MyPicture />, onPress: () => router.push("/account") }}
    />
  );

  return (
    <View style={styles.grow}>
      <Screen
        scrolls={!isSearching}
        contentStyle={styles.overview}
        header={
          <>
            {header}
            <OfflineNotice />
          </>
        }
      >
        {isSearching ? (
          <SearchResults search={search} />
        ) : (
          <Overview people={people} onKeptOld={() => setHasKeptOld(true)} />
        )}
      </Screen>
      {hasKeptOld && <Snack text={t("people.keyChange.rejectedNote")} onEnd={() => setHasKeptOld(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  wideHeader: { flexDirection: "row", alignItems: "center", paddingRight: 8 },
  search: { paddingHorizontal: 16, paddingBottom: 8 },
  overview: { paddingBottom: 22 },
  results: { paddingHorizontal: 16, paddingTop: UNDER_HEADER, paddingBottom: 22 },
  top: { borderRadius: radius.art, overflow: "hidden", gap: 2 },
  tile: { padding: 16, minHeight: 150 },
  art: { position: "absolute", right: -14, bottom: 0 },
  besideArt: { paddingRight: 118, alignItems: "flex-start" },
  note: { marginTop: 2 },
  add: { marginTop: 12, alignSelf: "flex-start" },
  reach: { paddingHorizontal: 16, paddingVertical: 14 },
  noFriends: { gap: 14, paddingBottom: 8 },
  emptyWords: { gap: 6, paddingHorizontal: 6, paddingTop: 14 },
  group: { paddingTop: 12 },
  inUse: { marginTop: 4 },
  noClubs: { paddingHorizontal: 4, paddingBottom: 10 },
  members: { paddingHorizontal: 4, paddingVertical: 6 },
  clubButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 6 },
  last: { paddingTop: 18 },
  nothing: { paddingHorizontal: 4, paddingTop: 16 },
});
