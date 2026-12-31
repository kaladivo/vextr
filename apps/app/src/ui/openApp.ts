/** For links to another app, such as `sms:`. In a new window a phone without that app would show an empty page. */
export const openApp = async (link: string) => location.assign(link);
