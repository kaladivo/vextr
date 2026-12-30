import { useEffect, useEffectEvent, useState } from "react";
import { model, useSession } from "@/model";

/** An invite can be the first thing somebody opens. Agreeing to it makes the account, and then the action goes on. */
export const useWithAccount = (action: () => void) => {
  const { state } = useSession();
  const [isWaiting, setIsWaiting] = useState(false);
  const act = useEffectEvent(action);
  useEffect(() => {
    if (!isWaiting || state !== "ready") return;
    act();
  }, [isWaiting, state]);
  return {
    isWaiting,
    start: () => {
      if (state === "ready") return action();
      setIsWaiting(true);
      model.session.lookAround();
    },
  };
};
