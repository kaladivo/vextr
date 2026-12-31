import type { Notice } from "@/model/app";

/** Of the notice that says nothing about its reason. */
export const GENERAL = "general";

/** What the page gets when somebody taps a notice. */
export type Opened = { readonly opened: Notice };

type Page = {
  readonly visibilityState: DocumentVisibilityState;
  focus(): Promise<unknown>;
  postMessage(message: Opened): void;
};
type Options = {
  readonly registration: Pick<ServiceWorkerRegistration, "getNotifications" | "showNotification">;
  readonly pages: () => Promise<readonly Page[]>;
  readonly openPage: (path: string) => Promise<unknown>;
};

/** The worker cannot read what arrived. An open page can, and shows a better notice while nobody looks at it. */
export function createNotices({ registration, pages, openPage }: Options) {
  return {
    async show(text: string): Promise<void> {
      const open = await pages();
      const isSeen = open.some(({ visibilityState }) => visibilityState === "visible");
      const hasBetter = open.length > 0 && (await registration.getNotifications()).some(({ tag }) => tag !== GENERAL);
      if (isSeen || hasBetter) return;
      const data: Notice = { type: "something new" };
      await registration.showNotification(text, { tag: GENERAL, data });
    },
    async open(notice: Notification): Promise<void> {
      notice.close();
      const [page] = await pages();
      if (!page) return void (await openPage("/chats"));
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker reaches only its own pages
      page.postMessage({ opened: notice.data as Notice });
      await page.focus();
    },
  };
}
