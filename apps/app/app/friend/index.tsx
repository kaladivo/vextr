import { InviteScreen } from "@/screens/start-people/bring/InviteScreen";
import { useLinkFromAddress } from "@/screens/start-people/parts/useLinkFromAddress";

/** Web address of an invite. Its content is behind the #, so no server ever sees it. */
export default function FriendInviteRoute() {
  return <InviteScreen link={useLinkFromAddress()} />;
}
