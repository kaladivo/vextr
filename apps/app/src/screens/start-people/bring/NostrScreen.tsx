import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, type NostrLogin, type NostrProblem, type NostrVia, useLogin } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { TileField } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { Icon, type IconName } from "@/ui/Icon";
import { IconButton } from "@/ui/IconButton";
import { ErrorLine, InfoRow, Intro } from "@/ui/Notes";
import { QrCode } from "@/ui/QrCode";
import { Screen } from "@/ui/Screen";
import { openApp } from "@/ui/openApp";
import { useInView } from "@/ui/scroll";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { Columns, TWO_COLUMNS } from "../parts/Columns";
import { Waiting } from "../parts/Waiting";

function Way({
  icon,
  title,
  isBest = false,
  children,
}: {
  readonly icon: IconName;
  readonly title: string;
  readonly isBest?: boolean;
  readonly children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Tile style={styles.way}>
      <View style={styles.wayTitle}>
        <Icon name={icon} size={24} />
        <Text variant="offerTitle" style={styles.grow}>
          {title}
        </Text>
        {isBest && (
          <Text variant="meta" colour="ink2">
            {t("account.network.recommendedTag")}
          </Text>
        )}
      </View>
      {children}
    </Tile>
  );
}

const useProblemWords = () => {
  const { t } = useI18n();
  return (problem: NostrProblem) => {
    switch (problem) {
      case "invalid key":
        return t("bringPeople.nostr.key.invalidKey");
      case "invalid link":
        return t("bringPeople.nostr.signer.wrongLink");
      case "unsupported":
        return t("bringPeople.nostr.signer.unsupported");
      case "directory unavailable":
        return t("bringPeople.nostr.directorySilent");
      case "too many requests":
        return t("everywhere.errors.rateLimited");
      case "wrong clock":
        return t("everywhere.errors.wrongClock");
      case "offline":
        return t("everywhere.errors.network");
      default:
        return t("bringPeople.nostr.error");
    }
  };
};

function WaitingFor({ children }: { readonly children: string }) {
  const { t } = useI18n();
  return (
    <>
      <Waiting>{children}</Waiting>
      <Button small kind="raised" label={t("common.actions.cancel")} onPress={model.nostr.cancelLogin} />
    </>
  );
}

function SignerWay({
  login,
  isBest,
  problem,
}: {
  readonly login: NostrLogin;
  readonly isBest: boolean;
  readonly problem: string | null;
}) {
  const { t } = useI18n();
  const inView = useInView();
  const { isWide } = useRoom();
  const [showsQr, setShowsQr] = useState(false);
  const [isPasting, setIsPasting] = useState(false);
  const [bunker, setBunker] = useState("");
  const opensApp = useRef(false);

  const isWaiting = login.state === "waiting" && login.via === "signer";
  const link = isWaiting ? login.link : null;
  const page = isWaiting ? login.page : null;
  const isBusy = login.state === "waiting";

  const openSigner = useEffectEvent((url: string) => {
    if (!opensApp.current) return;
    opensApp.current = false;
    // Without a signer on this phone the code can be read by another one.
    openApp(url).catch(() => setShowsQr(true));
  });
  useEffect(() => {
    if (link !== null) openSigner(link);
  }, [link]);

  const start = (as: "app" | "qr") => {
    opensApp.current = as === "app";
    setShowsQr(as === "qr");
    model.nostr.startSigner();
  };

  return (
    <Way icon="phone" title={t("bringPeople.nostr.signer.title")} isBest={isBest}>
      <Text colour="ink2">{t("bringPeople.nostr.signer.body")}</Text>
      {isWaiting ? (
        <>
          {showsQr && link !== null && (
            <View style={styles.qr}>
              <QrCode value={link} label={t("common.a11y.showQr")} />
            </View>
          )}
          {page !== null && <Button label={t("bringPeople.nostr.signer.openSigner")} onPress={() => void Linking.openURL(page)} />}
          <WaitingFor>{t("bringPeople.nostr.signer.waiting")}</WaitingFor>
        </>
      ) : (
        <View style={styles.buttons}>
          {problem && <ErrorLine>{problem}</ErrorLine>}
          {/* A signer is on a phone, so a computer shows the code. */}
          {!isWide && (
            <Button
              kind={isBest ? "main" : "raised"}
              label={t("bringPeople.nostr.signer.openSigner")}
              disabled={isBusy}
              onPress={() => start("app")}
            />
          )}
          <Button
            small={!isWide || !isBest}
            kind={isWide && isBest ? "main" : "raised"}
            icon="qr"
            label={t("bringPeople.nostr.signer.showQr")}
            disabled={isBusy}
            onPress={() => start("qr")}
          />
          {isPasting ? (
            <View {...inView} style={styles.buttons}>
              <TileField
                label={t("bringPeople.nostr.signer.linkLabel")}
                placeholder="bunker://"
                value={bunker}
                onChange={setBunker}
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                autoComplete="off"
                inputMode="url"
                autoFocus
                onSubmitEditing={() => model.nostr.connectSignerLink(bunker)}
              />
              <Button
                small
                kind="raised"
                label={t("bringPeople.nostr.signer.connect")}
                disabled={bunker.trim() === "" || isBusy}
                onPress={() => model.nostr.connectSignerLink(bunker)}
              />
            </View>
          ) : (
            <Button
              small
              kind="text"
              label={t("bringPeople.nostr.signer.pasteLink")}
              onPress={() => setIsPasting(true)}
            />
          )}
        </View>
      )}
    </Way>
  );
}

function ExtensionWay({
  login,
  isMissing,
  problem,
}: {
  readonly login: NostrLogin;
  readonly isMissing: boolean;
  readonly problem: string | null;
}) {
  const { t } = useI18n();
  if (isMissing)
    return (
      <Way icon="nodes" title={t("bringPeople.nostr.extension.title")}>
        <Text colour="ink2">{t("bringPeople.nostr.extension.missing")}</Text>
      </Way>
    );
  const isWaiting = login.state === "waiting" && login.via === "extension";
  return (
    <Way icon="nodes" title={t("bringPeople.nostr.extension.title")} isBest>
      <Text colour="ink2">{t("bringPeople.nostr.extension.body")}</Text>
      {isWaiting ? (
        <WaitingFor>{t("bringPeople.nostr.extension.waiting")}</WaitingFor>
      ) : (
        <View style={styles.buttons}>
          {problem && <ErrorLine>{problem}</ErrorLine>}
          <Button
            label={t("bringPeople.nostr.extension.useExtension")}
            disabled={login.state === "waiting"}
            onPress={model.nostr.startExtension}
          />
        </View>
      )}
    </Way>
  );
}

function KeyWay({ login, problem }: { readonly login: NostrLogin; readonly problem: string | null }) {
  const { t } = useI18n();
  const inView = useInView();
  const [key, setKey] = useState("");
  const [isVisible, setIsVisible] = useState(false);
  const connect = () => model.nostr.signInWithKey(key);
  return (
    <Way icon="key" title={t("bringPeople.nostr.key.title")}>
      <View style={styles.warning}>
        <InfoRow icon="alert" colour="warn">
          {t("bringPeople.nostr.key.warning")}
        </InfoRow>
      </View>
      <View {...inView} style={styles.buttons}>
        <TileField
          label={t("bringPeople.nostr.key.label")}
          placeholder={t("bringPeople.nostr.key.placeholder")}
          value={key}
          onChange={setKey}
          invalid={problem !== null}
          secureTextEntry={!isVisible}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          onSubmitEditing={connect}
          trailing={
            key !== "" && (
              <IconButton
                icon={isVisible ? "open" : "hidden"}
                size={20}
                colour="ink2"
                label={t(isVisible ? "bringPeople.nostr.key.hide" : "bringPeople.nostr.key.show")}
                onPress={() => setIsVisible(!isVisible)}
              />
            )
          }
        />
        {problem && <ErrorLine>{problem}</ErrorLine>}
        <Button
          small
          kind="raised"
          label={t("bringPeople.nostr.key.connect")}
          busy={login.state === "waiting" && login.via === "key"}
          disabled={key.trim() === "" || login.state === "waiting"}
          onPress={connect}
        />
      </View>
    </Way>
  );
}

export function NostrScreen({ from }: { readonly from?: "account" | undefined }) {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useGoBack(from === "account" ? "/account/me" : "/bring");
  const problemWords = useProblemWords();
  const login = useLogin();
  /** Where the message about a problem belongs. */
  const [lastVia, setLastVia] = useState<NostrVia>("signer");
  const via = login.state === "waiting" ? login.via : lastVia;
  if (via !== lastVia) setLastVia(via);

  const isSignedIn = login.state === "signed in";
  useEffect(() => {
    if (isSignedIn) router.replace("/bring/follows");
  }, [isSignedIn, router]);

  const problem = login.state === "signed out" ? login.problem : null;
  const problemOf = (way: NostrVia) => {
    if (problem === null) return null;
    const place = problem === "invalid key" ? "key" : problem === "invalid link" ? "signer" : lastVia;
    return place === way ? problemWords(problem) : null;
  };
  const [lastExtension, setLastExtension] = useState<"ready" | "missing" | "not here">("not here");
  const extension = login.state === "signed out" ? login.extension : lastExtension;
  if (extension !== lastExtension) setLastExtension(extension);

  return (
    <Screen
      maxWidth={TWO_COLUMNS}
      header={
        <BackHeader
          onBack={goBack}
          action={<Button small kind="text" label={t("bringPeople.nostr.skip")} onPress={goBack} />}
        />
      }
    >
      <Intro title={t("bringPeople.nostr.title")}>{t("bringPeople.nostr.body")}</Intro>
      <Columns>
        <View style={styles.ways}>
          {extension !== "not here" && <ExtensionWay login={login} isMissing={extension === "missing"} problem={problemOf("extension")} />}
          <SignerWay login={login} isBest={extension !== "ready"} problem={problemOf("signer")} />
        </View>
        <View style={styles.ways}>
          <KeyWay login={login} problem={problemOf("key")} />
          <InfoRow icon="server">{t("bringPeople.nostr.privacyNote")}</InfoRow>
        </View>
      </Columns>
    </Screen>
  );
}

const styles = StyleSheet.create({
  ways: { gap: 10, paddingBottom: 10 },
  way: { padding: 16, gap: 10 },
  wayTitle: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  grow: { flexGrow: 1, flexShrink: 1 },
  buttons: { gap: 8 },
  warning: { marginTop: -12 },
  qr: { alignItems: "center" },
});
