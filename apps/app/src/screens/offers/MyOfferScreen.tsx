import { type Href, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { type I18n, useI18n } from "@/i18n";
import { languageWords, offerPaymentWords, placeWords, premiumWords, priceWords } from "@/i18n/words";
import { type DraftStep, model, type MyOffer, useMyOffer } from "@/model";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { Intro, SectionHeading } from "@/ui/Notes";
import { OfferCardPlaceholder } from "@/ui/OfferCard";
import { AnswerRow } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { OfferPhotos } from "@/screens/market/offer/OfferHero";
import { useHasAside } from "@/screens/market/offer/useHasAside";
import { usePane } from "@/ui/theme";
import { usesMouse } from "@/ui/usesMouse";
import { Requests } from "./Requests";
import { StatusRow, useOfferStatus } from "./SendingRow";
import { audienceWords, clubNames, goesToNobody, summaryWords } from "./words";

export function MyOfferScreen({ id }: { readonly id: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const back = useDetailBack("/my-offers");
  const page = useMyOffer(id);
  if (page.state === "ready") return <Loaded key={id} offer={page.offer} />;
  return (
    <Screen header={<BackHeader title={t("newOffer.myOffer.title")} onBack={back} />}>
      {page.state === "loading" ? (
        <OfferCardPlaceholder />
      ) : (
        <>
          <Intro title={t("newOffer.myOffer.gone")} />
          <Button label={t("market.segments.myOffers")} onPress={() => router.navigate("/my-offers")} />
        </>
      )}
    </Screen>
  );
}

const COLUMN = 560;
const ASIDE = 256;
const GAP = 20;

function Loaded({ offer }: { readonly offer: MyOffer }) {
  const { t } = useI18n();
  const back = useDetailBack("/my-offers");
  const hasAside = useHasAside();
  const { width, left, right } = usePane();
  const room = width - left - right;
  const mainWidth = hasAside ? room - ASIDE - GAP : Math.min(room, COLUMN);
  const { status } = offer;
  const header = <BackHeader title={t("newOffer.myOffer.title")} onBack={back} />;
  const state = status !== "active" && (
    <Text variant="large" strong colour="ink2" style={styles.state}>
      {t(status === "ended" ? "offerDetail.footer.endedNote" : "market.card.paused")}
    </Text>
  );
  const { id, photos } = offer;
  const lines = (
    <>
      {state}
      {photos.length > 0 && status !== "ended" && (
        <View style={styles.photos}>
          <OfferPhotos offerId={id} photos={photos} width={mainWidth} height={208} />
        </View>
      )}
      <Lines offer={offer} />
      {status !== "ended" && (
        <Text variant="meta" colour="ink2" style={styles.hint}>
          {t(usesMouse ? "newOffer.myOffer.editHintMouse" : "newOffer.myOffer.editHint")}
        </Text>
      )}
    </>
  );
  const rest = (
    <>
      <GoesTo offer={offer} />
      {status !== "ended" && <Actions offer={offer} />}
    </>
  );
  if (hasAside)
    return (
      <Screen wide header={header}>
        <View style={styles.columns}>
          <View style={styles.main}>{lines}</View>
          <View role="complementary" style={styles.aside}>
            {offer.publishing.state === "nobody yet" && (
              <View style={styles.atTop}>
                <Progress offer={offer} />
              </View>
            )}
            <Requests chats={offer.chats} />
            {rest}
          </View>
        </View>
      </Screen>
    );
  return (
    <Screen header={header}>
      <Requests chats={offer.chats} />
      <View style={offer.chats.length > 0 && styles.after}>
        <Progress offer={offer} />
        {lines}
      </View>
      {rest}
    </Screen>
  );
}

/** Next to the list the card shows it, too. */
function Progress({ offer }: { readonly offer: MyOffer }) {
  const router = useRouter();
  const status = useOfferStatus(offer);
  const [showsServers, setShowsServers] = useState(false);
  if (!status || status.state === "requests") return null;
  const open = {
    "some servers silent": () => setShowsServers(!showsServers),
    "nobody yet": () => router.push("/bring/qr"),
    sending: undefined,
    sent: undefined,
    "waiting for connection": undefined,
    "photos missing": undefined,
  }[status.state];
  return (
    <View style={styles.progress}>
      <Joined>
        <StatusRow
          status={status}
          servers={showsServers}
          onOpen={open}
        />
      </Joined>
    </View>
  );
}

type Line = {
  readonly step: DraftStep;
  readonly label?: string;
  readonly value: string;
  readonly note?: string | undefined;
};

const linesOf = (i18n: I18n, noText: string, offer: MyOffer): readonly Line[] => {
  const { t } = i18n;
  const { type, side, price, title, text, areas, remote, payments, languages, photos } = offer;
  const [area] = areas;
  const place = placeWords(i18n, offer);
  const lines: ReadonlyArray<Line | false> = [
    { step: "type", value: summaryWords(i18n, type, side) },
    {
      step: "price",
      label: t("offerDetail.labels.price"),
      value: priceWords(i18n, price),
      note: price.type === "bitcoin" ? premiumWords(i18n, price.premium) : undefined,
    },
    title !== "" && { step: "words", label: t("newOffer.details.titleLabel"), value: title },
    {
      step: "words",
      label: t("newOffer.details.textLabel"),
      value: text || noText,
      note: photos.length > 0 ? `${t("newOffer.details.photosHeading").split(" (")[0]}: ${photos.length}` : undefined,
    },
    {
      step: "where",
      label: t("offerDetail.labels.place"),
      value: areas.length > 0 && remote ? `${place}, ${t("common.delivery.remote").toLowerCase()}` : place,
      note: area && areas.length === 1 ? t("market.filters.place.distance", { km: area.distance }) : undefined,
    },
    payments.length > 0 && {
      step: "where",
      label: t("offerDetail.labels.payment"),
      value: offerPaymentWords(i18n, offer),
    },
    languages.length > 0 && {
      step: "where",
      label: t("offerDetail.labels.languages"),
      value: languageWords(i18n, languages),
    },
  ];
  return lines.filter((line) => line !== false);
};

const editHref = (id: string, step: DraftStep): Href => ({ pathname: "/my-offer/[id]/edit", params: { id, step } });

function Lines({ offer }: { readonly offer: MyOffer }) {
  const i18n = useI18n();
  const { t } = i18n;
  const router = useRouter();
  const lines = linesOf(i18n, t("newOffer.details.noText"), offer);
  if (offer.status === "ended") return <EndedLines lines={lines} />;
  return (
    <Tile>
      {lines.map(({ step, label, value, note }) => (
        <AnswerRow
          key={label ?? step}
          {...(label !== undefined && { label })}
          value={value}
          note={note}
          spokenLabel={t("common.actions.edit")}
          onPress={() => router.push(editHref(offer.id, step))}
        />
      ))}
    </Tile>
  );
}

/** An ended offer cannot be edited, so its lines are only text. */
function EndedLines({ lines }: { readonly lines: readonly Line[] }) {
  return (
    <Tile style={styles.ended}>
      {lines.map(({ step, label, value, note }) => (
        <View key={label ?? step} style={styles.endedLine}>
          {label !== undefined && (
            <Text colour="ink2" style={styles.endedLabel}>
              {label}
            </Text>
          )}
          <View style={styles.main}>
            <Text strong>{value}</Text>
            {note !== undefined && (
              <Text variant="meta" colour="ink2">
                {note}
              </Text>
            )}
          </View>
        </View>
      ))}
    </Tile>
  );
}

function GoesTo({ offer: { id, audience, status } }: { readonly offer: MyOffer }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const router = useRouter();
  const clubs = clubNames(audience);
  const value = audienceWords(i18n, { to: audience.to, clubs });
  const note = audience.to !== null && clubs.length > 1 ? format.list(clubs) : undefined;
  if (status === "ended") return null;
  return (
    <View>
      <SectionHeading>{t("newOffer.myOffer.audienceHeading")}</SectionHeading>
      <Tile>
        <AnswerRow
          value={value}
          note={note}
          spokenLabel={t("common.actions.edit")}
          onPress={() => router.push(editHref(id, "audience"))}
        />
      </Tile>
    </View>
  );
}

type Question = "pause" | "end";

function Actions({ offer: { id, status, endsAt, audience } }: { readonly offer: MyOffer }) {
  const { t, format } = useI18n();
  const router = useRouter();
  const [isRenewed, setIsRenewed] = useState(false);
  const [question, setQuestion] = useState<Question>("pause");
  const [isAsking, setIsAsking] = useState(false);
  const ask = (next: Question) => {
    setQuestion(next);
    setIsAsking(true);
  };
  const isPaused = status === "paused";
  const pause = () => model.offers.pause(id);
  const resume = () =>
    goesToNobody(audience)
      ? router.push({ pathname: "/my-offer/[id]/edit", params: { id, step: "audience", resume: "yes" } })
      : model.offers.resume(id);
  return (
    <View style={styles.actions}>
      <Buttons>
        <Button
          kind="quiet"
          small
          grow
          label={t(isPaused ? "newOffer.myOffer.resume" : "newOffer.myOffer.pause")}
          onPress={() => (isPaused ? resume() : ask("pause"))}
        />
        <Button kind="quiet" small grow label={t("newOffer.myOffer.end")} onPress={() => ask("end")} />
      </Buttons>
      {!isPaused && (
        <>
          <Text variant="meta" colour="ink2" accessibilityLiveRegion="polite" style={styles.hint}>
            {isRenewed
              ? t("newOffer.myOffer.renewed", { date: format.day(endsAt) })
              : t("newOffer.myOffer.autoRenewNote", { date: format.day(endsAt) })}
          </Text>
          {!isRenewed && (
            <Button
              kind="text"
              small
              label={t("newOffer.myOffer.renew")}
              onPress={() => {
                model.offers.renew(id);
                setIsRenewed(true);
              }}
              style={styles.renew}
            />
          )}
        </>
      )}
      {question === "pause" ? (
        <ConfirmSheet
          title={t("newOffer.myOffer.pauseConfirm.title")}
          body={t("newOffer.myOffer.pauseConfirm.body")}
          confirm={t("newOffer.myOffer.pauseConfirm.confirm")}
          open={isAsking}
          onClose={() => setIsAsking(false)}
          onConfirm={pause}
        />
      ) : (
        <ConfirmSheet
          title={t("newOffer.myOffer.endConfirm.title")}
          body={t("newOffer.myOffer.endConfirm.body")}
          confirm={t("newOffer.myOffer.endConfirm.end")}
          danger
          {...(!isPaused && {
            instead: { label: t("newOffer.myOffer.endConfirm.pauseInstead"), onPress: pause },
          })}
          open={isAsking}
          onClose={() => setIsAsking(false)}
          onConfirm={() => model.offers.end(id)}
        />
      )}
    </View>
  );
}

const Buttons = ({ children }: { readonly children: ReactNode }) => <View style={styles.buttons}>{children}</View>;

const styles = StyleSheet.create({
  columns: { flexDirection: "row", alignItems: "flex-start", gap: GAP },
  main: { flex: 1, minWidth: 0 },
  aside: { width: ASIDE, flexShrink: 0, marginTop: -10 },
  state: { paddingHorizontal: 4, paddingBottom: 8 },
  photos: { paddingBottom: 10 },
  hint: { paddingTop: 10, paddingHorizontal: 4 },
  after: { paddingTop: 16 },
  atTop: { paddingTop: 10 },
  progress: { paddingBottom: 12 },
  actions: { paddingTop: 14 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  renew: { alignSelf: "flex-start", paddingHorizontal: 4 },
  ended: { paddingVertical: 6 },
  endedLine: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, paddingVertical: 10, paddingHorizontal: 14 },
  endedLabel: { minWidth: 84 },
});
