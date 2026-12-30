import type { Model } from "../model";
import { account } from "./account";
import { app } from "./app";
import { chats } from "./chats";
import { clubs } from "./clubs";
import { drafts } from "./drafts";
import { invites } from "./invites";
import { market } from "./market";
import { network } from "./network";
import { nostr } from "./nostr";
import { offers } from "./offers";
import { people } from "./people";
import { phone } from "./phone";
import { photos } from "./photos";
import { places } from "./places";
import { prices } from "./prices";
import { reveal } from "./reveal";
import { isScenario, SCENARIOS, type Scenario } from "./scenarios";
import { session } from "./session";
import { start } from "./store";

const demo: Model = {
  app, session, phone, nostr, invites, market, offers, drafts, chats, reveal, people, clubs, account, network, prices, photos, places,
};

export function createDemo(scenario: string): Model {
  if (!isScenario(scenario)) {
    throw new Error(`EXPO_PUBLIC_DEMO is "${scenario}", but the scenarios are: ${scenarios.join(", ")}`);
  }
  loadScenario(scenario);
  return demo;
}

export const scenarios = Object.keys(SCENARIOS) as readonly Scenario[];

/** Starts over from this scenario while the app runs. `pace` 0 skips all waiting. */
export const loadScenario = (scenario: Scenario, pace = 1) => start(SCENARIOS[scenario](), pace);

export type { Scenario };
