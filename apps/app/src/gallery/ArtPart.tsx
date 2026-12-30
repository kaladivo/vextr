import { cast } from "@/ui/art/cast";
import { ArtBox } from "@/ui/art/ArtBox";
import { ClubArt, Crowd, FriendsArt } from "@/ui/art/Crowd";
import { RevealScene, Stall } from "@/ui/art/Scene";
import { RevealPerson } from "@/ui/people/RevealPerson";
import { Tile } from "@/ui/Tile";
import { photos } from "./examples";
import { Example } from "./Example";

export function ArtPart() {
  return (
    <>
      <Example title="Welcome">
        <Stall scene="welcome" />
      </Example>
      <Example title="Empty market">
        <Stall scene="empty" />
      </Example>
      <Example title="Both open">
        <RevealScene look={cast.greenBobble} photo={photos.ondrej} startsOpen />
      </Example>
      <Example title="You shared, theirs has not arrived">
        <ArtBox height={232} decorates={false}>
          <RevealPerson look={cast.greenBobble} size={232} theirs yours={false} startsOpen />
        </ArtBox>
      </Example>
      <Example title="Bring people, looking up, result, no match">
        <Crowd picture="three" height={170} />
        <Crowd picture="alone" />
        <Crowd picture="five" />
        <Crowd picture="two" height={190} />
      </Example>
      <Example title="Join a club, with and without a picture">
        <ClubArt name="Cyklo Vysočina" source={photos.cyclists} />
        <ClubArt name="Cyklo Vysočina" source={null} />
      </Example>
      <Example title="Friends">
        <Tile style={{ alignItems: "flex-end", overflow: "hidden" }}>
          <FriendsArt />
        </Tile>
      </Example>
    </>
  );
}
