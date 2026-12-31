import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { cast } from "@/ui/art/cast";
import { Button } from "@/ui/Button";
import { Bubble, SystemLine } from "@/ui/chat/Bubble";
import { Composer } from "@/ui/chat/Composer";
import { RevealRow, TradeBlock, type TradeState, TradeStrip, TradeTerms } from "@/ui/chat/Trade";
import { TradeDock } from "@/ui/chat/TradeDock";
import { ChatHeader } from "@/ui/Header";
import { Example } from "./Example";
import { photos, terms } from "./examples";

const nothing = () => {};
const states: readonly TradeState[] = ["theyProposed", "nothingYet", "youProposed", "agreed", "changed"];

const reveal = <RevealRow text="You are both still hidden" action="Reveal" onPress={nothing} />;

function Block({ state }: { readonly state: TradeState }) {
  return (
    <TradeBlock
      state={state}
      lines={terms}
      agreeLabel={"Agree to 10\u00a0000\u00a0Kč, Mon\u00a017:30"}
      onAgree={nothing}
      onSuggest={nothing}
      onOpen={nothing}
      onCalendar={nothing}
      onDone={nothing}
      reveal={reveal}
    />
  );
}

export function ChatPart() {
  const [text, setText] = useState("");
  const [folded, setFolded] = useState(false);
  return (
    <>
      <Example title="A chat">
        <View style={styles.edge}>
          <ChatHeader
            look={cast.greenBobble}
            name="You both have Eva's number"
            about="Sells bitcoin · Brno"
            onBack={nothing}
            onMore={nothing}
          />
          <View style={styles.chat}>
            <TradeDock
              folded={folded}
              block={<Block state="theyProposed" />}
              strip={<TradeStrip state="theyProposed" changed={["Time"]} onReview={nothing} />}
            >
              {(paddingTop, pinned) => (
                <View style={[styles.messages, { paddingTop }]}>
                  {pinned}
                  <Bubble mine text="Ahoj, chtěla bych koupit za 10 000 Kč. Můžu přijet za tebou." />
                  <SystemLine done>Request accepted</SystemLine>
                  <Bubble mine={false} text="Ahoj, jasně. Bývám kolem Lužánek." />
                  <Bubble mine text="Super, v pondělí by to šlo." />
                  <Bubble mine={false} text="Dal jsem do obchodu pondělí 17:30, pět nestíhám." time="17:38" />
                </View>
              )}
            </TradeDock>
          </View>
          <Composer
            value={text}
            onChange={setText}
            onSend={() => setText("")}
            onPhoto={nothing}
            onFocusChange={setFolded}
          />
        </View>
        <Button kind="quiet" small label={folded ? "Unfold" : "Fold"} onPress={() => setFolded(!folded)} />
      </Example>
      <Example title="Trade blocks">
        {states.map((state) => (
          <View key={state} style={styles.edge}>
            <Block state={state} />
          </View>
        ))}
      </Example>
      <Example title="Trade strips">
        {states.map((state) => (
          <View key={state} style={styles.edge}>
            <TradeStrip state={state} changed={["Time"]} onReview={nothing} />
          </View>
        ))}
      </Example>
      <Example title="Terms in the sheet">
        <TradeTerms lines={terms} />
      </Example>
      <Example title="Messages">
        <Bubble mine text="Dobře, pondělí 17:30 platí." delivery="failed" onPress={nothing} />
        <Bubble mine text="Dobře, pondělí 17:30 platí." delivery="sending" />
        <Bubble mine text="Dobře, pondělí 17:30 platí." delivery="waiting" />
        <Bubble mine text="Dobře, pondělí 17:30 platí." delivery="sent" time="17:40" reactions={["👍"]} />
        <Bubble mine={false} quote={{ sender: "You", text: "Super, v pondělí by to šlo." }} text="Platí." />
        <Bubble mine={false} photo={{ source: photos.bike, aspect: 4 / 3, label: "Photo" }} text="Takhle vypadá." />
        <Bubble mine={false} quiet text="Message deleted" />
      </Example>
    </>
  );
}

const styles = StyleSheet.create({
  edge: { marginHorizontal: -16 },
  chat: { height: 640 },
  messages: { flex: 1, justifyContent: "flex-end", gap: 6, paddingHorizontal: 16, paddingBottom: 4 },
});
