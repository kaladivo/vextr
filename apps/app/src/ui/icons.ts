import type { Picture } from "./art/shapes";

const picture = (...shapes: Picture<"icon">): Picture<"icon"> => shapes;

/** 24 x 24, flat pieces with a cut between them, in one colour. */
export const icons = {
  map: picture({
    d: "M2 6.2L8.2 3.5V17.8L2 20.5zM9.5 3.5l5.2 2.7v14.3l-5.2-2.7zM16 6.2l6-2.7v14.3l-6 2.7z",
    fill: "icon",
  }),
  bolt: picture({ d: "M13.5 2L4.5 13.5H11L10 22l9.5-12H13z", fill: "icon" }),
  calendar: picture(
    {
      d: "M4 4h3V2.5h2.5V4h5V2.5H17V4h3a1.5 1.5 0 0 1 1.5 1.5V8.7h-19V5.5A1.5 1.5 0 0 1 4 4z",
      fill: "icon",
    },
    {
      d: "M2.5 10.2h19V19a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 19z",
      fill: "icon",
    },
  ),
  market: picture(
    {
      d: "M3.3 5.5h5.7a1.5 1.5 0 0 1 1.20.6L14.2 12l-4 5.9a1.5 1.5 0 0 1-1.20.6H3.3A1.5 1.5 0 0 1 1.8 17V7a1.5 1.5 0 0 1 1.5-1.5z",
      fill: "icon",
    },
    {
      d: "M14 5.5h6.5A1.5 1.5 0 0 1 22 7v10a1.5 1.5 0 0 1-1.5 1.5H14l4.2-6.5z",
      fill: "icon",
    },
  ),
  chats: picture(
    {
      d: "M4 3.5h9A2.5 2.5 0 0 1 15.5 6v1.5H11A3.5 3.5 0 0 0 7.5 11v3H2V5.5a2 2 0 0 1 2-2z",
      fill: "icon",
    },
    {
      d: "M11.5 9.5H20a2 2 0 0 1 2 2V21l-3.5-3h-7a2 2 0 0 1-2-2v-4.5a2 2 0 0 1 2-2z",
      fill: "icon",
    },
  ),
  people: picture(
    { d: "M3.6 6.8a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0Z", fill: "icon" },
    {
      d: "M6.5 12v8.5H0.8v-2.3A6.2 6.2 0 0 1 6.5 12zM7.9 12a6.2 6.2 0 0 1 5.7 6.2v2.3H7.9z",
      fill: "icon",
    },
    { d: "M13.4 6.8a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0Z", fill: "icon" },
    {
      d: "M16.3 12v8.5h-1.3v-2.3a7.5 7.5 0 0 0-2.1-5.2 6.2 6.2 0 0 1 3.4-1zM17.7 12a6.2 6.2 0 0 1 5.5 6.2v2.3h-5.5z",
      fill: "icon",
    },
  ),
  search: picture(
    {
      d: "M4.2 10.5a6.3 6.3 0 1 0 12.6 0a6.3 6.3 0 1 0 -12.6 0Z",
      width: 2.2,
      stroke: "icon",
    },
    { d: "M15.3 15.3L20.5 20.5", width: 2.2, stroke: "icon" },
  ),
  filter: picture(
    { d: "M3 7.5h6M17 7.5h4M3 16.5h4M15 16.5h6", width: 2.2, stroke: "icon" },
    { d: "M9.8 7.5a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z", fill: "icon" },
    { d: "M7.8 16.5a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z", fill: "icon" },
  ),
  plus: picture({ d: "M12 4.5v15M4.5 12h15", width: 2.6, stroke: "icon" }),
  bitcoin: picture({
    d: "M7 5h6.3a3.3 3.3 0 0 1 0 6.8H8.5M8.5 11.8h5.6a3.6 3.6 0 0 1 0 7.2H7M8.5 5v14M10.2 2.5V5M13.4 2.5V5M10.2 19v2.5M13.4 19v2.5",
    width: 2.2,
    stroke: "icon",
  }),
  item: picture(
    {
      d: "M3.5 4h17A1.5 1.5 0 0 1 22 5.5V9H2V5.5A1.5 1.5 0 0 1 3.5 4z",
      fill: "icon",
    },
    {
      d: "M3 10.5h6.5v4h5v-4H21V19a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19z",
      fill: "icon",
    },
  ),
  service: picture(
    { d: "M3 4h12.5a5 5 0 0 1 5 5.5h-5L14 8H3z", fill: "icon" },
    { d: "M7 9.5h4.5V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z", fill: "icon" },
  ),
  pin: picture({
    d: "M12 2a7.8 7.8 0 0 1 7.8 7.8C19.8 15 15.5 19 12 22c-3.5-3-7.8-7-7.8-12.2A7.8 7.8 0 0 1 12 2zm0 4.8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    evenOdd: true,
    fill: "icon",
  }),
  hidden: picture(
    {
      d: "M12 1.8a4.9 4.9 0 1 1 0 9.8 4.9 4.9 0 0 1 0-9.8zM12 3.9a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z",
      evenOdd: true,
      fill: "icon",
    },
    {
      d: "M8.6 12.9L11.3 17.2V22H3.5A1.5 1.5 0 0 1 2 20.5V19.5C2 16 4.7 13.4 8.6 12.9zM15.4 12.9L12.7 17.2V22h7.8a1.5 1.5 0 0 0 1.5-1.5v-1c0-3.5-2.7-6.1-6.6-6.6z",
      fill: "icon",
    },
  ),
  phone: picture({
    d: "M6.5 2.5h11A1.5 1.5 0 0 1 19 4v16a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V4a1.5 1.5 0 0 1 1.5-1.5zM10 17.5V19h4v-1.5z",
    evenOdd: true,
    fill: "icon",
  }),
  message: picture({
    d: "M4 3.5h16a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-8.5L6.5 21v-4H4a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2z",
    fill: "icon",
  }),
  words: picture({
    d: "M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-6l-4 3.5V18H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2.5 4v2h11V7zm0 4v2h7v-2z",
    evenOdd: true,
    fill: "icon",
  }),
  meet: picture(
    { d: "M3 6a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0Z", fill: "icon" },
    { d: "M14 6a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0Z", fill: "icon" },
    {
      d: "M2 20.5V17a5 5 0 0 1 5-5c2 0 3.2 1.2 4.3 2.8V20.5zM22 20.5V17a5 5 0 0 0-5-5c-2 0-3.2 1.2-4.3 2.8V20.5z",
      fill: "icon",
    },
  ),
  open: picture(
    { d: "M8.2 5.8a3.8 3.8 0 1 0 7.6 0a3.8 3.8 0 1 0 -7.6 0Z", fill: "icon" },
    {
      d: "M11.5 22.5L2.2 4.8A0.80.8 0 0 1 3 3.6C7.5 3.8 10.8 7 11.5 12.5zM12.5 22.5l9.3-17.7a0.80.8 0 0 0-0.8-1.2c-4.50.2-7.8 3.4-8.5 8.9z",
      fill: "icon",
    },
  ),
  time: picture({
    d: "M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zM10.9 7v5.6l4.2 2.6 1.1-1.8-3.1-1.9V7z",
    evenOdd: true,
    fill: "icon",
  }),
  server: picture({
    d: "M4 4h16a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 20 11H4a1.5 1.5 0 0 1-1.5-1.5v-4A1.5 1.5 0 0 1 4 4zm3 2.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM4 13h16a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-4A1.5 1.5 0 0 1 4 13zm3 2.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z",
    evenOdd: true,
    fill: "icon",
  }),
  cash: picture({
    d: "M3.5 5h17A1.5 1.5 0 0 1 22 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 17.5v-11A1.5 1.5 0 0 1 3.5 5zM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z",
    evenOdd: true,
    fill: "icon",
  }),
  price: picture({
    d: "M4.5 2.500h7a2 2 0 0 1 1.400.600l8 8a2 2 0 0 1 0 2.800l-7 7a2 2 0 0 1-2.800 0l-8-8a2 2 0 0 1-.600-1.400v-7a2 2 0 0 1 2-2zM7.500 5.900a1.600 1.600 0 1 0 0 3.200 1.600 1.600 0 0 0 0-3.200z",
    evenOdd: true,
    fill: "icon",
  }),
  back: picture({ d: "M20 12H4.5M11 5l-7 7 7 7", width: 2.2, stroke: "icon" }),
  reply: picture({ d: "M9.500 5.500L4 11l5.500 5.500M4 11h9.500a6 6 0 0 1 6 6v1.500", width: 2.2, stroke: "icon" }),
  leave: picture({ d: "M12 4H4.5v16H12M9.5 12H20M15.5 7l5 5-5 5", width: 2.2, stroke: "icon" }),
  next: picture({ d: "M9 5.5l6.5 6.5L9 18.5", width: 2.2, stroke: "icon" }),
  close: picture({
    d: "M5.5 5.5l13 13M18.5 5.5l-13 13",
    width: 2.2,
    stroke: "icon",
  }),
  check: picture({ d: "M4.5 12.5l5 5L19.5 7", width: 2.8, stroke: "icon" }),
  more: picture(
    { d: "M3 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z", fill: "icon" },
    { d: "M10 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z", fill: "icon" },
    { d: "M17 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z", fill: "icon" },
  ),
  star: picture({
    d: "M12 3l2.7 5.9 6.40.7-4.8 4.3 1.4 6.3L12 17l-5.7 3.2 1.4-6.3L2.9 9.6l6.4-0.7z",
    width: 2,
    stroke: "icon",
  }),
  edit: picture({
    d: "M14.5 5l4.5 4.5L8.5 20H4v-4.5zM16 3.5l1.2-1.2a1.5 1.5 0 0 1 2.1 0l2.4 2.4a1.5 1.5 0 0 1 0 2.1L20.5 8z",
    fill: "icon",
  }),
  send: picture({
    d: "M3 4.3A1 1 0 0 1 4.4 3.4L21 11.2H7.5zM7.5 12.8H21L4.4 20.6A1 1 0 0 1 3 19.7z",
    fill: "icon",
  }),
  camera: picture({
    d: "M9 4h6l1.5 2.5h3A2 2 0 0 1 21.5 8.5v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h3zm3 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
    evenOdd: true,
    fill: "icon",
  }),
  qr: picture(
    {
      d: "M4 3h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm1.2 2.2v3.6h3.6V5.2zM14 3h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm1.2 2.2v3.6h3.6V5.2zM4 13h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1zm1.2 2.2v3.6h3.6v-3.6z",
      evenOdd: true,
      fill: "icon",
    },
    {
      d: "M13 13h3.3v3.3H13zM17.7 17.7H21V21h-3.3zM17.7 13H21v3.3h-3.3zM13 17.7h3.3V21H13z",
      fill: "icon",
    },
  ),
  nodes: picture(
    { d: "M8.6 5.2a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0 -6.8 0Z", fill: "icon" },
    { d: "M1.6 17.8a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0 -6.8 0Z", fill: "icon" },
    { d: "M15.6 17.8a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0 -6.8 0Z", fill: "icon" },
    {
      d: "M9.8 9.6L7.5 13.4M14.2 9.6l2.3 3.8M10 17.8h4",
      width: 2.2,
      stroke: "icon",
    },
  ),
  key: picture({
    d: "M8 2.5A5.5 5.5 0 0 1 13.3 9.4L21.5 17.6V21.5H17.2V19H14.7V16.5L10.7 12.8A5.5 5.5 0 1 1 8 2.5zM7 5.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z",
    evenOdd: true,
    fill: "icon",
  }),
  bell: picture(
    {
      d: "M12 2.5a6.5 6.5 0 0 1 6.5 6.5v4.5l2 3H3.5l2-3V9A6.5 6.5 0 0 1 12 2.5z",
      fill: "icon",
    },
    { d: "M8.7 18h6.6a3.3 3.3 0 0 1-6.6 0z", fill: "icon" },
  ),
  alert: picture({
    d: "M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zM10.8 6.5v7h2.4v-7zM12 15a1.4 1.4 0 1 0 0 2.8A1.4 1.4 0 0 0 12 15z",
    evenOdd: true,
    fill: "icon",
  }),
  offline: picture(
    {
      d: "M7 7.3A6 6 0 0 1 17.6 9.8 4.7 4.7 0 0 1 20.3 17.5L10.8 8zM5 9.3A5.3 5.3 0 0 0 7 19h9.5z",
      fill: "icon",
    },
    { d: "M4 3.5L20.5 20.5", width: 2.2, stroke: "icon" },
  ),
  retry: picture({
    d: "M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.8 3v4.5h-4.5",
    width: 2.2,
    stroke: "icon",
  }),
  half: picture(
    { d: "M12 2.5v19a9.5 9.5 0 0 1 0-19z", fill: "icon" },
    { d: "M13.4 3.6a8.4 8.4 0 0 1 0 16.8", width: 2.2, stroke: "icon" },
  ),
  help: picture({
    d: "M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-6l-4 3.5V18H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm4.5 5h2.2c0-0.90.5-1.3 1.3-1.3s1.30.4 1.3 1c0 1.4-2.4 1.4-2.4 3.6h2.2c0-1.4 2.4-1.6 2.4-3.7C15.5 5.9 14.1 4.8 12 4.8S8.5 6 8.5 8zM12 12.3a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z",
    evenOdd: true,
    fill: "icon",
  }),
  trash: picture(
    { d: "M9 2.5h6l1 2h4.5V7h-17V4.5H8z", fill: "icon" },
    {
      d: "M5 8.5h14l-1 11.6a1.5 1.5 0 0 1-1.5 1.4h-9A1.5 1.5 0 0 1 6 20.1zM9 11l0.4 8h1.7l-0.3-8zm6 0h-1.8l-0.3 8h1.7z",
      evenOdd: true,
      fill: "icon",
    },
  ),
  doc: picture(
    {
      d: "M5.5 2H13v6.5h6.5v12A1.5 1.5 0 0 1 18 22H5.5A1.5 1.5 0 0 1 4 20.5v-17A1.5 1.5 0 0 1 5.5 2zM7.5 12v2h8.5v-2zm0 4v2h6v-2z",
      evenOdd: true,
      fill: "icon",
    },
    { d: "M14.5 2.3L19.2 7h-4.7z", fill: "icon" },
  ),
};

export type IconName = keyof typeof icons;
