import type { Copy } from "./en";

export const sk: Copy = {
  nav: {
    market: "Trh",
    chats: "Chaty",
    people: "Ľudia",
    account: "Účet",
    a11y: {
      marketTab: "Záložka Trh",
      chatsTab: "Záložka Chaty",
      peopleTab: "Záložka Ľudia",
      openAccount: "Otvoriť účet",
    },
  },

  common: {
    actions: {
      back: "Späť",
      close: "Zavrieť",
      cancel: "Zrušiť",
      done: "Hotovo",
      save: "Uložiť",
      edit: "Upraviť",
      delete: "Zmazať",
      retry: "Skúsiť znova",
      continue: "Pokračovať",
      skip: "Preskočiť",
      search: "Hľadať",
      clear: "Vymazať",
      share: "Zdieľať",
      copy: "Kopírovať",
      copied: "Skopírované",
      confirm: "Potvrdiť",
      yes: "Áno",
      no: "Nie",
      learnMore: "Zistiť viac",
      openSettings: "Otvoriť nastavenia",
    },
    a11y: {
      back: "Ísť späť",
      close: "Zavrieť obrazovku",
      search: "Hľadať",
      clearSearch: "Vymazať hľadanie",
      filters: "Otvoriť filtre",
      moreOptions: "Ďalšie možnosti",
      saveOffer: "Uložiť ponuku",
      unsaveOffer: "Odobrať z uložených",
      addPhoto: "Pridať fotku",
      removePhoto: "Odobrať fotku",
      sendMessage: "Poslať správu",
      attachPhoto: "Priložiť fotku",
      reply: "Odpovedať na správu",
      copy: "Skopírovať do schránky",
      share: "Zdieľať",
      scanQr: "Naskenovať QR kód",
      showQr: "Ukázať QR kód",
      dismiss: "Skryť",
      editField: "Upraviť pole {field}",
      skipToContent: "Preskočiť na obsah",
      previousPhoto: "Predchádzajúca fotka",
      nextPhoto: "Ďalšia fotka",
      newestMessage: "Prejsť na najnovšiu správu",
    },
    place: {
      notFound: "Také miesto sme nenašli.",
    },
    connection: {
      hasYourNumber: "Má tvoje číslo",
      sharedContact: "Obaja máte v kontaktoch: {name}",
      friendOfFriend: "Spoločný kamarát: {name}",
      directFriend: "Tvoj kamarát",
      club: "Spoločný klub: {club}",
      requestDirectFriend: "Niekto z tvojich kamarátov",
      requestSharedContact: "{name}, alebo niekto, kto má tento kontakt",
      requestFriendOfFriend: "{name}, alebo niekto z kamarátov tohto kontaktu",
      requestClub: "Spoločný klub: {club}",
      requestUnproven: "Má prístup k ponuke",
      nobodyVouches:
        "Ukazuje to len, kadiaľ sa k tebe ponuka dostala. Nikto sa za tohto človeka nezaručuje.",
      more: {
        one: "+{count} ďalšie",
        few: "+{count} ďalšie",
        many: "+{count} ďalšieho",
        other: "+{count} ďalších",
      },
    },
    age: {
      today: "Dnes",
      thisWeek: "Tento týždeň",
      lastWeek: "Minulý týždeň",
      weeksAgo: {
        one: "Pred {count} týždňom",
        few: "Pred {count} týždňami",
        many: "Pred {count} týždňa",
        other: "Pred {count} týždňami",
      },
      older: "Skôr",
    },
    payment: {
      cash: "Hotovosť",
      bankTransfer: "Prevod",
      lightning: "Lightning",
      onChain: "On-chain",
      other: "Iné",
    },
    offerType: {
      bitcoin: "Bitcoin",
      thing: "Vec",
      service: "Služba",
    },
    delivery: {
      inPerson: "Osobne",
      remote: "Na diaľku",
      both: "Osobne aj na diaľku",
    },
    side: {
      sells: "Predáva",
      buys: "Kupuje",
      offers: "Ponúka",
      needs: "Hľadá",
    },
  },

  start: {
    welcome: {
      title: "Vextr",
      headline: "Cez niekoho sa tu poznáte",
      promise:
        "Obchoduj s bitcoinom, vecami a službami medzi kamarátmi a ľuďmi, ktorých poznajú.",
      note: "Žiadna registrácia, nepotrebuješ ani telefónne číslo. Vextr si všetko pripraví sám v tvojom zariadení.",
      lookAround: "Rozhliadnuť sa",
      haveAccount: "Už mám účet",
    },
    restore: {
      title: "Obnoviť účet",
      body: "Napíš alebo vlož svojich 12 obnovovacích slov v správnom poradí, oddelených medzerou.",
      label: "Obnovovacia fráza",
      placeholder: "dvanásť slov oddelených medzerou",
      helper: "Kým sa nenačítajú tvoje uložené dáta, nič sa nikam neposiela.",
      paste: "Vložiť",
      submit: "Obnoviť",
      errors: {
        wrongCount: {
          one: "Zadaj všetkých 12 slov. Zatiaľ máš {count} slovo.",
          few: "Zadaj všetkých 12 slov. Zatiaľ máš {count} slová.",
          many: "Zadaj všetkých 12 slov. Zatiaľ máš {count} slova.",
          other: "Zadaj všetkých 12 slov. Zatiaľ máš {count} slov.",
        },
        wrongWords:
          "Tieto slová netvoria platnú obnovovaciu frázu. Skontroluj preklepy a poradie, potom to skús znova.",
        wordNotInList:
          "Slovo \"{word}\" nie je v zozname obnovovacích slov. Skontroluj pravopis a skús to znova.",
      },
    },
    loading: {
      title: "Načítavame tvoje dáta",
      body: "Hľadáme na synchronizačných serveroch tvojich kamarátov, ponuky a chaty. Zatiaľ sa nič neposiela.",
      found: {
        title: "Vitaj späť!",
        body: "Tvoje synchronizované dáta sú späť v tomto zariadení.",
        friends: {
          one: "{count} kamarát",
          few: "{count} kamaráti",
          many: "{count} kamaráta",
          other: "{count} kamarátov",
        },
        offers: {
          one: "{count} ponuka",
          few: "{count} ponuky",
          many: "{count} ponuky",
          other: "{count} ponúk",
        },
        chats: {
          one: "{count} chat",
          few: "{count} chaty",
          many: "{count} chatu",
          other: "{count} chatov",
        },
        openMarket: "Otvoriť trh",
      },
      nothingFound: {
        title: "Zatiaľ nič nenájdené",
        body: "Synchronizačné servery zatiaľ pre tieto slová nič nevrátili. Ak Vextr používaš aj inde, skús ešte chvíľu počkať. Ak začneš načisto, staré ponuky, chaty, kluby, blokácie a vyradené kontakty sa neobnovia a staré ponuky môžu ostať viditeľné až 14 dní bez odpovede.",
        keepWaiting: "Počkať dlhšie",
        startFresh: "Začať načisto",
      },
      reviewContacts: {
        title: "Najprv prejdi kontakty",
        body: "Tvoj predchádzajúci zoznam blokovaných ľudí sa nepodarilo obnoviť. Skôr než čokoľvek pošleme, vyber si, s kým sa chceš prepojiť.",
        button: "Prejsť kontakty",
      },
      error: {
        title: "Nepodarilo sa spojiť so servermi",
        body: "Skontroluj pripojenie na internet a skús to znova. Nič sa zatiaľ neodoslalo.",
        retry: "Skúsiť znova",
      },
    },
  },

  bringPeople: {
    choose: {
      title: "Pridať ľudí",
      subtitle:
        "Vyber si ľubovoľný spôsob prepojenia. Telefónne číslo je dobrovoľné a slúži len na hľadanie cez uložené kontakty.",
      skip: "Teraz nie",
      phone: {
        title: "Telefónne číslo",
        needs: "Dobrovoľné. Použije tvoje číslo a jeden SMS kód.",
        gives: "Nájde tvojich známych na Vextr a prepojí ťa cez uložené kontakty",
      },
      nostr: {
        title: "Nostr",
        needs: "Potrebuje podpisovaciu aplikáciu, rozšírenie v prehliadači alebo kľúč",
        gives: "Umožní vybrať ľudí, ktorých už sleduješ",
      },
      qr: {
        title: "QR kód",
        needs: "Bez telefónneho čísla a bez účtu",
        gives: "Pridáš si kamarátov osobne alebo cez odkaz",
      },
    },
    phone: {
      title: "Potvrdiť telefónne číslo",
      whoSees: "Kto uvidí tvoje číslo",
      privacyNotice:
        "Prelude pošle jeden overovací SMS kód pre overovač, takže tvoje telefónne číslo vidí a nestanovuje pevnú dobu, kedy ho zmaže.",
      directoryNotice:
        "Overovač tvoje číslo pri kontrole vidí a neukladá ho, drží si len zakódované počítadlo pre limity. Dokáže zistiť, ktoré čísla používajú Vextr, a bez toho, aby videl dopytované kontakty, odpovedá, ktoré z nich Vextr používajú. Oba adresáre tvoje číslo nikdy nedostanú.",
      countryLabel: "Krajina",
      countryHelper: "Zatiaľ funguje pre Česko a Slovensko.",
      countries: {
        cz: "Česko (+420)",
        sk: "Slovensko (+421)",
      },
      numberLabel: "Telefónne číslo",
      numberPlaceholder: "905 123 456",
      submit: "Poslať kód",
      confirmSend: {
        title: "Poslať kód na {number}?",
        body: "Skôr než SMS odošleme, skontroluj prosím číslo.",
        confirm: "Poslať kód",
        edit: "Upraviť číslo",
      },
      errors: {
        invalidNumber:
          "Toto nevyzerá ako platné telefónne číslo. Skontroluj číslice a skús to znova.",
        countryNotSupported:
          "Overenie čísla zatiaľ funguje len pre Česko a Slovensko. Kamarátov však môžeš pridať cez QR kód alebo Nostr.",
      },
    },
    smsCode: {
      title: "Zadaj kód",
      body: "Na číslo {number} sme poslali 6-miestny kód.",
      label: "6-miestny kód",
      placeholder: "000000",
      submit: "Overiť",
      resendIn: "Poslať znova o {seconds} s",
      resendInMinutes: "Poslať znova o {minutes} min",
      resend: "Poslať nový kód",
      changeNumber: "Zmeniť číslo",
      errors: {
        wrongCode: "Kód nesedí. Pozri sa do SMS a skús to znova.",
        tooManyTries:
          "Pre tento kód bolo priveľa chybných pokusov. Nechaj si poslať nový kód.",
        expired: "Platnosť kódu vypršala. Nechaj si poslať nový kód.",
        smsUnavailable:
          "Posielanie SMS teraz nefunguje. Počkaj pár minút a skús to znova, alebo pridaj kamarátov cez QR kód.",
        tooManyCodes:
          "Na toto číslo sa poslalo priveľa kódov, možno o ne žiada niekto iný. Chvíľu počkaj, alebo pridaj kamarátov cez QR kód.",
        dailyLimit:
          "Denný limit SMS správ bol vyčerpaný. Skús to zajtra, alebo pridaj kamarátov cez QR kód.",
        countryNotSupported:
          "Túto krajinu zatiaľ nepodporujeme. Funguje len Česko a Slovensko.",
        network:
          "Kód sa nepodarilo overiť pre problém s pripojením. Skontroluj internet a skús to znova.",
      },
    },
    contacts: {
      explainer: {
        title: "Nájdi ľudí, ktorých poznáš",
        body: "Vextr overí, ktoré uložené čísla používajú Vextr, a prepojí ťa cez spoločné kontakty. Mená ostávajú len v tvojom zariadení a čísla sa pred overením zaslepia.",
        allow: "Povoliť kontakty",
        skip: "Preskočiť",
      },
      picker: {
        title: "Vyber kontakty",
        subtitle:
          "Predvolene sú vybraní všetci. Koho chceš vynechať, toho vypni. Voľby si pamätáme.",
        searchPlaceholder: "Hľadať v kontaktoch",
        selectedCount: {
          one: "Vybraný {count} kontakt",
          few: "Vybrané {count} kontakty",
          many: "Vybraných {count} kontaktu",
          other: "Vybraných {count} kontaktov",
        },
        selectAll: "Vybrať všetko",
        clearAll: "Zrušiť výber",
        leftOut: "Vynechané",
        includeA11y: "Zahrnúť kontakt {name}",
        submit: "Pokračovať",
      },
      denied: {
        title: "Prístup ku kontaktom je vypnutý",
        body: "Bez oprávnenia Vextr tvoj adresár neuvidí. Môžeš ho zapnúť v nastaveniach zariadenia, alebo pridať kamarátov cez QR kód.",
        openSettings: "Otvoriť nastavenia",
        useQr: "Použiť QR kód",
      },
      limited: {
        title: "Obmedzený prístup ku kontaktom",
        body: "Vextr vidí len vybrané kontakty. Kedykoľvek môžeš v nastaveniach zariadenia pridať ďalšie.",
        manage: "Upraviť prístup",
      },
      noneFound: {
        title: "Žiadne telefónne čísla",
        body: "V tvojich kontaktoch sme nenašli žiadne použiteľné telefónne číslo. Pridaj čísla do telefónu, alebo sa prepoj cez QR kód.",
        useQr: "Použiť QR kód",
        retry: "Skúsiť znova",
      },
      web: {
        title: "Pridať kontakty",
        body: "Nahraj súbor .vcf exportovaný z telefónu, alebo telefónne čísla napíš nižšie.",
        bodySideBySide:
          "Vyber súbor .vcf s kontaktmi z telefónu, alebo napíš telefónne čísla.",
        dropTitle: "Pretiahni sem súbor .vcf",
        staysLocal: "Súbor sa prečíta len v tomto počítači a nikam sa nenahráva.",
        howToExport: "Ako exportovať kontakty",
        howIphone:
          "Otvor Kontakty, ťukni na Zoznamy, podrž zoznam a vyber Exportovať.",
        howAndroid:
          "Otvor Kontakty, ťukni na Usporiadať a potom na Exportovať do súboru.",
        howMove:
          "Potom súbor presuň do tohto počítača. Obsahuje všetky tvoje kontakty, takže zbytočné kópie zmaž.",
        pickFile: "Vybrať súbor .vcf",
        manualHeading: "Napísať čísla",
        manualLabel: "Telefónne čísla",
        manualPlaceholder: "+421 905 123 456",
        manualHelper:
          "Jedno číslo na riadok. Za čiarku môžeš pridať popisok, napríklad +421 905 123 456, Cykloservis.",
        submit: "Pokračovať",
        invalidFile:
          "Súbor sa nepodarilo načítať. Exportuj bežný súbor .vcf s kontaktmi a skús to znova.",
        invalidNumbers:
          "Skontroluj formát týchto čísel a skús to znova: {numbers}.",
      },
    },
    lookup: {
      title: "Overujeme kontakty",
      progress: "Skontrolovaných {done} z {total}",
      backgroundBody:
        "Všetko beží na pozadí. Zatiaľ sa môžeš pokojne rozhliadnuť po trhu.",
      backgroundButton: "Nechať na pozadí",
      directoryWaiting: {
        title: "Čakáme na servery",
        body: "Aby bol výsledok úplný, musí odpovedať overovač aj oba adresáre.",
        retry: "Skúsiť znova",
      },
      quotaReached: {
        title: "Limit vyhľadávania vyčerpaný",
        body: "Tvoj aktuálny limit na overenie kontaktov je vyčerpaný. Každý týždeň pribudne ďalší a už overené kontakty ostávajú uložené.",
        tooManyNew:
          "Dnes pribudlo priveľa nových čísel. Vyhľadávanie bude samo pokračovať a už overené kontakty ostávajú uložené.",
        moreAt: "Ďalšie od {when}",
        continue: "Pokračovať",
      },
      newCodeNeeded:
        "Overovač potrebuje nový kód z SMS, kým vyhľadávanie prebehne. Už overené kontakty ostávajú uložené.",
    },
    result: {
      title: "Kontakty sú hotové",
      foundOnVextr: {
        one: "{count} známy už používa Vextr",
        few: "{count} známi už používajú Vextr",
        many: "{count} známeho už používa Vextr",
        other: "{count} známych už používa Vextr",
      },
      friendsNote: "Kamaráti ste, až keď majú uložené aj tvoje číslo.",
      connectingNumbers: {
        one: "{count} uložené číslo ťa teraz prepája s ľuďmi, ktorí ho majú tiež",
        few: "{count} uložené čísla ťa teraz prepájajú s ľuďmi, ktorí ich majú tiež",
        many: "{count} uloženého čísla ťa teraz prepája s ľuďmi, ktorí ho majú tiež",
        other: "{count} uložených čísel ťa teraz prepája s ľuďmi, ktorí ich majú tiež",
      },
      noneOnVextr:
        "Zatiaľ žiadny z tvojich kontaktov nepoužíva Vextr. Uložené čísla ťa však už teraz prepájajú s ľuďmi, ktorí ich majú v telefóne tiež.",
      openMarket: "Otvoriť trh",
      inviteFriends: "Pozvať kamarátov",
    },
    nostr: {
      title: "Prepojiť Nostr",
      body: "Tvoj npub sa neukazuje na ponukách ani v chatoch, kým ho neodhalíš.",
      privacyNote:
        "Overovač tvoj npub vidí pri kontrole a ktokoľvek už tvoj npub pozná, môže zistiť, že používa Vextr. Oba adresáre tvoj npub nikdy nedostanú.",
      skip: "Preskočiť",
      signer: {
        title: "Podpisovacia aplikácia",
        body: "Potvrď prepojenie v podpisovacej aplikácii cez odkaz alebo QR kód. Tvoj kľúč do Vextr vôbec nevstúpi.",
        openSigner: "Otvoriť signer",
        showQr: "Ukázať QR kód",
        pasteLink: "Vložiť odkaz z podpisovacej aplikácie",
        linkLabel: "Odkaz z podpisovacej aplikácie",
        connect: "Pripojiť",
        wrongLink:
          "Toto nie je odkaz z podpisovacej aplikácie. Začína na bunker://.",
        unsupported:
          "Tejto podpisovacej aplikácii chýba niečo, čo Vextr potrebuje. Skús inú.",
        waiting: "Čakáme na potvrdenie v podpisovacej aplikácii...",
      },
      extension: {
        title: "Rozšírenie prehliadača",
        body: "Prihlás sa cez Nostr rozšírenie nainštalované v tomto prehliadači.",
        useExtension: "Použiť rozšírenie",
        waiting: "Čakáme na potvrdenie v rozšírení prehliadača...",
        missing:
          "V prehliadači sme nenašli žiadne Nostr rozšírenie. Nainštaluj ho, alebo použi podpisovaciu aplikáciu.",
      },
      key: {
        title: "Vložiť kľúč",
        warning:
          "Vložením nsec dáš tomuto zariadeniu plný prístup k tejto Nostr identite. Ak máš podpisovaciu aplikáciu, radšej použi ju.",
        label: "Súkromný kľúč (nsec)",
        placeholder: "nsec1...",
        show: "Ukázať kľúč",
        hide: "Skryť kľúč",
        connect: "Pripojiť kľúč",
        invalidKey:
          "Toto nie je platný nsec kľúč. Skontroluj, či máš skopírovaný celý kľúč začínajúci na nsec1.",
      },
      follows: {
        title: "Vyber zo sledovaných",
        subtitle: "Kamarátmi v aplikácii Vextr sa stanú len ľudia, ktorých tu vyberieš.",
        mutualNote: "Kamaráti ste, až keď si vyberú aj teba.",
        loading: "Načítavame ľudí, ktorých sleduješ...",
        empty: "Pri tomto Nostr účte sme nenašli žiadnych sledovaných ľudí.",
        noneOnVextr: "Nikto z nich zatiaľ nepoužíva Vextr.",
        searchPlaceholder: "Hľadať v sledovaných",
        selectedCount: {
          one: "Vybraný {count} človek",
          few: "Vybraní {count} ľudia",
          many: "Vybraných {count} človeka",
          other: "Vybraných {count} ľudí",
        },
        addSelected: "Pridať vybraných",
      },
      directorySilent:
        "Overovač neodpovedal, takže sa nič nezmenilo. Skús to znova.",
      error:
        "Nepodarilo sa prepojiť Nostr. Skontroluj podpisovaciu aplikáciu a skús to znova.",
    },
    qr: {
      title: "Pridať cez QR kód",
      subtitle: "Prepoj sa napriamo, bez telefónneho čísla.",
      tabs: {
        myCode: "Môj kód",
        scan: "Skenovať",
        link: "Odkaz",
      },
      nicknameLabel: "Tvoja prezývka",
      nicknamePlaceholder: "Ako ťa kamarát pozná",
      nicknameHelper: "Pošle sa len tomu, kto tento kód naskenuje.",
      expiryNote: "Platí raz a vyprší za 15 minút.",
      friendScans: "Druhá strana na kód namieri telefón.",
      scanWithCamera: "Naskenovať kód touto kamerou",
      orSendLink: "Alebo pošli tento odkaz",
      haveLink: "Mám pozvánkový odkaz",
      noCamera: "Tento prehliadač nemá k dispozícii kameru. Vlož namiesto toho odkaz.",
      newCode: "Nový kód",
      addAnother: "Pridať ďalšie",
      alreadyFriends: "Už ste kamaráti.",
      shareLink: "Zdieľať odkaz",
      copyLink: "Kopírovať odkaz",
      scanPrompt: "Namier kameru na QR kód kamaráta alebo klubu.",
      cameraDenied:
        "Prístup ku kamere je vypnutý. Povoľ ho v nastaveniach zariadenia, alebo vlož kamarátov odkaz.",
      pasteLinkLabel: "Vložiť odkaz od kamaráta",
      pasteLinkPlaceholder: "vextr://...",
      pasteSubmit: "Pokračovať",
      confirm: {
        title: "Pridať kontakt {name} medzi kamarátov?",
        yourNicknameLabel: "Tvoja prezývka pre druhú stranu",
        yourNicknamePlaceholder: "Ako ťa pozná",
        nicknameHelper: "Tvoju prezývku dostane len ten, koho pridávaš.",
        addButton: "Pridať kamaráta",
      },
      success: {
        title: "Kamarát pridaný!",
        body: "Kontakt {name} je teraz medzi tvojimi kamarátmi.",
      },
      errors: {
        invalidCode:
          "Toto nie je kamarátsky kód z aplikácie Vextr. Popros o nový.",
        expiredCode:
          "Platnosť kódu po 15 minútach vypršala. Popros kamaráta o nový kód.",
        ownCode: "Toto je tvoj vlastný kód. Naskenuj kód niekoho iného.",
        blocked:
          "Tento kontakt máš zablokovaný. Najprv ho odblokuj v záložke Ľudia.",
      },
    },
    clubConfirm: {
      title: "Pridať sa do klubu {club}?",
      body: "Uvidíš ponuky zdieľané v tomto klube a môžeš doň tiež prispievať. Nikto nevidí zoznam členov, takže k ponukám z klubov pristupuj opatrnejšie než k ponukám od kamarátov.",
      relaysHeading: "Relaye, ktoré klub pridá",
      relaysNote:
        "Vstupom sa aplikácia pripojí k týmto relayom, aby sa v klube dali čítať a pridávať ponuky.",
      join: "Vstúpiť do klubu",
      decline: "Radšej nie",
      errors: {
        invalidLink: "Tento odkaz na klub nie je platný. Popros o nový odkaz.",
        alreadyMember: "V klube {club} už si.",
        expiredLink:
          "Tento odkaz na klub už nefunguje. Popros o novú pozvánku.",
      },
    },
  },

  market: {
    segments: {
      market: "Trh",
      myOffers: "Moje ponuky",
    },
    chips: {
      buyBitcoin: "Kúpiť bitcoin",
      sellBitcoin: "Predať bitcoin",
      buyThings: "Kúpiť veci",
      sellThings: "Predať veci",
      needService: "Hľadám službu",
      offerService: "Ponúkam službu",
    },
    searchPlaceholder: "Hľadať ponuky",
    filtersButton: "Filtre",
    filtersActiveA11y: {
      one: "Filtre, {count} aktívny",
      few: "Filtre, {count} aktívne",
      many: "Filtre, {count} aktívneho",
      other: "Filtre, {count} aktívnych",
    },
    resultCount: {
      one: "{count} ponuka",
      few: "{count} ponuky",
      many: "{count} ponuky",
      other: "{count} ponúk",
    },
    newOffer: "Nová ponuka",
    pick: "Otvor ponuku a uvidíš ju tu",
    pickMyOffer: "Otvor niektorú zo svojich ponúk",
    circleHiddenToast: "Okruh skrytý.",
    hiddenCircles: {
      title: "Skryté okruhy",
      body: "Ponuky, ktoré chodia len cez tieto okruhy, sa na trhu neukazujú.",
      empty: "Žiadny skrytý okruh.",
      show: "Znova ukázať",
    },
    refreshA11y: "Obnoviť ponuky",
    newOffersPill: {
      one: "{count} nová ponuka",
      few: "{count} nové ponuky",
      many: "{count} novej ponuky",
      other: "{count} nových ponúk",
    },
    sections: {
      saved: "Uložené",
      all: "Všetky ponuky",
      active: "Aktívne",
      paused: "Pozastavené",
      ended: "Ukončené",
    },
    card: {
      free: "Zadarmo",
      makeOffer: "Navrhni cenu",
      priceRange: "{min} – {max}",
      upTo: "Do {max}",
      perHour: "{price} za hodinu",
      perDay: "{price} za deň",
      perMonth: "{price} za mesiac",
      overMarket: "{percent} % nad trhom",
      underMarket: "{percent} % pod trhom",
      atMarket: "Trhový kurz",
      saved: "Uložené",
      alreadyTalking: "Už píšete",
      yours: "Tvoja",
      paused: "Pozastavené",
      ended: "Ukončené",
      swipeSave: "Uložiť",
      swipeUnsave: "Odobrať",
      swipeHide: "Skryť",
      hiddenToast: "Ponuka skrytá.",
      undo: "Vrátiť",
    },
    popularCircle: {
      collapsedRow: {
        one: "{count} ďalšia cez kontakt {name}",
        few: "{count} ďalšie cez kontakt {name}",
        many: "{count} ďalšej cez kontakt {name}",
        other: "{count} ďalších cez kontakt {name}",
      },
      collapsedRowCapped: {
        one: "{count} ďalšia cez kontakt {name}. Ďalšie sa dnes nenačítali.",
        few: "{count} ďalšie cez kontakt {name}. Ďalšie sa dnes nenačítali.",
        many: "{count} ďalšej cez kontakt {name}. Ďalšie sa dnes nenačítali.",
        other: "{count} ďalších cez kontakt {name}. Ďalšie sa dnes nenačítali.",
      },
      moreNotLoaded: "Ďalšie ponuky cez toto prepojenie sa dnes nenačítali.",
      ownNumberCapped: "Ďalšie ponuky cez tvoje číslo sa dnes nenačítali.",
      suggestion:
        "Cez tento kontakt chodí veľa ponúk. V záložke Ľudia môžeš kontakt {name} vynechať zo svojich vlastných ponúk.",
      showAll: "Ukázať všetko",
      manageInPeople: "Upraviť kontakt",
    },
    filters: {
      title: "Filtre",
      clearAll: "Vymazať všetko",
      applyCount: {
        one: "Ukázať {count} ponuku",
        few: "Ukázať {count} ponuky",
        many: "Ukázať {count} ponuky",
        other: "Ukázať {count} ponúk",
      },
      applyZero: "Žiadne zodpovedajúce ponuky",
      connection: {
        label: "Prepojenie",
        all: "Všetko",
        friends: "Len kamaráti",
        friendsOfFriends: "Kamaráti kamarátov",
        clubs: "Kluby",
      },
      place: {
        label: "Miesto",
        placeholder: "Mesto alebo oblasť",
        any: "Kdekoľvek",
        distance: "Do {km} km",
      },
      price: {
        label: "Cena",
        min: "Od",
        max: "Do",
        freeOnly: "Len zadarmo",
        any: "Akákoľvek cena",
      },
      payment: {
        label: "Platba",
      },
      delivery: {
        label: "Spôsob",
      },
      language: {
        label: "Jazyk",
        cs: "Čeština",
        sk: "Slovenčina",
        en: "Angličtina",
        other: "Iný",
      },
      club: {
        label: "Klub",
        all: "Všetky kluby",
      },
      sort: {
        label: "Zoradiť",
        newest: "Najnovšie",
        oldest: "Najstaršie",
        priceLow: "Najlacnejšie",
        priceHigh: "Najdrahšie",
        premiumLow: "Najnižšia prirážka",
        closest: "Najbližšie prepojenie",
      },
    },
    empty: {
      noPeople: {
        title: "Pridaj ľudí, nech vidíš ponuky",
        body: "Ponuky chodia od kamarátov, z klubov a od ľudí, ktorých poznajú. Pridaj kontakt cez QR kód alebo odkaz, vstúp do klubu, alebo prepoj kontakty z telefónu.",
        action: "Pridať ľudí",
      },
      noOffers: {
        title: "V tvojom okruhu je ticho",
        body: "Nikto v tvojom okruhu teraz nemá aktívnu ponuku. Začni ako prvý a napíš, čo chceš vymeniť alebo predať.",
        action: "Nová ponuka",
      },
      allFiltered: {
        title: "Filtrom nič nezodpovedá",
        body: "Skús rozšíriť oblasť, cenové rozpätie alebo spôsoby platby.",
        activeHeading: "Zapnuté filtre",
        removeA11y: "Zrušiť filter {filter}",
        action: "Zrušiť filtre",
      },
      offline: {
        title: "Si offline",
        body: "Pripoj sa na internet, aby sme mohli načítať ponuky z tvojho okruhu.",
        action: "Skúsiť znova",
      },
      loadingFirst: {
        title: "Prehľadávame tvoj okruh",
        body: "Hľadáme ponuky od tvojich kamarátov a spoločných kontaktov.",
        action: "Obnoviť",
      },
      myOffers: {
        title: "Zatiaľ bez ponúk",
        body: "Ponúkni bitcoin, bicykel alebo pomoc s niečím, čo vieš. Uvidia to len ľudia, ktorých vyberieš.",
        action: "Nová ponuka",
      },
    },
    setupCard: {
      bringPeople: {
        title: "Pridaj ďalších ľudí",
        body: "Pridaj ľudí cez QR kód alebo odkaz, vstúp do klubu, alebo prepoj kontakty z telefónu, nech máš bohatší trh.",
        action: "Pridať ľudí",
      },
      recoveryPhrase: {
        title: "Zapíš si svojich 12 slov",
        body: "Už tu máš veci, o ktoré nechceš prísť. Bez týchto slov sa k účtu nevrátiš, ak stratíš telefón.",
        action: "Ukázať slová",
      },
      notifications: {
        title: "Zapni si upozornenia",
        body: "Nech vieš, keď niekto odpovie na tvoju ponuku alebo ti napíše.",
        action: "Zapnúť",
      },
      firstOffer: {
        title: "Vystav prvú ponuku",
        body: "Trh ožije, keď niekto rozloží prvý stánok. Zaberie to menej než minútu.",
        action: "Nová ponuka",
      },
      dismissA11y: "Skryť kartu nastavenia",
    },
  },

  offerDetail: {
    title: "Ponuka",
    labels: {
      price: "Cena",
      place: "Miesto",
      payment: "Platba",
      how: "Spôsob",
      languages: "Jazyky",
      posted: "Pridané",
      ends: "Končí",
      rate: "Kurz",
    },
    placeHelper: "Len približná oblasť, nikdy presná adresa.",
    endsOn: "Končí {date}",
    photoA11y: "Fotka ponuky {index} z {total}",
    photos: {
      loadFrom: "Načítať fotku z {server}",
      serverNote:
        "Táto fotka je na serveri mimo tvoj zoznam. Načítaním uvidí {server} tvoju IP adresu.",
      gone: "Táto fotka už na serveri nie je.",
      damaged: "Táto fotka je poškodená a nejde otvoriť.",
      notLoaded: "Fotku sa nepodarilo načítať.",
    },
    youGet: "Dostaneš asi",
    youGive: "Dáš asi",
    theirPrice: "Cena ponuky",
    marketNow: "Trh teraz",
    rateMoves: "Množstvo sa mení s trhom.",
    rateUnknown: "Aktuálny kurz bitcoinu teraz nejde načítať.",
    actions: {
      save: "Uložiť ponuku",
      unsave: "Odobrať z uložených",
      hideOffer: "Skryť ponuku",
      hideCircle: "Skryť všetko z tohto okruhu",
      hideCircleConfirm: {
        title: "Skryť všetko z tohto okruhu?",
        body: "Okruh: {circle}. Ponuky odtiaľ ostanú skryté v tvojom zariadení. Nikoho to nenahlasuje ani neinformuje.",
        myNumber: "tvoje číslo",
        friend: "priame spojenie",
        confirm: "Skryť okruh",
      },
    },
    connection: {
      heading: "Kadiaľ sa k tebe dostala",
      commonContacts: "Spoločné kontakty",
      noCommonContacts:
        "Nie sú vidieť žiadne spoločné kontakty. Skôr než pošleš peniaze alebo sa stretnete, daj si zvlášť pozor.",
      clubCaution:
        "Zdieľané v klube. Pridať sa mohol ktokoľvek s odkazom.",
      nobodyVouches:
        "Ukazuje to len, kadiaľ sa k tebe ponuka dostala. Nikto sa za tohto človeka nezaručuje.",
      askFriend: "Opýtať sa kamaráta",
      askNamed: "Opýtať sa: {name}",
      showMore: {
        one: "Zobraziť {count} ďalšie",
        few: "Zobraziť {count} ďalšie",
        many: "Zobraziť {count} ďalšieho",
        other: "Zobraziť {count} ďalších",
      },
      askSheet: {
        title: "Opýtaj sa kamaráta",
        body: "Otvorí tvoju aplikáciu na volanie alebo správy, nech sa môžeš opýtať spoločného kontaktu.",
        call: "Zavolať",
        message: "Napísať správu",
        copyMessage: "Kopírovať správu",
        prefill:
          "Ahoj, máš chvíľku? Mám otázku na niekoho zo spoločných známych.",
      },
    },
    footer: {
      writeRequest: "Napísať žiadosť",
      whatTheySee:
        "Druhá strana uvidí správu a jedno vaše prepojenie, nie tvoje meno.",
      requestPlaceholder: "Napíš krátku správu na úvod",
      sendRequest: "Poslať žiadosť",
      requestEmptyError: "Pred odoslaním napíš aspoň krátku správu.",
      requestTooLong: "Správa je príliš dlhá. Skráť ju.",
      requestFailedError:
        "Žiadosť sa nepodarilo odoslať. Skontroluj pripojenie a skús to znova.",
      alreadyTalkingNote: "K tejto ponuke už máš otvorený chat.",
      openChat: "Otvoriť chat",
      coolingDownNote: {
        one: "Tvoja minulá žiadosť bola zamietnutá. Znova to môžeš skúsiť o {count} deň.",
        few: "Tvoja minulá žiadosť bola zamietnutá. Znova to môžeš skúsiť o {count} dni.",
        many: "Tvoja minulá žiadosť bola zamietnutá. Znova to môžeš skúsiť o {count} dňa.",
        other: "Tvoja minulá žiadosť bola zamietnutá. Znova to môžeš skúsiť o {count} dní.",
      },
      coolingDownButton: {
        one: "Počkaj {count} deň",
        few: "Počkaj {count} dni",
        many: "Počkaj {count} dňa",
        other: "Počkaj {count} dní",
      },
      endedNote: "Táto ponuka už skončila.",
      pausedNote: "Táto ponuka je pozastavená. Môže sa ešte vrátiť.",
      yoursNote: "Toto je tvoja ponuka.",
      manageOffer: "Spravovať ponuku",
    },
  },

  newOffer: {
    title: "Nová ponuka",
    editTitle: "Upraviť ponuku",
    preview: "Živý náhľad",
    previewNote: "Každý tu uvidí svoje vlastné prepojenie s tebou.",
    draftRestored: "Koncept obnovený.",
    discardDraft: "Zahodiť koncept",
    leaveConfirm: {
      title: "Odísť z ponuky?",
      body: "Koncept ostane uložený v tomto zariadení, takže ho môžeš dopísať neskôr, alebo ho rovno zahodiť.",
      keep: "Nechať koncept",
      discard: "Zahodiť",
    },
    what: {
      question: "O čo ide?",
      bitcoin: "Bitcoin",
      thing: "Vec",
      service: "Služba",
    },
    side: {
      question: "Máš, alebo hľadáš?",
      have: "Mám",
      want: "Hľadám",
    },
    summary: {
      haveBitcoin: "Predávam bitcoin",
      wantBitcoin: "Kupujem bitcoin",
      haveThing: "Ponúkam vec",
      wantThing: "Hľadám vec",
      haveService: "Ponúkam službu",
      wantService: "Hľadám službu",
    },
    price: {
      question: "Cena",
      currency: "Mena",
      from: "Od",
      to: "Do",
      liveRate: "Kurz bitcoinu: {rate}",
      rateAge: {
        justNow: "Aktualizované práve teraz",
        minutesAgo: {
          one: "Aktualizované pred {count} minútou",
          few: "Aktualizované pred {count} minútami",
          many: "Aktualizované pred {count} minúty",
          other: "Aktualizované pred {count} minútami",
        },
        hoursAgo: {
          one: "Aktualizované pred {count} hodinou",
          few: "Aktualizované pred {count} hodinami",
          many: "Aktualizované pred {count} hodiny",
          other: "Aktualizované pred {count} hodinami",
        },
      },
      rateUnknown:
        "Aktuálny kurz bitcoinu teraz nejde načítať. Ponuku môžeš aj tak zverejniť s percentom nad alebo pod trhom.",
      premiumLabel: "Odchýlka od trhu",
      premiumAtMarket: "Za trhový kurz",
      premiumAbove: "{percent} % nad trhom ({amount})",
      premiumBelow: "{percent} % pod trhom ({amount})",
      betterPrice: "Lepšia cena",
      fasterDeal: "Rýchlejší obchod",
      extremeWarning:
        "Toto je veľmi ďaleko od trhového kurzu. Pred zverejnením radšej skontroluj znamienko.",
      modes: {
        fixed: "Jedna cena",
        range: "Rozpätie",
        free: "Zadarmo",
        makeOffer: "Navrhni cenu",
      },
      priceLabel: "Suma",
      pricePlaceholder: "0",
      unitLabel: "Cena za",
      units: {
        all: "Celú prácu",
        hour: "Hodinu",
        day: "Deň",
        month: "Mesiac",
      },
      percentA11y: "Percentá nad alebo pod trhom",
      errors: {
        minGreaterThanMax: "Spodná suma musí byť nižšia než horná.",
        invalidAmount: "Zadaj platnú sumu.",
      },
    },
    details: {
      question: "Slová a fotky",
      titleLabel: "Názov",
      titlePlaceholder: "Čo ponúkaš alebo hľadáš?",
      textLabel: "Podrobnosti",
      textPlaceholder: "Stav, kedy sa ti to hodí, alebo čokoľvek užitočné",
      noText: "Bez textu",
      bitcoinHint: "Nepovinné. Ak cena stačí, nechaj prázdne.",
      charCount: "{used} / {max}",
      photosHeading: "Fotky (až 5)",
      photosHelper: "Údaje o polohe z fotiek pred nahraním odstránime.",
      photoOrder:
        "Na karte je prvá fotka. Poradie zmeníš podržaním a potiahnutím.",
      photoOrderMouse: "Na karte je prvá fotka. Poradie zmeníš potiahnutím.",
      dropPhotos: "Fotky sem môžeš pretiahnuť alebo vložiť.",
      moveEarlierA11y: "Posunúť dopredu",
      moveLaterA11y: "Posunúť dozadu",
      addPhoto: "Pridať fotku",
      takePhoto: "Odfotiť",
      chooseLibrary: "Vybrať z galérie",
      maxPhotos: "Môžeš pridať najviac 5 fotiek.",
      photoTooLarge: "Táto fotka má vyše 5 MB. Vyber prosím menšiu.",
      photoUploadFailed:
        "Fotku sa nepodarilo nahrať. Skontroluj pripojenie a skús to znova.",
      missingTextError:
        "Napíš názov alebo krátky popis, nech ľudia vedia, o čo ide.",
    },
    whereHow: {
      question: "Kde a ako",
      areasHeading: "Oblasti (až 3)",
      addArea: "Pridať oblasť",
      areaPlaceholder: "Mesto alebo mestská časť",
      radiusLabel: "Okruh {km} km",
      areaHelper: "Zdieľa sa len približná oblasť, nikdy tvoja presná adresa.",
      maxAreas: "Môžeš pridať najviac 3 oblasti.",
      paymentHeading: "Platba",
      languagesHeading: "Jazyky",
      remoteSafety: {
        title: "Pravidlá pre obchod na diaľku",
        rule1:
          "Na diaľku obchoduj len s ľuďmi, ktorých poznáš alebo si ich overíš cez spoločného kamaráta.",
        rule2:
          "Počkaj, kým peniaze naozaj prídu, skôr než pošleš bitcoin alebo balík.",
        rule3: "Keď na teba niekto tlačí alebo ti čokoľvek nesedí, hneď skonči.",
      },
      errors: {
        selectMode: "Vyber osobne, na diaľku, alebo oboje.",
        selectArea: "Pre osobné stretnutie pridaj aspoň jednu oblasť.",
        selectPayment: "Vyber aspoň jeden spôsob platby.",
      },
    },
    audience: {
      question: "Kto ju uvidí",
      friends: {
        label: "Kamaráti",
        body: "Len ľudia, ktorí si pridali aj teba.",
        count: {
          one: "{count} kamarát",
          few: "{count} kamaráti",
          many: "{count} kamaráta",
          other: "{count} kamarátov",
        },
      },
      friendsOfFriends: {
        label: "Kamaráti kamarátov",
        reachWithFriends: {
          one: "{count} kamarát a ľudia, ktorých pozná, plus ľudia s rovnakými kontaktmi ako ty.",
          few: "{count} kamaráti a ľudia, ktorých poznajú, plus ľudia s rovnakými kontaktmi ako ty.",
          many: "{count} kamaráta a ľudia, ktorých poznajú, plus ľudia s rovnakými kontaktmi ako ty.",
          other:
            "{count} kamarátov a ľudia, ktorých poznajú, plus ľudia s rovnakými kontaktmi ako ty.",
        },
        reachContactsOnly: "Ľudia, ktorí majú rovnaké kontakty ako ty.",
      },
      fewFriendsWarning:
        "Keď máš menej než 5 kamarátov, ľahko spoznajú, že je ponuka od teba.",
      clubsHeading: "Kluby",
      clubsHelper: "Zdieľať túto ponuku aj vo vybraných kluboch.",
      excludedHeading: "Vynechané kontakty",
      excludedNote:
        "Cez tieto kontakty sa ponuka nepošle, ale stále ju môžu vidieť cez iný spoločný kontakt.",
      editExcluded: "Upraviť",
      directoryLine:
        "Práve teraz overovač aj oba adresáre prevádzkuje jeden prevádzkovateľ, takže môže čítať ponuky pre kamarátov kamarátov a odhadnúť, kto ich pridal.",
      directoryDetailsLink: "Podrobnosti o súkromí",
      selectAudienceError: "Skôr než ponuku zverejníš, vyber, kto ju má vidieť.",
    },
    publish: {
      publishButton: "Zverejniť ponuku",
      saveChanges: "Uložiť zmeny",
      backgroundNote:
        "Zverejnenie beží na pozadí. Aplikáciu môžeš medzitým normálne používať.",
      status: {
        sending: "Odosielanie {sent} z {total}",
        sent: "Odoslané",
        partialFailure: "Niektoré servery neodpovedali",
        retrying: "Skúšame znova",
        waitingConnection: "Čaká na pripojenie",
      },
    },
    myOffer: {
      title: "Tvoja ponuka",
      editHint: "Ťuknutím na ľubovoľný riadok ho upravíš.",
      editHintMouse: "Kliknutím na ľubovoľný riadok ho upravíš.",
      autoRenewNote:
        "Kým Vextr používaš, obnovuje sa automaticky. Bez aktivity vyprší {date}.",
      renew: "Predĺžiť o 14 dní",
      renewed: "Predĺžené. Bez používania skončí {date}",
      gone: "Táto ponuka tu nie je.",
      audienceHeading: "Komu ide",
      requestsCount: {
        one: "{count} žiadosť",
        few: "{count} žiadosti",
        many: "{count} žiadosti",
        other: "{count} žiadostí",
      },
      pause: "Pozastaviť",
      resume: "Obnoviť",
      end: "Ukončiť ponuku",
      pauseConfirm: {
        title: "Pozastaviť ponuku?",
        body: "Ľudia ju prestanú vidieť, kým ju znova neobnovíš.",
        confirm: "Pozastaviť",
      },
      endConfirm: {
        title: "Ukončiť túto ponuku?",
        body: "Ukončenú ponuku už nejde znova otvoriť. Ak chceš len pauzu, radšej ju pozastav. Kópie už odoslané na servery vypršia do 14 dní.",
        pauseInstead: "Radšej pozastaviť",
        end: "Ukončiť ponuku",
      },
    },
  },

  chats: {
    title: "Chaty",
    pick: "Otvor chat a uvidíš ho tu",
    searchPlaceholder: "Hľadať v chatoch",
    sections: {
      requests: "Žiadosti",
      chats: "Chaty",
    },
    hiddenName: "Skrytý profil",
    requestAccepted: "Žiadosť prijatá",
    closed: {
      title: "Chat je uzavretý",
      blocked: "Blokované",
      youBlocked: "Tohto človeka blokuješ.",
      youDeclined: "Z tvojej strany odmietnuté.",
    },
    gone: {
      title: "Tento chat tu nie je",
      body: "Možno patrí k inému účtu, alebo je odkaz neplatný.",
    },
    unreadA11y: {
      one: "{count} neprečítaná správa",
      few: "{count} neprečítané správy",
      many: "{count} neprečítanej správy",
      other: "{count} neprečítaných správ",
    },
    empty: {
      noChats: {
        title: "Zatiaľ žiadne chaty",
        body: "Hneď ako napíšeš na nejakú ponuku alebo sa niekto ozve tebe, chat sa ukáže tu.",
        action: "Otvoriť trh",
      },
      noSearchResults: {
        title: "Žiadne zodpovedajúce chaty",
        body: "Skús iné slovo alebo meno.",
        action: "Vymazať hľadanie",
      },
    },
    request: {
      receivedLabel: "Nová žiadosť",
      aboutOffer: "K tvojej ponuke",
      accept: "Prijať",
      acceptNote: "Prijatím sa otvorí chat. Identity ostanú skryté.",
      nobodyVouches:
        "Ukazuje to len, ako ste prepojení. Nikto sa za tohto človeka nezaručuje.",
      unprovenNote:
        "Žiadne prepojenie sa nepreukázalo. Vextr vie len to, že druhá strana mala prístup k ponuke.",
      decline: "Odmietnuť",
      declineSheet: {
        title: "Odmietnuť žiadosť?",
        reasonLabel: "Dôvod (nepovinný)",
        reasonPlaceholder: "Už je preč, nehodí sa termín, alebo nechaj prázdne",
        confirm: "Odmietnuť",
      },
      sentTitle: "Čaká sa na odpoveď",
      sentBody: "Keď druhá strana žiadosť prijme, môžeš písať ďalšie správy.",
      cancelRequest: "Zrušiť žiadosť",
      cancelConfirm: {
        title: "Zrušiť túto žiadosť?",
        body: "Druhá strana uvidí, že žiadosť bola zrušená.",
        confirm: "Zrušiť žiadosť",
      },
      declinedTitle: "Žiadosť odmietnutá",
      declinedWithReason: "Dôvod: {reason}",
      declinedNoReason: "Druhá strana túto žiadosť odmietla.",
      cooldownNote: {
        one: "O túto ponuku môžeš znova požiadať o {count} deň.",
        few: "O túto ponuku môžeš znova požiadať o {count} dni.",
        many: "O túto ponuku môžeš znova požiadať o {count} dňa.",
        other: "O túto ponuku môžeš znova požiadať o {count} dní.",
      },
      cancelledTitle: "Žiadosť zrušená",
      cancelledBody: "Druhá strana túto žiadosť zrušila.",
      cancelledByYou: "Tvoja žiadosť je zrušená.",
      endedTitle: "Ponuka skončila",
      endedBody: "Táto ponuka už nie je aktívna.",
    },
    chat: {
      you: "Ty",
      composerPlaceholder: "Napíš správu",
      tooLong: "Správa je príliš dlhá. Rozdeľ ju na dve.",
      photoHelper: "Údaje o polohe pred odoslaním odstránime.",
      photoFailed: "Fotku sa nepodarilo načítať. Ťukni pre opakovanie.",
      dropPhotos: "Sem pretiahni fotky",
      replyingTo: "Odpoveď pre: {sender}",
      actions: {
        reply: "Odpovedať",
        react: "Reagovať",
        copy: "Kopírovať",
        deleteForBoth: "Zmazať u oboch",
      },
      deleteConfirm: {
        title: "Zmazať u oboch?",
        body: "Správa zmizne u teba a pošleme žiadosť o zmazanie aj druhej strane. Vextr však nemôže zaručiť, že zmizne úplne všade.",
        confirm: "Zmazať",
      },
      deletedPlaceholder: "Správa zmazaná",
      status: {
        sending: "Odosiela sa",
        sent: "Odoslané",
        failed: "Nepodarilo sa odoslať. Ťukni pre opakovanie.",
        failedMouse: "Nepodarilo sa odoslať. Klikni pre opakovanie.",
      },
      viewOffer: "Zobraziť ponuku",
      noReadReceipts: "Vextr neposiela potvrdenia o prečítaní.",
      leaveChat: "Opustiť chat",
      leaveConfirm: {
        title: "Opustiť tento chat?",
        body: "Prestanú ti sem chodiť ďalšie správy. Už odoslané správy však ostanú v zariadení druhej strany.",
        confirm: "Opustiť",
      },
      blockPerson: "Zablokovať",
      blockConfirm: {
        title: "Zablokovať tohto človeka?",
        body: "V tomto chate ti už nenapíše. Ak máte spoločný kontakt, ponuky k tebe stále môžu doputovať cez okruh toho kontaktu.",
        confirm: "Zablokovať",
      },
      youLeft: "Už nie si v tomto chate.",
      otherLeft: "Druhá strana opustila tento chat.",
    },
    trade: {
      rowLabel: "Obchod",
      notSet: "Nenastavené",
      changed: "Zmenené",
      unchanged: "Bez zmeny",
      was: "Predtým {value}",
      agreeTo: "Súhlasím: {terms}",
      termsChanged:
        "Podmienky sa práve zmenili. Skôr než potvrdíš súhlas, prečítaj si ich znova.",
      rateLine: "{rate}, asi\u00A0{amount} BTC",
      safetyBuyer:
        "Hotovosť prepočítajte spolu. Odovzdaj ju, až uvidíš, že bitcoin dorazil.",
      safetySeller: "Hotovosť prepočítajte spolu, skôr než pošleš bitcoin.",
      safetyOnChain:
        "Platba on-chain trvá dlhšie. Dohodnite sa, na koľko potvrdení spolu počkáte.",
      fields: {
        amount: "Suma",
        rate: "Kurz",
        place: "Miesto",
        time: "Čas",
        payment: "Platba",
      },
      states: {
        nothingYet: "Dohodnúť detaily",
        theyProposed: "Skontrolovať návrh",
        youProposed: "Čaká sa na súhlas",
        agreed: "Dohodnuté",
        changed: "Zmenené, potvrď znova",
        done: "Hotovo",
      },
      pinned: {
        propose: "Chceš dohodnúť sumu, miesto, čas alebo platbu?",
        proposeAction: "Dohodnúť detaily",
        review: "Druhá strana navrhla podmienky obchodu.",
        reviewAction: "Zobraziť",
        waiting: "Čakáme, kým druhá strana potvrdí tvoj návrh.",
        waitingAction: "Zobraziť",
        agreed: "Obchod dohodnutý na {time}.",
        addCalendar: "Pridať do kalendára",
        markDone: "Označiť ako hotové",
        reviewChange:
          "Podmienky sa po dohode zmenili. Musíte sa na nich zhodnúť znova.",
        reviewChangeAction: "Skontrolovať",
      },
      sheet: {
        title: "Podmienky obchodu",
        subtitle:
          "Každá úprava vytvorí nový návrh. Obe strany musia potvrdiť rovnaký.",
        amountPlaceholder: "Zadaj sumu",
        invalidAmount: "Zadaj sumu ako číslo, napríklad 10000.",
        pricePerBitcoin: "Cena za 1 BTC",
        placePlaceholder: "Verejné miesto, alebo na diaľku",
        timePlaceholder: "Vyber dátum a čas",
        proposeButton: "Poslať návrh",
        agreeButton: "Súhlasím",
        changeButton: "Navrhnúť zmenu",
        emptyError: "Vyplň aspoň jeden údaj, skôr než návrh pošleš.",
      },
      calendarTitle: "Stretnutie",
      calendar: {
        added: "Pridané do kalendára.",
        denied: "Prístup ku kalendáru je vypnutý. Povoľ ho v nastaveniach zariadenia.",
        unavailable: "V tomto zariadení nie je žiadny kalendár.",
      },
      when: {
        earlier: "O 15 minút skôr",
        later: "O 15 minút neskôr",
        previousWeeks: "Predchádzajúce týždne",
        nextWeeks: "Ďalšie týždne",
        past: "Tento čas už uplynul. Vyber neskorší.",
      },
      safety: {
        title: "Bezpečnosť pri stretnutí",
        tip1: "Stretnite sa za svetla na rušnom verejnom mieste.",
        tip2: "Skôr než odídeš, prepočítaj hotovosť alebo počkaj na potvrdenie platby.",
        tip3: "Povedz niekomu blízkemu, kam ideš.",
      },
      doneConfirm: {
        title: "Označiť obchod ako hotový?",
        body: "Potvrď až vo chvíli, keď obaja máte to, na čom ste sa dohodli.",
        confirm: "Označiť hotové",
      },
      done: {
        title: "Obchod je hotový!",
        body: "Vďaka za obchod cez Vextr.",
        endOfferPrompt: "Chceš túto ponuku rovno ukončiť?",
        endOffer: "Ukončiť ponuku",
        keepOpen: "Nechať bežať",
      },
    },
    reveal: {
      button: "Odhaliť",
      bothHidden: "Identity sú zatiaľ skryté",
      question: "Ukážete si, kto ste?",
      theyAsked: "Druhá strana chce",
      yourTurn: "Teraz ty",
      nothingSent: "Zatiaľ sa nič neposlalo.",
      inline: {
        name: "meno",
        photo: "fotku",
        phone: "telefón",
        npub: "npub",
      },
      shareFields: "Poslať {fields}",
      askFor: "Požiadať o {fields}",
      askLess: "Požiadať len o {fields}",
      askLessNote:
        "Pošle novú žiadosť, na ktorú musí druhá strana odpovedať.",
      questionChanged: "Druhá strana žiadosť zmenila. Pozri sa na ňu znova.",
      signerRefused: "Podpisovacia aplikácia to zamietla, takže sa nič neposlalo.",
      signerUnreachable:
        "Podpisovacia aplikácia neodpovedala, takže sa nič neposlalo. Otvor ju a skús to znova.",
      notAsked: "Nebolo v žiadosti",
      waitingTitle: "Čaká sa na druhú stranu",
      waitingNote:
        "Možno má vypnutý telefón, alebo svoje údaje poslať nechce. Písať si môžete ďalej. Hneď ako dorazia, ukážu sa samy.",
      youSent: "Tvoje odoslané údaje",
      theirs: "Od druhej strany",
      notArrived: "Ešte nedorazilo",
      thisIs: "Toto je {name}",
      bothSee: "Druhá strana vidí aj tvoje údaje: {fields}.",
      chosenByThem: "Vlastná voľba",
      askAbout: "Opýtať sa: {friend}",
      askMore: "Požiadať o viac",
      needsMore:
        "Na pridanie medzi kamarátov potrebuješ overené telefónne číslo alebo npub.",
      alreadyFriends: "Pridané medzi kamarátov",
      backToTrade: "Späť k obchodu",
      subtitle: "Vyber, čo si vymeníte. Nič sa neposiela, kým nesúhlasíte obaja.",
      fields: {
        name: "Meno",
        nameHelper: "Vlastná voľba, neoverené",
        photo: "Fotka",
        photoHelper: "Vlastná voľba, neoverené",
        nameAndPhoto: "Meno a fotka",
        phone: "Telefónne číslo",
        phoneHelper: "Overené, ak patrí k tvojmu číslu",
        npub: "Nostr npub",
        npubHelper: "Overené tvojou Nostr identitou",
      },
      setInAccount: "Najprv nastav v Účte",
      previewHeading: "Čo pošleš",
      previewNote:
        "Druhá strana najprv uvidí len to, aké polia chceš vymeniť, nie samotné údaje.",
      askButton: "Požiadať o odhalenie",
      emptyError: "Vyber aspoň jeden údaj na zdieľanie.",
      waiting: "Žiadosť o odhalenie odoslaná. Čakáme na druhú stranu.",
      incoming: {
        title: "Žiadosť o odhalenie",
        body: "Druhá strana si chce vymeniť: {fields}.",
        accept: "Prijať",
        chooseLess: "Vybrať menej",
        chooseLessNote:
          "Odmietne túto žiadosť a pošle späť novú s menej údajmi.",
        decline: "Odmietnuť",
        declineNote: "Dôvod netreba. Nič sa zdieľať nebude.",
      },
      declined: "Odhalenie odmietnuté. Nič sa nezdieľalo.",
      waitingTheirValues:
        "Tvoje údaje odišli. Údaje druhej strany ešte nedorazili.",
      revealed: {
        title: "Identity odhalené",
        verified: "Overené",
        notVerified: "Neoverené",
        selfChosenNote: "Meno a fotku si každý volí podľa seba.",
      },
      postReveal: {
        askFriendTitle: "Over si to u spoločného kamaráta",
        askFriendBody:
          "Skôr než budete obchodovať, skús sa spoločného kamaráta opýtať na kontakt {name}.",
        askFriendButton: "Opýtať sa kamaráta",
        askFriendPrefill:
          "Ahoj, poznáš človeka menom {name}? Premýšľam, že spolu vybavíme jednu drobnú vec.",
        addFriendTitle: "Pridať kontakt {name} medzi kamarátov?",
        addFriendBody: "Uvidíte si navzájom aj ponuky len pre kamarátov.",
        addFriendButton: "Pridať kamaráta",
      },
    },
  },

  people: {
    title: "Ľudia",
    pick: "Vyber kontakt alebo klub",
    questionsA11y: {
      one: "{count} otázka čaká na odpoveď",
      few: "{count} otázky čakajú na odpoveď",
      many: "{count} otázky čaká na odpoveď",
      other: "{count} otázok čaká na odpoveď",
    },
    searchPlaceholder: "Hľadať ľudí",
    noMatch: "Hľadaniu nikto nezodpovedá.",
    friendsHeading: "Kamaráti",
    circleNote: "a ľudia, ktorých poznajú. Koľko ich je, nespočíta nikto.",
    seeAll: "Zobraziť všetko",
    sources: {
      phone: "Telefón",
      nostr: "Nostr",
      qr: "QR kód",
    },
    empty: {
      title: "Zatiaľ žiadni kamaráti",
      body: "Pridaj ľudí z kontaktov v telefóne, naskenovaním QR kódu alebo cez iný účet.",
      action: "Pridať ľudí",
    },
    keyChange: {
      heading: "Čaká na tvoje potvrdenie",
      title: "Má kontakt {name} nový telefón?",
      body: "K číslu kontaktu {name} sa prihlásil iný účet. Potvrď to až po overení, nech sa do tvojho okruhu nedostane ukradnutá SIM karta.",
      nostrTitle: "{name}: nový Nostr kľúč?",
      nostrBody:
        "Kontakt {name} teraz používa iný kľúč. Potvrď to až po overení.",
      confirm: "Áno, aktualizovať",
      reject: "Nie, nechať starý",
      rejectedNote:
        "Nič sa nezmenilo. Tvoj okruh sme novému účtu neposlali.",
    },
    confirmAgain: {
      title: "Potvrď znova číslo {number}",
      taken: "Toto číslo potvrdil aj iný účet Vextr a kamaráti teraz nájdu ten. Ak je číslo tvoje, potvrď ho znova.",
      runsOut: "Platnosť potvrdenia sa čoskoro skončí a sama sa nepredĺži. Bez nového ťa kamaráti podľa tohto čísla prestanú nachádzať.",
      ended: "Platnosť potvrdenia sa skončila, takže ťa kamaráti podľa tohto čísla už nenájdu.",
      nostrTitle: "Potvrď znova svoj Nostr účet",
      nostrTaken: "Tvoj npub potvrdil aj iný účet Vextr a kamaráti teraz nájdu ten. Odpoj Nostr a pripoj ho znova.",
      nostrRunsOut: "Platnosť potvrdenia sa čoskoro skončí a sama sa nepredĺži. Odpoj Nostr a pripoj ho znova.",
      nostrEnded: "Platnosť potvrdenia sa skončila, takže ťa kamaráti podľa npubu už nenájdu. Odpoj Nostr a pripoj ho znova.",
      confirm: "Potvrdiť znova",
      openAccount: "Otvoriť účet",
      later: "Teraz nie",
    },
    qrRequest: {
      lateCode:
        "Niekto použil tvoj QR kód dlho po zobrazení a poslal toto meno. Pridaj tento kontakt len vtedy, keď vieš, o koho ide.",
    },
    connecting: {
      heading: "Kontakty, ktoré ťa prepájajú",
      subtitle:
        "Ešte nepoužívajú Vextr, ale cez ich čísla k tebe môžu chodiť ponuky od spoločných známych.",
      count: {
        one: "{count} uložené číslo ťa prepája",
        few: "{count} uložené čísla ťa prepájajú",
        many: "{count} uloženého čísla ťa prepája",
        other: "{count} uložených čísel ťa prepája",
      },
      searchPlaceholder: "Hľadať v uložených číslach",
      leaveOut: "Vynechať",
      include: "Zahrnúť",
      leaveOutNote:
        "Keď kontakt vynecháš, tvoje ponuky nepôjdu cez toto číslo. Stále ich však môže vidieť cez iný spoločný kontakt.",
    },
    addFriend: "Pridať kamaráta",
    inviteLink: "Pozvať odkazom",
    inviteMessage:
      "Pridaj sa na Vextr, trhovisko medzi kamarátmi a ľuďmi, ktorých poznajú: {link}",
    clubs: {
      heading: "Kluby",
      empty: {
        title: "Zatiaľ žiadne kluby",
        body: "Kluby dovolia skupine zdieľať ponuky bez výmeny telefónnych čísel.",
        create: "Vytvoriť klub",
        join: "Pripojiť sa",
      },
      create: {
        title: "Vytvoriť klub",
        nameLabel: "Názov klubu",
        namePlaceholder: "Bratislavskí cyklisti",
        linkNote:
          "Kto má odkaz na klub, môže vstúpiť, a odkazy zatiaľ nejdú vziať späť. Zdieľaj ho len s ľuďmi, ktorých v klube chceš.",
        submit: "Vytvoriť klub",
        nameError: "Napíš názov klubu.",
      },
      join: {
        title: "Pripojiť sa do klubu",
        body: "Naskenuj klubový QR kód alebo vlož pozvánkový odkaz.",
        scanQr: "Skenovať QR",
        linkLabel: "Odkaz na klub",
        linkPlaceholder: "vextr://...",
        submit: "Pokračovať",
      },
      detail: {
        membersNote:
          "Zoznam členov neexistuje, pretože nikto nevie, kto všetko v klube je.",
        shareNote:
          "Kto má tento odkaz alebo QR kód, môže vstúpiť, a zatiaľ nejde vziať späť.",
        shareLink: "Zdieľať odkaz",
        showQr: "Ukázať QR",
        leave: "Opustiť klub",
      },
      leaveConfirm: {
        title: "Opustiť klub {club}?",
        body: "Prestaneš vidieť ponuky z tohto klubu a tvoje ponuky v ňom skončia. Ostatní sa o tvojom odchode nedozvedia.",
        confirm: "Opustiť klub",
      },
    },
    friendDetail: {
      rename: "Premenovať",
      notAddedYou: "Zatiaľ ťa nemá medzi kamarátmi",
      nicknameLabel: "Prezývka",
      nicknamePlaceholder: "Ako si kontakt uložíš",
      leaveOutLabel: "Vynechať z mojich ponúk",
      leaveOutNote:
        "Prestane dostávať tvoje ponuky napriamo a ponuky nepôjdu ani cez toto číslo. Stále ich však môže vidieť cez iný spoločný kontakt alebo spoločný klub.",
      hiddenNote:
        "Pri ponuke od kamaráta uvidíš len \"Tvoj kamarát\", nikdy ktorý.",
      remove: "Odobrať kamaráta",
      removeConfirm: {
        title: "Odobrať kontakt {name}?",
        body: "Tvoj okruh kamarátov sa obmení a aktívne ponuky sa aktualizujú, takže k nim kontakt {name} stratí priamy prístup. Ponuky však stále môžu prejsť cez iný spoločný kontakt. Znova sa môžete prepojiť novým QR kódom alebo odkazom.",
        confirm: "Odobrať",
      },
      block: "Zablokovať",
      blockConfirm: {
        title: "Zablokovať kontakt {name}?",
        body: "Kontakt {name} zmizne z kamarátov a nevráti sa, kým ho v záložke Ľudia neodblokuješ. Spoločný kontakt však stále môže preniesť ponuku medzi vami.",
        confirm: "Zablokovať",
      },
    },
    blocked: {
      heading: "Blokovaní ľudia",
      note: "Priamo od teba nič nedostanú a kým sú blokovaní, nič ich nevráti späť. Po odblokovaní sa môžete znova prepojiť novým QR kódom alebo odkazom.",
      empty: "Nikto nie je blokovaný.",
      unblock: "Odblokovať",
    },
    resetCircle: {
      action: "Obnoviť môj okruh",
      description:
        "Použi, ak ti ako kamaráti začnú chodiť ponuky od cudzích ľudí.",
      confirm: {
        title: "Obnoviť tvoj okruh?",
        body: "Vextr vytvorí nový okruh a pošle ho len tvojim súčasným kamarátom. Ktokoľvek mal starý uniknutý okruh, príde o prístup.",
        confirm: "Obnoviť okruh",
      },
      doneToast: "Okruh kamarátov obnovený.",
    },
  },

  account: {
    title: "Účet",
    pick: "Vyber nastavenie, ktoré chceš upraviť",
    me: {
      heading: "Ja",
      helper:
        "Použije sa len vtedy, keď sa rozhodneš odhaliť identitu v chate. Na ponukách sa nikdy neukazuje.",
      nameLabel: "Meno",
      namePlaceholder: "Tvoje meno",
      photoLabel: "Fotka",
      changePhoto: "Zmeniť fotku",
      removePhoto: "Odobrať fotku",
      phonesHeading: "Telefónne čísla",
      addPhone: "Pridať číslo",
      mainPhone: "Pošle sa pri odhalení",
      makeMain: "Použiť pri odhalení",
      verifyAgain: "Overiť znova",
      removePhone: "Odobrať číslo",
      removePhoneTitle: "Odobrať {number}?",
      removePhoneBody:
        "Kamaráti, ktorých už máš, zostanú. Číslo môžeš kedykoľvek overiť znova.",
      verified: "Overené",
      unverified: "Neoverené",
      nostrHeading: "Nostr identita",
      connectNostr: "Prepojiť Nostr",
      disconnectNostr: "Odpojiť",
      signerAway:
        "Podpisovacia aplikácia neodpovedá. Otvor ju, alebo sa pripoj znova.",
      viaSigner: "Pripojené cez podpisovaciu aplikáciu",
      viaExtension: "Pripojené cez rozšírenie prehliadača",
      viaKey: "Pripojené pomocou kľúča",
      disconnectConfirm: {
        title: "Odpojiť Nostr?",
        body: "Tvoj npub už nepôjde odhaliť v chate. Už pridaní kamaráti ti ostanú.",
        confirm: "Odpojiť",
      },
    },
    recovery: {
      title: "Obnovovacia fráza",
      backedUp: "Zálohované",
      notBackedUp: "Nezálohované",
      introTitle: "Zapíš si svojich 12 slov",
      introBody:
        "Týchto 12 slov je jediná cesta späť k tvojmu účtu. Nikto ich za teba nevie obnoviť. Napíš si ich na papier, mimo internetu, a nikomu ich neukazuj.",
      showWords: "Ukázať slová",
      listHelper: "Zapíš si všetkých 12 slov v presnom poradí.",
      screenshotNote:
        "Nerob snímku obrazovky. Fotky sa často ukladajú aj inam.",
      wroteDown: "Mám zapísané",
      confirmTitle: "Potvrď tri slová",
      confirmBody:
        "Napíš tieto tri slová zo svojho papiera, nech máš istotu, že sedia.",
      wordPrompt: "Slovo č. {number}",
      confirmButton: "Potvrdiť",
      mismatchError:
        "Niektoré zo slov nesedí. Skontroluj svoj papier a skús to znova.",
      successToast: "Obnovovacia fráza zálohovaná.",
    },
    notifications: {
      title: "Upozornenia",
      masterToggle: "Povoliť upozornenia",
      deniedBanner: "Upozornenia sú vypnuté v nastaveniach zariadenia.",
      browserBlocked:
        "Prehliadač blokuje upozornenia pre Vextr. Povoľ ich v nastaveniach pre tento web.",
      types: {
        requests: "Žiadosti",
        requestsHelper: "Keď niekto odpovie na tvoju ponuku",
        messages: "Správy",
        messagesHelper: "Nové správy v chate a návrhy obchodu",
        offers: "Nové ponuky",
        offersHelper: "Keď sa v tvojom okruhu objavia zodpovedajúce ponuky",
        friends: "Kamaráti",
        friendsHelper: "Noví kamaráti a kontrola zmeny telefónu",
      },
      lateNote:
        "Kontrola na pozadí beží, len keď ju systém pustí. Keď je aplikácia zavretá, upozornenia môžu prísť aj o hodiny neskôr.",
      browserNote:
        "Upozornenia chodia len vtedy, keď je Vextr otvorený v niektorej karte.",
      push: {
        newRequestTitle: "Nová žiadosť",
        newRequestBody: "Niekto odpovedal na tvoju ponuku.",
        newMessageTitle: "Nová správa",
        newMessageBody: "Máš novú správu v aplikácii Vextr.",
        tradeUpdateTitle: "Zmena v obchode",
        tradeUpdateBody: "V chate je nová aktualizácia.",
        revealTitle: "Žiadosť o odhalenie",
        revealBody: "Niekto si chce vymeniť údaje.",
        newOffersTitle: "Nové ponuky",
        newOffersBody: {
          one: "{count} nová ponuka v tvojom okruhu.",
          few: "{count} nové ponuky v tvojom okruhu.",
          many: "{count} novej ponuky v tvojom okruhu.",
          other: "{count} nových ponúk v tvojom okruhu.",
        },
        friendChangeTitle: "Kontrola kamaráta",
        friendChangeBody: "Over, či má kontakt {name} nový telefón.",
      },
    },
    network: {
      title: "Sieť",
      intro:
        "Relaye môžu vypadávať po jednom a aplikácia ide ďalej. Overovač a oba adresáre nie: odpovedať musia všetky.",
      verifier: "Overovač",
      verifierHelper:
        "Raz overí tvoje číslo alebo npub a naslepo skontroluje, ktoré kontakty používajú Vextr.",
      operatorSees: "Čo môže vidieť prevádzkovateľ",
      change: {
        stays: "Zostáva",
        added: "Pridané",
        removed: "Odobrané",
      },
      kinds: {
        directory: "adresár",
        relay: "Nostr relay",
        syncRelay: "synchronizačný relay",
        photoServer: "fotkový server",
        priceSource: "zdroj kurzu",
      },
      nostrRelays: "Nostr relaye",
      nostrRelaysHelper: "Prenášajú šifrované ponuky a správy.",
      syncRelays: "Synchronizačné relaye",
      syncRelaysHelper: "Synchronizujú tvoje šifrované dáta medzi zariadeniami.",
      directories: "Adresáre",
      directoriesHelper:
        "Každý drží polovicu tajomstva za okruhmi kamarátov kamarátov. Ani jeden nedostane tvoje číslo.",
      photoServers: "Fotkové servery",
      photoServersHelper: "Ukladajú šifrované fotky z ponúk a chatov.",
      priceSources: "Zdroje kurzov",
      priceSourcesHelper: "Dodávajú aktuálny kurz bitcoinu.",
      status: {
        connected: "Pripojené",
        connecting: "Pripájanie",
        offline: "Nedostupné",
        error: "Chyba",
      },
      recommendedTag: "Odporúčané",
      add: "Pridať",
      remove: "Odobrať",
      resetRecommended: "Vrátiť odporúčané",
      addModal: {
        title: "Pridať: {kind}",
        addressLabel: "Adresa",
        addressPlaceholder: "https:// alebo wss://",
        checking: "Overujeme adresu...",
        submit: "Pridať",
        invalidUrl: "Zadaj platnú adresu začínajúcu na https:// alebo wss://.",
        alreadyAdded: "Táto adresa už v zozname je.",
        unreachable:
          "Na túto adresu sa nedá pripojiť. Skontroluj preklepy a skús to znova.",
        unsupported:
          "Tento server neodpovedal vo formáte, ktorý Vextr podporuje.",
        otherVerifier:
          "Tento adresár neuznáva tvoj overovač, takže by ti neodpovedal.",
        sameDirectory: "Tento adresár už máš pod inou adresou.",
      },
      removeConfirm: {
        title: "Odobrať {address}?",
        body: "Kedykoľvek ju môžeš pridať späť alebo vrátiť odporúčaný zoznam.",
        confirm: "Odobrať",
      },
      resetConfirm: {
        title: "Vrátiť odporúčané?",
        body: "Tvoj vlastný zoznam sa nahradí odporúčaným predvoleným nastavením.",
        confirm: "Obnoviť",
      },
      directoriesInfo: {
        matchingNotice:
          "Ľudia sa stretnú len vtedy, keď používajú rovnaký overovač a adresáre. Ich zmena znova overí tvoje kontakty.",
        singleOperatorTruth:
          "Práve teraz overovač aj oba predvolené adresáre prevádzkuje jeden prevádzkovateľ. Môže spočítať kontaktné okruhy a čítať ponuky pre kamarátov kamarátov.",
        singleOperatorAuthor:
          "Keď vidí, v ktorých okruhoch je rovnaká ponuka, môže spoznať, z koho kontaktov pochádza, a tak určiť autora. Žiadny z adresárov tvoje číslo nedostane a jeden adresár sám žiadny okruh nespočíta. Oba adresáre dohromady, alebo nepoctivý overovač, ktorý si vymyslí čísla a opýta sa oboch, však stále môžu spočítať okruhy a čítať ponuky pre kamarátov kamarátov.",
        relaysNotice:
          "Ponuky a okruhy pôjdu aj cez jeho relaye: {relays}",
        changeConfirmTitle: "Zmeniť adresáre?",
        changeConfirmBody:
          "Tvoje kontakty sa znova overia a stretneš len ľudí, ktorí používajú rovnaké adresáre. Nový kód z SMS netreba.",
        changeConfirmButton: "Použiť zmeny",
      },
    },
    preferences: {
      appearance: "Vzhľad",
      system: "Podľa systému",
      light: "Svetlý",
      dark: "Tmavý",
      currency: "Mena",
      czk: "CZK",
      eur: "EUR",
      usd: "USD",
      language: "Jazyk",
      en: "English",
      cs: "Čeština",
      sk: "Slovenčina",
    },
    about: {
      helpTitle: "Pomoc a ako to funguje",
      helpItems: {
        circles: {
          title: "Ako fungujú okruhy",
          body: "Ponuky chodia cez vzájomných kamarátov, spoločné kontakty z telefónu alebo kluby. Riadok prepojenia hovorí len, kadiaľ ponuka prišla, nie že sa za niekoho niekto zaručuje.",
        },
        offers: {
          title: "Ako fungujú ponuky",
          body: "Každá ponuka má iný skrytý obrázok, takže vyzerá ako iný človek. Ľudia, s ktorými máš viac spoločných kontaktov, však môžu aj tak uhádnuť, že ide o teba. Z fotiek sa pred nahraním zmaže poloha a zašifrujú sa.",
        },
        reveal: {
          title: "Ako funguje odhalenie",
          body: "Tvoja identita v chate ostáva skrytá, kým sa obe strany nezhodnú, ktoré údaje si vymenia. Meno a fotku si každý volí podľa seba.",
        },
        recovery: {
          title: "Ako funguje obnova",
          body: "Tvojich 12 slov obnoví účet aj zašifrované synchronizované dáta. Bez nich účet nikto neobnoví.",
        },
      },
      privacyTitle: "Súkromie",
      privacyIntro: "Čo kto vidí a čo nevidí.",
      privacyParties: {
        otherUsers: {
          title: "Ostatní ľudia používajúci Vextr",
          body: "Ostatní vidia len to, kadiaľ sa k nim ponuka dostala, nikdy tvoje meno, fotku ani číslo, kým si ich obaja neodhalíte. Spoločné kontakty alebo menej než 5 kamarátov však môžu stačiť na to, aby spoznali, kto ju pridal.",
          extra:
            "Dvaja kamaráti, ktorí ťa poznajú pod rôznymi údajmi, napríklad podľa čísla a podľa npub, môžu zistiť, že oba patria tebe. Ktokoľvek má tvoje číslo a voľný limit vyhľadávania, môže zistiť, že používaš Vextr, alebo čítať okruh toho čísla.",
        },
        smsProvider: {
          title: "Poskytovateľ SMS (Prelude)",
          body: "Prelude vidí tvoje telefónne číslo pri odosielaní overovacieho kódu a nestanovuje pevnú dobu, kedy ho zmaže.",
        },
        verifier: {
          title: "Overovač",
          body: "Overovač overí tvoje telefónne číslo jedným kódom z SMS cez Prelude, alebo overí tvoj npub. Číslo ani npub po kontrole neukladá, drží si len zakódované počítadlo pre limity. Dokáže zistiť, ktoré čísla používajú Vextr, a odpovedá, ktoré z tvojich kontaktov Vextr používajú, bez toho, aby videl, na koho sa pýtaš.",
        },
        directories: {
          title: "Adresáre",
          body: "Oba adresáre tvoje telefónne číslo ani npub nikdy nedostanú. Každý drží polovicu tajomstva za okruhmi kamarátov kamarátov a vidí len zaslepené dopyty a zakódované potvrdenia. Jeden adresár sám žiadny okruh nespočíta.",
          extra:
            "Oba adresáre dohromady, alebo nepoctivý overovač, ktorý si vymyslí čísla a opýta sa oboch, môžu spočítať kontaktné okruhy, čítať ponuky pre kamarátov kamarátov a odhadnúť, kto ich pridal. Práve teraz všetky tri prevádzkuje jeden prevádzkovateľ.",
        },
        relays: {
          title: "Relaye",
          body: "Relaye prenášajú šifrované ponuky a správy a ich obsah neprečítajú. Vidia tvoju IP adresu, na aké adresy sa pripojenie pýta a na aké posiela. Dopytované adresy sa časom nemenia a fungujú ako adresár pod prezývkami, zatiaľ čo odosielanie ukáže, ktoré pripojenie zverejnilo ponuku a ktoré dve chatovacie adresy sa spolu rozprávajú. VPN alebo Tor skryje len tvoju IP adresu.",
        },
        photoServers: {
          title: "Fotkové servery",
          body: "Z fotiek sa odstráni poloha a pred nahraním sa zašifrujú. Fotkové servery ukladajú len šifrované súbory, ale vidia ich veľkosť, čas nahratia a tvoju IP adresu. Keď fotku odoberieš alebo sa jej ponuka skončí, Vextr ich požiada o zmazanie.",
        },
        sync: {
          title: "Synchronizačné relaye",
          body: "Tvoje kontakty, chaty, ponuky a nastavenia sa pred synchronizáciou zašifrujú tvojimi 12 obnovovacími slovami. Synchronizačné relaye obsah nikdy nevidia, len tvoju IP adresu, časovanie a približnú veľkosť dát.",
        },
      },
      licences: "Open source licencie",
      showLicence: "Zobraziť licenciu: {name}",
      version: "Verzia {version}",
      diagnosticsTitle: "Exportovať diagnostiku",
      diagnosticsHelper:
        "Vytvorí technický výpis bez osobných údajov, kontaktov a správ.",
      diagnosticsButton: "Exportovať",
      diagnosticsSuccess: "Diagnostika je pripravená na zdieľanie.",
      diagnosticsError:
        "Diagnostiku sa nepodarilo vytvoriť. Skús to prosím znova.",
    },
    deleteAccount: {
      action: "Zmazať účet",
      confirmTitle: "Zmazať tvoj účet?",
      confirmBody:
        "Tým ukončíš aktívne ponuky, opustíš kluby a zmažeš dáta z tohto zariadenia. Nedá sa však zaručiť zmazanie kópií, ktoré už sú na relayoch alebo v zariadeniach iných ľudí. Bez svojich 12 slov účet znova neobnovíš.",
      confirmInputLabel: "Pre potvrdenie napíš {word}",
      confirmWord: "ZMAZAŤ",
      confirmButton: "Zmazať účet",
      offersNotEnded:
        "Žiadny relay neprijal správy na ukončenie tvojich ponúk. Ak účet aj tak zmažeš, môžu ostať viditeľné až 14 dní.",
      deleteAnyway: "Aj tak zmazať",
    },
  },

  everywhere: {
    appTooOld: {
      title: "Aktualizuj Vextr",
      body: "Dáta v tomto zariadení uložila novšia verzia. Pre otvorenie aktualizuj Vextr.",
      action: "Aktualizovať",
    },
    storageFailed: {
      title: "Dáta aplikácie nejdú otvoriť",
      action: "Reštartovať Vextr",
    },
    offlineBanner: {
      title: "Si offline",
      body: "Zmeny sa zaradili do fronty a odošlú sa, hneď ako sa pripojíš.",
    },
    queuedWrites: {
      label: "Čaká na pripojenie",
      count: {
        one: "{count} zmena čaká na odoslanie",
        few: "{count} zmeny čakajú na odoslanie",
        many: "{count} zmeny čaká na odoslanie",
        other: "{count} zmien čaká na odoslanie",
      },
    },
    anotherTab: {
      title: "Vextr je otvorený v inej záložke",
      body: "Používaj vždy len jednu záložku, nech ostanú tvoje dáta v súlade.",
      action: "Použiť túto záložku",
    },
    temporaryStorage: {
      title: "Dočasné úložisko prehliadača",
      body: "Anonymné okno môže po zatvorení zmazať tvoje dáta. Zapíš si svojich 12 slov alebo prejdi do bežného okna.",
      action: "Ukázať slová",
    },
    shortcuts: {
      title: "Klávesové skratky",
      singleKey: "Skratky jedným klávesom",
      newLine: "Nový riadok v správe",
      moveInList: "Pohyb v zozname",
    },
    errors: {
      network: "Pripojenie zlyhalo. Skontroluj internet a skús to znova.",
      unexpected:
        "Tu sa niečo pokazilo. Skús to znova, prípadne reštartuj Vextr.",
      rateLimited: "Teraz bolo priveľa požiadaviek. Počkaj minútu a skús to znova.",
      wrongClock:
        "Toto zariadenie má nesprávny čas. Zapni automatické nastavenie, inak tvoje správy neprídu.",
      storageFull:
        "V zariadení dochádza miesto. Uvoľni trochu priestoru a skús to znova.",
      notPicture: "Tento súbor nie je obrázok.",
      cameraDenied:
        "Prístup k fotoaparátu je vypnutý. Povoľ ho v nastaveniach zariadenia.",
      tooLong: "Príliš dlhé. Zmestí sa najviac 60 znakov.",
    },
  },
};
