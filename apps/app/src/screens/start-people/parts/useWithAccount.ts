import { useRouter } from "expo-router";
import { useEffect, useEffectEvent, useState } from "react";
import { model, useSession } from "@/model";

/**
 * An invite can be the first thing somebody opens. Agreeing to it makes the account, and then the action goes on. A
 * restore ends first, and its last page opens the invite again.
 */
export const useWithAccount = (action: () => Promise<unknown>) => {
  const { state } = useSession();
  const router = useRouter();
  const [isWaiting, setIsWaiting] = useState(false);
  const act = useEffectEvent(action);
  useEffect(() => {
    if (!isWaiting || state !== "ready") return;
    void act();
  }, [isWaiting, state]);
  return {
    isWaiting,
    start: () => {
      if (state === "ready") return void action();
      if (state === "restoring") return router.replace("/restore/progress");
      setIsWaiting(true);
      model.session.lookAround();
    },
  };
};
