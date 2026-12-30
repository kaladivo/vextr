import { FactTiles, PriceBreakdown } from "@/ui/OfferFacts";
import { CollapsedCircle, OfferCard, OfferCardPlaceholder, WhoRow } from "@/ui/OfferCard";
import { cast } from "@/ui/art/cast";
import { Joined } from "@/ui/Joined";
import { ProgressBar } from "@/ui/Notes";
import { Row } from "@/ui/Row";
import { Text } from "@/ui/Text";
import { Example } from "./Example";
import { offers } from "./examples";

const nothing = () => {};

export function OffersPart() {
  return (
    <>
      <Example title="Cards">
        <OfferCard {...offers.bitcoin} onPress={nothing} />
        <OfferCard {...offers.bike} onPress={nothing} />
        <OfferCard {...offers.haircut} onPress={nothing} />
        <OfferCard {...offers.wanted} onPress={nothing} />
      </Example>
      <Example title="Selected, already talking, ended">
        <OfferCard {...offers.bike} selected onPress={nothing} />
        <OfferCard {...offers.bike} mark={{ icon: "chats", label: "Already talking" }} onPress={nothing} />
        <OfferCard {...offers.haircut} mark={{ icon: "time", label: "Ended" }} quiet onPress={nothing} />
      </Example>
      <Example title="Mine, sending">
        <Joined>
          <OfferCard {...offers.haircut} connection="Friends of friends" onPress={nothing} />
          <Row compact>
            <Text strong>Sending 340 of 500</Text>
            <ProgressBar part={340} all={500} />
          </Row>
        </Joined>
      </Example>
      <Example title="Crowd and placeholder">
        <CollapsedCircle
          looks={[cast.earFlaps, cast.beret, cast.stoneCurls]}
          label="41 more through Taxi AAA"
          onPress={nothing}
        />
        <OfferCardPlaceholder />
      </Example>
      <Example title="On the detail page">
        <WhoRow {...offers.bike} size={52} />
        <PriceBreakdown
          lines={[
            { label: "You get about", value: "0.0054\u00a0– 0.134 BTC" },
            { label: "Their price", value: "1\u00a0% over market" },
            { label: "Market now", value: "1 BTC = 1\u00a0842\u00a0000\u00a0Kč" },
          ]}
          note="Updated 1 min ago. The amount moves with the market."
        />
        <FactTiles
          facts={[
            { icon: "pin", label: "Place", value: "Olomouc", note: "Within 5 km" },
            { icon: "cash", label: "Payment", value: "Cash and Lightning" },
            { icon: "meet", label: "How", value: "In person" },
            { icon: "words", label: "Languages", value: "Czech and English" },
            { icon: "time", label: "Posted", value: "This week" },
            { icon: "calendar", label: "Ends", value: "9 Jan" },
          ]}
        />
      </Example>
    </>
  );
}
