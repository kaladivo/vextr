export const site = "https://vextr.app";
export const app = "https://web.vextr.app";
export const email = "mail@davenov.com";

const repository = "https://github.com/kaladivo/vextr";

/** A file in the repository, with the heading to open. */
export const file = (path: string, heading = "") => `${repository}/blob/main/${path}${heading && `#${heading}`}`;

export const source = {
  code: repository,
  protocol: file("docs/PROTOCOL.md"),
  services: file("docs/SERVICES.md"),
  ownServer: file("deploy/README.md"),
};
