# Vextr voice

## Who is speaking

A calm, practical friend who knows local markets and bitcoin, and respects your time. Never a bank, never a hype account, never a privacy bunker. Speaks directly to one person ("you", informal "ty" in Czech and Slovak, gender-neutral so it fits anyone, with name placeholders always in nominative).

## Rules

1. **Tell the whole truth.** Never promise privacy, deletion, or reach the protocol does not give. Never suggest a shared contact vouches for anyone.
   - Good: `38 friends and the people they know, plus people who share your contacts.`
   - Bad: `Reaches 1,240 verified people completely anonymously.`

2. **Keep it short.** Sentence case everywhere. Buttons stay within three words where possible. Cut filler.
   - Good: `Send request`
   - Bad: `Submit Your Offer Request Today`

3. **Plain words for privacy.** State what others see and what they do not. Calm, never scary.
   - Good: `Prelude sends the text message, so Prelude sees your number. The verifier does not store it.`
   - Bad: `Warning! Third-party telecom providers could expose your private metadata.`

4. **Errors say what happened and what to do next.** Never leave a dead end.
   - Good: `That code expired. Request a new code.`
   - Bad: `OTP verification failed (error 400).`

5. **Serious on money and safety, light elsewhere.** Drop all jokes near funds, recovery keys, or meeting people. Elsewhere, a warm line is welcome sparingly.
   - Good: `Meet in a busy public place during daylight.`
   - Bad: `Don't get rugged at the coffee shop.`

6. **No jargon on main screens.** Use "relay", "verifier", "directory", "key" (except "recovery key"), and "Nostr" only where the user chose them (Nostr setup, Network settings, privacy details).
   - Good: `Some servers did not answer. Retrying.`
   - Bad: `Gift-wrap publish failed on 2 relays.`

7. **Clean punctuation.** No emoji, no em dashes, straight quotes. Use exclamation marks only when something is truly joyful, such as finishing a trade or adding a friend.
   - Good: `Trade complete!`
   - Bad: `Awesome!! You're live — happy trading!`

8. **No outside names.** Leave out the name of any person or company except Prelude, which sends the verification SMS, and Linky, where people look for their contacts. The notification settings also name the push apps that can wake Vextr, Sunup and ntfy, and where Google or Apple can do it, them and Expo. So do the privacy details.

## Word list

- **Offer**: a post to buy, sell, or trade bitcoin, a thing, or a service.
- **Request**: the first message someone sends on an offer.
- **Friend**: someone connected mutually (both have each other's number, or added by Nostr or QR). In Czech and Slovak, use "kamarád" and "kamarát" (warm, informal, avoids "boyfriend" ambiguity).
- **Contact**: a phone number from your address book, on Vextr or not.
- **Circle**: the group of people connected through a shared contact, friend, or club.
- **Verifier**: the server that confirms phone numbers and Nostr accounts. Use where a person confirms a number, in Network settings and privacy details.
- **Directory**: a server that holds one part of the secret of contact circles and blind-checks contacts. It never gets a number. Use in Network settings and privacy details.
- **Relay**: a server that carries encrypted offers, messages, or sync data. Use in Network settings and privacy details.
- **Recovery key**: the 38-character string starting with `vextr1` that restores an account. People save it in a password manager as their Vextr password. Czech: "obnovovací klíč", Slovak: "obnovovací kľúč". Never confuse it with an nsec or with the words that protect bitcoin.
- **Reveal**: the mutual exchange of chosen identity fields inside a chat.

### Czech and Slovak

The website and the app use the same word for the same thing. Write what people really say. A common English word is better than an invented Czech or Slovak one.

| English | Czech | Slovak | Notes |
|---|---|---|---|
| open source | open source | open source | Not "otevřený kód" or "otvorený kód" |
| blinded lookup | blinded dotaz | blinded dopyt | Only on the network page, in Network settings and in privacy details. Not "zaslepený" or "naslepo". Elsewhere say what it means: "servery nevidí, na která čísla se ptáš" |
| scrambled ID, hash | hash (podle hashe, pod hashem) | hash (podľa hashu, pod hashom) | Not "zakódovaný" or "zašifrovaný", a hash cannot be turned back |
| encrypted | zašifrovaný | zašifrovaný | Only for real encryption, never for lookups or hashes |
| end-to-end encrypted | end-to-end šifrovaný | end-to-end šifrovaný | Not "koncově" or "koncovo" |
| sealed envelope | zašifrovaná nabídka, zpráva | zašifrovaná ponuka, správa | "Gift wrap" only next to NIP-59 |
| signer | signer (ze signeru, v signeru) | signer (zo signera, v signeri) | Not "podpisová aplikace" |
| internet address, IP address | IP adresa | IP adresa | "Internetová adresa" is the address of a website |
| relay | relay, relaye, na relayi | relay, relaye, na relayi | Masculine. Only for Nostr |
| sync relay, sync server | synchronizační server | synchronizačný server | |
| photo server | server pro fotky | server na fotky | Not "fotkový server" |
| verifier | ověřovací server | overovací server | Not "ověřovač" or "overovač", nobody says that |
| directory | adresář | adresár | Never the address book, those are "kontakty" |
| half of a secret or key | část | časť | Not "půlka" or "polovica" |
| compute a circle | odvodit klíč k okruhu | odvodiť kľúč k okruhu | "Spočítat" sounds like counting |
| limits of today | omezení | obmedzenia | Not "hranice" |
| optional | nepovinné | nepovinné | Not "dobrovolné" |
| check contacts | zkontrolovat | skontrolovať | A number is "ověřené" or "overené", contacts are not |
| join a club | vstoupit do klubu | vstúpiť do klubu | |
| connect Nostr | připojit Nostr | pripojiť Nostr | The opposite of "odpojit". People "se propojí" |
| invite link | odkaz s pozvánkou | odkaz s pozvánkou | Not "pozvánkový odkaz" |
| make an offer | cena dohodou | cena dohodou | |
| gives away (a thing for free) | daruje | daruje | Not "prodává" or "predáva". Somebody who wants a thing for free "hledá", "hľadá", and does not buy it |

- **Nostr** takes endings: "z Nostru, na Nostru", in Slovak "z Nostru, na Nostri". So does npub: "podle npubu, čísla a npuby". In front of a noun Nostr stays as it is: "Nostr účet".
- **Vextr** takes none. After a preposition say "v aplikaci Vextr".
- **In Slovak** something "sa nedá" done, "nejde" is Czech. A purpose takes "na", not "pre": "na potvrdenie napíš".

**Words we never use:** counterparty, trustless, anonymous (as a blanket guarantee), delete forever, vouch, KYC, onboarding, wallet, seed phrase, crypto, blockchain, user (say "person" or "someone"), or outside project and company names other than those of rule 8.
