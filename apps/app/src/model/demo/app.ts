import type { AppModel } from "../app";
import { reachServers } from "./chats";
import { network } from "./data/network";
import type { DemoState } from "./state";
import { getState, later, update, useDemo } from "./store";

const badges = ({ chats, questions }: DemoState) => ({
  chats: chats.reduce((count, { unread }) => count + unread, 0),
  people: questions.length,
});

const unblock = () => update(({ status }) => ({ status: { ...status, blocked: null }, session: { state: "ready" } }));

export const app: AppModel = {
  useStatus: () => useDemo(({ status }) => status),
  useBadges: () => useDemo(badges),
  retryConnection() {
    later(1000, () => {
      if (!getState().status.offline) return;
      update(({ status }) => ({ status: { ...status, offline: false, queued: 0 }, network: network() }));
      reachServers();
    });
  },
  takeOver: unblock,
  restart: unblock,
  saved: async () => true,

  useCamera: () => useDemo(({ camera }) => camera),
  async askForCamera() {
    if (getState().camera === "not asked") update({ camera: "allowed" });
  },
  openSystemSettings() {},

  setNoticeText() {},
  useOpenedNotice: () => useDemo(({ openedNotice }) => openedNotice),
  forgetOpenedNotice: () => update({ openedNotice: null }),
};
