import { Redirect } from "expo-router";
import { useState } from "react";
import { inviteRoute } from "./openedInvite";

/** The web address of an invite. Its content is behind the #, so no server ever sees it. */
export function InviteAddress() {
  const [page] = useState(() => inviteRoute(globalThis.location?.href ?? ""));
  return <Redirect href={page} />;
}
