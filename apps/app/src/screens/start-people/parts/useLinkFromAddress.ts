import { useEffect, useState } from "react";

/** The address of an opened invite. It is taken out of the address bar, because it would stay in the history. */
export const useLinkFromAddress = () => {
  const [link] = useState(() => location.href);
  useEffect(() => history.replaceState(history.state, "", location.pathname), []);
  return link;
};
