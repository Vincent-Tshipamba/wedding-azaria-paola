import type { AbstractIntlMessages } from "next-intl";

/** Only some namespaces of the messages, for a NextIntlClientProvider. Everything given to the provider is sent to the
 *  browser: the couple's texts (bios, story, places…) must not reach visitors who aren't invited. */
export function pickMessages(messages: AbstractIntlMessages, namespaces: string[]): AbstractIntlMessages {
    return Object.fromEntries(namespaces.filter((n) => n in messages).map((n) => [n, messages[n]]));
}
