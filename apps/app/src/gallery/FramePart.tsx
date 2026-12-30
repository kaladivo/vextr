import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Button } from "@/ui/Button";
import { Chip, ChipWrap } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { BackHeader, MainHeader } from "@/ui/Header";
import { IconButton } from "@/ui/IconButton";
import { Joined } from "@/ui/Joined";
import { FloatingPill, OfflineBanner, Snack } from "@/ui/Messages";
import { NEW_OFFER_ROOM, NewOfferButton, useIsScrolled } from "@/ui/NewOfferButton";
import { OfferCard } from "@/ui/OfferCard";
import { you } from "@/ui/people/look";
import { HiddenAvatar } from "@/ui/people/HiddenPerson";
import { RevealTurns } from "@/ui/people/RevealPerson";
import { QrCode } from "@/ui/QrCode";
import { SwitchRow } from "@/ui/Row";
import { Sheet, useSheetArtHeight } from "@/ui/sheet";
import { TabBar } from "@/ui/TabBar";
import { Tile } from "@/ui/Tile";
import { cast } from "@/ui/art/cast";
import { Example } from "./Example";
import { offers } from "./examples";

const nothing = () => {};

type OpenSheet = "none" | "short" | "long" | "field" | "reveal";

export function FramePart() {
  const [open, setOpen] = useState<OpenSheet>("none");
  const [text, setText] = useState("");
  const [snack, setSnack] = useState(false);
  const { isScrolled, onScroll } = useIsScrolled();
  const artHeight = useSheetArtHeight();
  const close = () => setOpen("none");
  return (
    <>
      <Example title="Sheets">
        {(["short", "long", "field", "reveal"] as const).map((name) => (
          <Button key={name} kind="quiet" small label={`Open ${name}`} onPress={() => setOpen(name)} />
        ))}
        <Sheet
          open={open === "short"}
          onClose={close}
          title="Leave this chat?"
          intro="You will stop getting messages here."
          footer={
            <>
              <Button kind="quiet" danger label="Leave" onPress={close} />
              <Button kind="text" label="Cancel" onPress={close} />
            </>
          }
        />
        <Sheet
          open={open === "long"}
          onClose={close}
          title="Filters"
          tool={<Button kind="text" small label="Clear all" onPress={nothing} />}
          footer={<Button label="Show 23 offers" onPress={close} />}
        >
          {Array.from({ length: 8 }, (_, index) => (
            <Example key={index} title={`Group ${index + 1}`}>
              <ChipWrap>
                {["Cash", "Bank transfer", "Lightning", "On-chain"].map((name) => (
                  <Chip key={name} label={name} chosen={name === "Cash"} onPress={nothing} />
                ))}
              </ChipWrap>
            </Example>
          ))}
        </Sheet>
        <Sheet
          open={open === "field"}
          onClose={close}
          title="Decline request?"
          footer={<Button kind="quiet" label="Decline" onPress={close} />}
        >
          <Joined>
            <Field label="Reason (optional)" value={text} onChange={setText} autoFocus />
          </Joined>
        </Sheet>
        <Sheet
          open={open === "reveal"}
          onClose={close}
          title="Show each other who you are?"
          intro="The other person wants to exchange: name, photo and phone. Nothing has been sent yet."
          art={
            <RevealTurns
              theirTurn="They asked"
              yourTurn="Your turn"
              look={cast.greenBobble}
              size={artHeight}
              theirs
              yours={false}
            />
          }
          footer={
            <>
              <Button label="Share name, photo and phone" onPress={close} />
              <Button kind="text" label="Decline" onPress={close} />
            </>
          }
        >
          <Tile>
            {["Tereza Malá", "+420 777 000 214", "npub1q7…x4ke"].map((title) => (
              <SwitchRow key={title} background="none" title={title} note="Verified" on onChange={nothing} />
            ))}
          </Tile>
        </Sheet>
      </Example>
      <Example title="Headers">
        <View style={styles.edge}>
          <MainHeader
            tabs={[
              { label: "Market", chosen: true, onPress: nothing },
              { label: "My offers", chosen: false, onPress: nothing },
            ]}
            onSearch={nothing}
            me={{ picture: <HiddenAvatar look={you} size={32} />, onPress: nothing }}
          />
          <BackHeader title="Network" onBack={nothing} />
          <BackHeader onBack={nothing} action={<Button kind="text" small label="Not now" onPress={nothing} />} />
          <BackHeader
            icon="close"
            onBack={nothing}
            action={<IconButton icon="more" label="More" onPress={nothing} />}
          />
          <OfflineBanner title="You are offline" note="2 changes waiting to send" />
        </View>
      </Example>
      <Example title="New offer button and tabs">
        <View style={[styles.edge, styles.phone]}>
          <View style={styles.fill}>
            <ScrollView onScroll={onScroll} scrollEventThrottle={32} contentContainerStyle={styles.list}>
              {[offers.bitcoin, offers.bike, offers.haircut, offers.wanted].map((offer) => (
                <OfferCard key={offer.price} {...offer} onPress={nothing} />
              ))}
            </ScrollView>
            <NewOfferButton label="New offer" small={isScrolled} onPress={() => setSnack(true)} />
            <FloatingPill label="3 new offers" onPress={nothing} />
            {snack && (
              <Snack text="Offer hidden." action={{ label: "Undo", onPress: nothing }} onEnd={() => setSnack(false)} />
            )}
          </View>
          <TabBar
            tabs={[
              { icon: "market", label: "Market", spokenLabel: "Market tab", chosen: true, onPress: nothing },
              { icon: "chats", label: "Chats", spokenLabel: "Chats tab", chosen: false, badge: 2, onPress: nothing },
              { icon: "people", label: "People", spokenLabel: "People tab", chosen: false, onPress: nothing },
            ]}
          />
        </View>
      </Example>
      <Example title="QR code">
        <QrCode value="vextr:friend/eyJwIjoiMDEyMzQ1Njc4OWFiY2RlZiIsIm4iOiJUZXJrYSJ9" label="Show QR code" />
        <QrCode value="vextr:friend/expired" label="Show QR code" size={120} expired />
      </Example>
    </>
  );
}

const styles = StyleSheet.create({
  edge: { marginHorizontal: -16 },
  phone: { height: 620 },
  fill: { flex: 1 },
  list: { gap: 10, paddingHorizontal: 16, paddingBottom: NEW_OFFER_ROOM },
});
