import assert from "node:assert/strict";
import { test } from "node:test";
import { createNotices, GENERAL, type Opened } from "./notices";

/** The browser with these pages of Vextr, and with notices of these tags on the screen. */
function setUp({ pages = [], tags = [] }: { pages?: DocumentVisibilityState[]; tags?: string[] } = {}) {
  const shown: { title: string; tag: string | undefined }[] = [];
  const opened: string[] = [];
  const told: Opened[] = [];
  let focused = 0;
  const notices = createNotices({
    registration: {
      getNotifications: async () => tags.map((tag) => ({ tag }) as Notification),
      showNotification: async (title, options) => void shown.push({ title, tag: options?.tag }),
    },
    pages: async () =>
      pages.map((visibilityState) => ({
        visibilityState,
        focus: async () => ++focused,
        postMessage: (message) => void told.push(message),
      })),
    openPage: async (path) => opened.push(path),
  });
  return { notices, shown, opened, told, focused: () => focused };
}

const TEXT = "Something new in Vextr";
const general = [{ title: TEXT, tag: GENERAL }];

test("a push shows the text of the page while nobody looks at the app", async () => {
  for (const options of [{}, { pages: ["hidden"] }, { pages: ["hidden"], tags: [GENERAL] }, { tags: ["chat"] }] satisfies Parameters<typeof setUp>[0][]) {
    const { notices, shown } = setUp(options);
    await notices.show(TEXT);
    assert.deepEqual(shown, general);
  }
});

test("nothing shows while a page is visible, or when a page has shown something better", async () => {
  for (const options of [{ pages: ["hidden", "visible"] }, { pages: ["hidden"], tags: ["chat"] }] satisfies Parameters<typeof setUp>[0][]) {
    const { notices, shown } = setUp(options);
    await notices.show(TEXT);
    assert.deepEqual(shown, []);
  }
});

test("a tap goes to the open page, or opens one", async () => {
  let closed = 0;
  const data = { type: "message", chatId: "1" } as const;
  const notice = { data, close: () => ++closed } as unknown as Notification;
  const open = setUp({ pages: ["hidden"] });
  await open.notices.open(notice);
  assert.deepEqual([open.told, open.focused(), open.opened], [[{ opened: data }], 1, []]);
  const empty = setUp();
  await empty.notices.open(notice);
  assert.deepEqual([empty.opened, closed], [["/chats"], 2]);
});
