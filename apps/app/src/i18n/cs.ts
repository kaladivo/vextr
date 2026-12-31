import type { Copy } from "./en";

export const cs: Copy = {
  nav: {
    market: "Trh",
    chats: "Chaty",
    people: "Lidé",
    account: "Účet",
    a11y: {
      marketTab: "Záložka Trh",
      chatsTab: "Záložka Chaty",
      peopleTab: "Záložka Lidé",
      openAccount: "Otevřít účet",
    },
  },

  common: {
    actions: {
      back: "Zpět",
      close: "Zavřít",
      cancel: "Zrušit",
      done: "Hotovo",
      save: "Uložit",
      edit: "Upravit",
      delete: "Smazat",
      retry: "Zkusit znovu",
      continue: "Pokračovat",
      skip: "Přeskočit",
      search: "Hledat",
      clear: "Vymazat",
      share: "Sdílet",
      copy: "Kopírovat",
      copied: "Zkopírováno",
      confirm: "Potvrdit",
      yes: "Ano",
      no: "Ne",
      learnMore: "Zjistit víc",
      openSettings: "Otevřít nastavení",
    },
    a11y: {
      back: "Jít zpět",
      close: "Zavřít obrazovku",
      search: "Hledat",
      clearSearch: "Vymazat hledání",
      filters: "Otevřít filtry",
      moreOptions: "Další možnosti",
      saveOffer: "Uložit nabídku",
      unsaveOffer: "Odebrat z uložených",
      addPhoto: "Přidat fotku",
      removePhoto: "Odebrat fotku",
      sendMessage: "Poslat zprávu",
      attachPhoto: "Přiložit fotku",
      reply: "Odpovědět na zprávu",
      copy: "Zkopírovat do schránky",
      share: "Sdílet",
      scanQr: "Naskenovat QR kód",
      showQr: "Ukázat QR kód",
      dismiss: "Skrýt",
      editField: "Upravit pole {field}",
      skipToContent: "Přeskočit na obsah",
      previousPhoto: "Předchozí fotka",
      nextPhoto: "Další fotka",
      newestMessage: "Přejít na nejnovější zprávu",
    },
    place: {
      notFound: "Takové místo jsme nenašli.",
    },
    connection: {
      hasYourNumber: "Má tvoje číslo",
      sharedContact: "Oba máte v kontaktech: {name}",
      friendOfFriend: "Společný kamarád: {name}",
      directFriend: "Tvůj kamarád",
      club: "Společný klub: {club}",
      requestDirectFriend: "Někdo z tvých kamarádů",
      requestSharedContact: "{name}, nebo někdo, kdo má tento kontakt",
      requestFriendOfFriend: "{name}, nebo někdo z kamarádů tohoto kontaktu",
      requestClub: "Společný klub: {club}",
      requestUnproven: "Má přístup k nabídce",
      nobodyVouches:
        "Ukazuje to jen, kudy se k tobě nabídka dostala. Nikdo se za tohoto člověka nezaručuje.",
      more: {
        one: "+{count} další",
        few: "+{count} další",
        many: "+{count} dalšího",
        other: "+{count} dalších",
      },
    },
    age: {
      today: "Dnes",
      thisWeek: "Tento týden",
      lastWeek: "Minulý týden",
      weeksAgo: {
        one: "Před {count} týdnem",
        few: "Před {count} týdny",
        many: "Před {count} týdne",
        other: "Před {count} týdny",
      },
      older: "Dříve",
    },
    payment: {
      cash: "Hotovost",
      bankTransfer: "Převod",
      lightning: "Lightning",
      onChain: "On-chain",
      other: "Jiné",
    },
    offerType: {
      bitcoin: "Bitcoin",
      thing: "Věc",
      service: "Služba",
    },
    delivery: {
      inPerson: "Osobně",
      remote: "Na dálku",
      both: "Osobně i na dálku",
    },
    side: {
      sells: "Prodává",
      buys: "Kupuje",
      offers: "Nabízí",
      needs: "Hledá",
    },
  },

  start: {
    welcome: {
      title: "Vextr",
      headline: "Přes někoho se tu znáte",
      promise:
        "Obchoduj s bitcoinem, věcmi a službami mezi kamarády a lidmi, které znají.",
      note: "Žádná registrace, nepotřebuješ ani telefonní číslo. Vextr si vše připraví sám v tvém zařízení.",
      lookAround: "Rozhlédnout se",
      haveAccount: "Už mám účet",
    },
    restore: {
      title: "Obnovit účet",
      body: "Napiš nebo vlož svých 12 obnovovacích slov ve správném pořadí, oddělených mezerou.",
      label: "Obnovovací fráze",
      placeholder: "dvanáct slov oddělených mezerou",
      helper: "Dokud se nenačtou tvoje uložená data, nic se nikam neposílá.",
      paste: "Vložit",
      submit: "Obnovit",
      errors: {
        wrongCount: {
          one: "Zadej všech 12 slov. Zatím máš {count} slovo.",
          few: "Zadej všech 12 slov. Zatím máš {count} slova.",
          many: "Zadej všech 12 slov. Zatím máš {count} slova.",
          other: "Zadej všech 12 slov. Zatím máš {count} slov.",
        },
        wrongWords:
          "Tahle slova netvoří platnou obnovovací frázi. Zkontroluj překlepy a pořadí, pak to zkus znovu.",
        wordNotInList:
          "Slovo \"{word}\" není v seznamu obnovovacích slov. Zkontroluj pravopis a zkus to znovu.",
      },
    },
    loading: {
      title: "Načítáme tvoje data",
      body: "Hledáme na synchronizačních serverech tvoje kamarády, nabídky a chaty. Zatím se nic neposílá.",
      found: {
        title: "Vítej zpět!",
        body: "Tvoje synchronizovaná data jsou zpět v tomto zařízení.",
        friends: {
          one: "{count} kamarád",
          few: "{count} kamarádi",
          many: "{count} kamaráda",
          other: "{count} kamarádů",
        },
        offers: {
          one: "{count} nabídka",
          few: "{count} nabídky",
          many: "{count} nabídky",
          other: "{count} nabídek",
        },
        chats: {
          one: "{count} chat",
          few: "{count} chaty",
          many: "{count} chatu",
          other: "{count} chatů",
        },
        openMarket: "Otevřít trh",
      },
      nothingFound: {
        title: "Zatím nic nenalezeno",
        body: "Synchronizační servery zatím pro tahle slova nic nevrátily. Pokud Vextr používáš i jinde, zkus ještě chvíli počkat. Pokud začneš načisto, staré nabídky, chaty, kluby, blokace a vyřazené kontakty se neobnoví a staré nabídky můžou zůstat viditelné až 14 dní bez odpovědi.",
        keepWaiting: "Počkat déle",
        startFresh: "Začít načisto",
      },
      reviewContacts: {
        title: "Nejdřív projdi kontakty",
        body: "Tvůj dřívější seznam blokovaných lidí se nepodařilo obnovit. Než cokoliv pošleme, vyber si, s kým se chceš propojit.",
        button: "Projít kontakty",
      },
      error: {
        title: "Nepodařilo se spojit se servery",
        body: "Zkontroluj připojení k internetu a zkus to znovu. Nic se zatím neodeslalo.",
        retry: "Zkusit znovu",
      },
    },
  },

  bringPeople: {
    choose: {
      title: "Přidat lidi",
      subtitle:
        "Vyber si libovolný způsob propojení. Telefonní číslo je dobrovolné a slouží jen pro hledání přes uložené kontakty.",
      skip: "Teď ne",
      phone: {
        title: "Telefonní číslo",
        needs: "Dobrovolné. Použije tvoje číslo a jeden SMS kód.",
        gives: "Najde tvoje známé na Vextr a propojí tě přes uložené kontakty",
      },
      nostr: {
        title: "Nostr",
        needs: "Potřebuje podpisovou aplikaci, rozšíření v prohlížeči nebo klíč",
        gives: "Umožní vybrat lidi, které už sleduješ",
      },
      qr: {
        title: "QR kód",
        needs: "Bez telefonního čísla a bez účtu",
        gives: "Přidáš si kamarády osobně nebo přes odkaz",
      },
    },
    phone: {
      title: "Potvrdit telefonní číslo",
      whoSees: "Kdo uvidí tvoje číslo",
      privacyNotice:
        "Prelude pošle jeden ověřovací SMS kód pro ověřovač, takže tvoje telefonní číslo vidí a nestanovuje pevnou dobu, kdy ho smaže.",
      directoryNotice:
        "Ověřovač tvoje číslo při kontrole vidí a neukládá ho, drží si jen zakódované počítadlo pro limity. Dokáže zjistit, která čísla používají Vextr, a bez toho, aby viděl dotazované kontakty, odpovídá, které z nich Vextr používají. Oba adresáře tvoje číslo nikdy nedostanou.",
      countryLabel: "Země",
      countryHelper: "Zatím funguje pro Česko a Slovensko.",
      countries: {
        cz: "Česko (+420)",
        sk: "Slovensko (+421)",
      },
      numberLabel: "Telefonní číslo",
      numberPlaceholder: "777 123 456",
      submit: "Poslat kód",
      confirmSend: {
        title: "Poslat kód na {number}?",
        body: "Než SMS odešleme, zkontroluj prosím číslo.",
        confirm: "Poslat kód",
        edit: "Upravit číslo",
      },
      errors: {
        invalidNumber:
          "Tohle nevypadá jako platné telefonní číslo. Zkontroluj číslice a zkus to znovu.",
        countryNotSupported:
          "Ověření čísla zatím funguje jen pro Česko a Slovensko. Kamarády ale můžeš přidat přes QR kód nebo Nostr.",
      },
    },
    smsCode: {
      title: "Zadej kód",
      body: "Na číslo {number} jsme poslali 6místný kód.",
      label: "6místný kód",
      placeholder: "000000",
      submit: "Ověřit",
      resendIn: "Poslat znovu za {seconds} s",
      resendInMinutes: "Poslat znovu za {minutes} min",
      resend: "Poslat nový kód",
      changeNumber: "Změnit číslo",
      errors: {
        wrongCode: "Kód nesouhlasí. Podívej se do SMS a zkus to znovu.",
        tooManyTries:
          "Pro tento kód bylo moc chybných pokusů. Nech si poslat nový kód.",
        expired: "Platnost kódu vypršela. Nech si poslat nový kód.",
        smsUnavailable:
          "Posílání SMS teď nefunguje. Počkej pár minut a zkus to znovu, nebo přidej kamarády přes QR kód.",
        tooManyCodes:
          "Na tohle číslo se poslalo moc kódů, možná o ně žádá někdo jiný. Chvíli počkej, nebo přidej kamarády přes QR kód.",
        dailyLimit:
          "Denní limit SMS zpráv byl vyčerpán. Zkus to zítra, nebo přidej kamarády přes QR kód.",
        countryNotSupported:
          "Tuhle zemi zatím nepodporujeme. Funguje jen Česko a Slovensko.",
        network:
          "Kód se nepodařilo ověřit kvůli připojení. Zkontroluj internet a zkus to znovu.",
      },
    },
    contacts: {
      explainer: {
        title: "Najdi lidi, které znáš",
        body: "Vextr ověří, která uložená čísla používají Vextr, a propojí tě přes společné kontakty. Jména zůstávají jen v tvém zařízení a čísla se před ověřením zaslepí.",
        allow: "Povolit kontakty",
        skip: "Přeskočit",
      },
      picker: {
        title: "Vyber kontakty",
        subtitle:
          "Ve výchozím nastavení jsou vybraní všichni. Koho chceš vynechat, toho vypni. Volby si pamatujeme.",
        searchPlaceholder: "Hledat v kontaktech",
        selectedCount: {
          one: "Vybrán {count} kontakt",
          few: "Vybrány {count} kontakty",
          many: "Vybráno {count} kontaktu",
          other: "Vybráno {count} kontaktů",
        },
        selectAll: "Vybrat vše",
        clearAll: "Zrušit výběr",
        leftOut: "Vynecháno",
        includeA11y: "Zahrnout kontakt {name}",
        submit: "Pokračovat",
      },
      denied: {
        title: "Přístup ke kontaktům je vypnutý",
        body: "Bez oprávnění Vextr tvůj adresář neuvidí. Můžeš ho zapnout v nastavení zařízení, nebo přidat kamarády přes QR kód.",
        openSettings: "Otevřít nastavení",
        useQr: "Použít QR kód",
      },
      limited: {
        title: "Omezený přístup ke kontaktům",
        body: "Vextr vidí jen vybrané kontakty. Kdykoliv můžeš v nastavení zařízení přidat další.",
        manage: "Upravit přístup",
      },
      noneFound: {
        title: "Žádná telefonní čísla",
        body: "V tvých kontaktech jsme nenašli žádné použitelné telefonní číslo. Přidej čísla do telefonu, nebo se propoj přes QR kód.",
        useQr: "Použít QR kód",
        retry: "Zkusit znovu",
      },
      web: {
        title: "Přidat kontakty",
        body: "Nahraj soubor .vcf exportovaný z telefonu, nebo telefonní čísla napiš níže.",
        bodySideBySide:
          "Vyber soubor .vcf s kontakty z telefonu, nebo napiš telefonní čísla.",
        dropTitle: "Přetáhni sem soubor .vcf",
        staysLocal: "Soubor se přečte jen v tomhle počítači a nikam se nenahrává.",
        howToExport: "Jak exportovat kontakty",
        howIphone:
          "Otevři Kontakty, klepni na Seznamy, podrž seznam a vyber Exportovat.",
        howAndroid:
          "Otevři Kontakty, klepni na Uspořádat a pak na Exportovat do souboru.",
        howMove:
          "Pak soubor přesuň do tohohle počítače. Obsahuje všechny tvoje kontakty, takže zbytečné kopie smaž.",
        pickFile: "Vybrat soubor .vcf",
        manualHeading: "Napsat čísla",
        manualLabel: "Telefonní čísla",
        manualPlaceholder: "+420 777 123 456",
        manualHelper:
          "Jedno číslo na řádek. Za čárku můžeš přidat popisek, třeba +420 777 123 456, Cykloservis.",
        submit: "Pokračovat",
        invalidFile:
          "Soubor se nepodařilo načíst. Exportuj běžný soubor .vcf s kontakty a zkus to znovu.",
        invalidNumbers:
          "Zkontroluj formát těchto čísel a zkus to znovu: {numbers}.",
      },
    },
    lookup: {
      title: "Ověřujeme kontakty",
      progress: "Zkontrolováno {done} z {total}",
      backgroundBody:
        "Vše běží na pozadí. Zatím se můžeš klidně rozhlédnout po trhu.",
      backgroundButton: "Nechat na pozadí",
      directoryWaiting: {
        title: "Čekáme na servery",
        body: "Aby byl výsledek úplný, musí odpovědět ověřovač i oba adresáře.",
        retry: "Zkusit znovu",
      },
      quotaReached: {
        title: "Limit vyhledávání vyčerpán",
        body: "Tvůj aktuální limit pro ověření kontaktů je vyčerpaný. Každý týden přibude další a už ověřené kontakty zůstávají uložené.",
        tooManyNew:
          "Dnes přibylo příliš mnoho nových čísel. Vyhledávání bude samo pokračovat a už ověřené kontakty zůstávají uložené.",
        moreAt: "Další od {when}",
        continue: "Pokračovat",
      },
      newCodeNeeded:
        "Ověřovač potřebuje nový kód z SMS, než vyhledávání proběhne. Už ověřené kontakty zůstávají uložené.",
    },
    result: {
      title: "Kontakty jsou hotové",
      foundOnVextr: {
        one: "{count} známý už používá Vextr",
        few: "{count} známí už používají Vextr",
        many: "{count} známého už používá Vextr",
        other: "{count} známých už používá Vextr",
      },
      friendsNote: "Kamarádi jste, až když mají uložené i tvoje číslo.",
      connectingNumbers: {
        one: "{count} uložené číslo tě teď propojuje s lidmi, kteří ho mají taky",
        few: "{count} uložená čísla tě teď propojují s lidmi, kteří je mají taky",
        many: "{count} uloženého čísla tě teď propojuje s lidmi, kteří ho mají taky",
        other: "{count} uložených čísel tě teď propojuje s lidmi, kteří je mají taky",
      },
      noneOnVextr:
        "Zatím žádný z tvých kontaktů nepoužívá Vextr. Uložená čísla tě ale už teď propojují s lidmi, kteří je mají v telefonu taky.",
      openMarket: "Otevřít trh",
      inviteFriends: "Pozvat kamarády",
    },
    nostr: {
      title: "Propojit Nostr",
      body: "Tvůj npub se neukazuje na nabídkách ani v chatech, dokud ho neodhalíš.",
      privacyNote:
        "Ověřovač tvůj npub vidí při kontrole a kdokoliv už tvůj npub zná, může zjistit, že používá Vextr. Oba adresáře tvůj npub nikdy nedostanou.",
      skip: "Přeskočit",
      signer: {
        title: "Podpisová aplikace",
        body: "Potvrď propojení v podpisové aplikaci přes odkaz nebo QR kód. Tvůj klíč do Vextr vůbec nevstoupí.",
        openSigner: "Otevřít signer",
        showQr: "Ukázat QR kód",
        pasteLink: "Vložit odkaz z podpisové aplikace",
        linkLabel: "Odkaz z podpisové aplikace",
        connect: "Připojit",
        wrongLink: "Tohle není odkaz z podpisové aplikace. Začíná na bunker://.",
        unsupported:
          "Téhle podpisové aplikaci chybí něco, co Vextr potřebuje. Zkus jinou.",
        waiting: "Čekáme na potvrzení v podpisové aplikaci...",
      },
      extension: {
        title: "Rozšíření prohlížeče",
        body: "Přihlas se přes Nostr rozšíření nainstalované v tomto prohlížeči.",
        useExtension: "Použít rozšíření",
        waiting: "Čekáme na potvrzení v rozšíření prohlížeče...",
        missing:
          "V prohlížeči jsme nenašli žádné Nostr rozšíření. Nainstaluj ho, nebo použij podpisovou aplikaci.",
      },
      key: {
        title: "Vložit klíč",
        warning:
          "Vložením nsec dáš tomuto zařízení plný přístup k téhle Nostr identitě. Pokud máš podpisovou aplikaci, raději použij ji.",
        label: "Soukromý klíč (nsec)",
        placeholder: "nsec1...",
        show: "Ukázat klíč",
        hide: "Skrýt klíč",
        connect: "Připojit klíč",
        invalidKey:
          "Tohle není platný nsec klíč. Zkontroluj, že máš zkopírovaný celý klíč začínající na nsec1.",
      },
      follows: {
        title: "Vyber ze sledovaných",
        subtitle: "Kamarády v aplikaci Vextr se stanou jen lidé, které tady vybereš.",
        mutualNote: "Kamarádi jste, až když si vyberou i tebe.",
        loading: "Načítáme lidi, které sleduješ...",
        empty: "U tohoto Nostr účtu jsme nenašli žádné sledované lidi.",
        noneOnVextr: "Nikdo z nich zatím nepoužívá Vextr.",
        searchPlaceholder: "Hledat ve sledovaných",
        selectedCount: {
          one: "Vybrán {count} člověk",
          few: "Vybráni {count} lidé",
          many: "Vybráno {count} člověka",
          other: "Vybráno {count} lidí",
        },
        addSelected: "Přidat vybrané",
      },
      directorySilent:
        "Ověřovač neodpověděl, takže se nic nezměnilo. Zkus to znovu.",
      error:
        "Nepodařilo se propojit Nostr. Zkontroluj podpisovou aplikaci a zkus to znovu.",
    },
    qr: {
      title: "Přidat přes QR kód",
      subtitle: "Propoj se napřímo, bez telefonního čísla.",
      tabs: {
        myCode: "Můj kód",
        scan: "Skenovat",
        link: "Odkaz",
      },
      nicknameLabel: "Tvoje přezdívka",
      nicknamePlaceholder: "Jak tě kamarád zná",
      nicknameHelper: "Pošle se jen tomu, kdo tento kód naskenuje.",
      expiryNote: "Platí jednou a vyprší za 15 minut.",
      friendScans: "Druhá strana na kód namíří telefon.",
      scanWithCamera: "Naskenovat kód touhle kamerou",
      orSendLink: "Nebo pošli tenhle odkaz",
      haveLink: "Mám pozvánkový odkaz",
      noCamera: "Tenhle prohlížeč nemá k dispozici kameru. Vlož místo toho odkaz.",
      newCode: "Nový kód",
      addAnother: "Přidat další",
      alreadyFriends: "Už jste kamarádi.",
      shareLink: "Sdílet odkaz",
      copyLink: "Kopírovat odkaz",
      scanPrompt: "Namiř kameru na QR kód kamaráda nebo klubu.",
      cameraDenied:
        "Přístup ke kameře je vypnutý. Povol ho v nastavení zařízení, nebo vlož kamarádův odkaz.",
      pasteLinkLabel: "Vložit odkaz od kamaráda",
      pasteLinkPlaceholder: "vextr://...",
      pasteSubmit: "Pokračovat",
      confirm: {
        title: "Přidat kontakt {name} mezi kamarády?",
        yourNicknameLabel: "Tvoje přezdívka pro druhou stranu",
        yourNicknamePlaceholder: "Jak tě zná",
        nicknameHelper: "Tvoji přezdívku dostane jen ten, koho přidáváš.",
        addButton: "Přidat kamaráda",
      },
      success: {
        title: "Kamarád přidán!",
        body: "Kontakt {name} je teď mezi tvými kamarády.",
      },
      errors: {
        invalidCode:
          "Tohle není kamarádský kód z aplikace Vextr. Popros o nový.",
        expiredCode:
          "Platnost kódu po 15 minutách vypršela. Popros kamaráda o nový kód.",
        ownCode: "Tohle je tvůj vlastní kód. Naskenuj kód někoho jiného.",
        blocked:
          "Tenhle kontakt máš zablokovaný. Nejdřív ho odblokuj v záložce Lidé.",
      },
    },
    clubConfirm: {
      title: "Přidat se do klubu {club}?",
      body: "Uvidíš nabídky sdílené v tomto klubu a můžeš do něj taky přispívat. Nikdo nevidí seznam členů, takže k nabídkám z klubů přistupuj opatrněji než k nabídkám od kamarádů.",
      relaysHeading: "Relaye, které klub přidá",
      relaysNote:
        "Vstupem se aplikace připojí k těmto relayům, aby šlo v klubu číst a přidávat nabídky.",
      join: "Vstoupit do klubu",
      decline: "Raději ne",
      errors: {
        invalidLink:
          "Tento odkaz na klub není platný. Popros o nový odkaz.",
        alreadyMember: "V klubu {club} už jsi.",
        expiredLink:
          "Tento odkaz na klub už nefunguje. Popros o novou pozvánku.",
      },
    },
  },

  market: {
    segments: {
      market: "Trh",
      myOffers: "Moje nabídky",
    },
    chips: {
      buyBitcoin: "Koupit bitcoin",
      sellBitcoin: "Prodat bitcoin",
      buyThings: "Koupit věci",
      sellThings: "Prodat věci",
      needService: "Hledám službu",
      offerService: "Nabízím službu",
    },
    searchPlaceholder: "Hledat nabídky",
    filtersButton: "Filtry",
    filtersActiveA11y: {
      one: "Filtry, {count} aktivní",
      few: "Filtry, {count} aktivní",
      many: "Filtry, {count} aktivního",
      other: "Filtry, {count} aktivních",
    },
    resultCount: {
      one: "{count} nabídka",
      few: "{count} nabídky",
      many: "{count} nabídky",
      other: "{count} nabídek",
    },
    newOffer: "Nová nabídka",
    pick: "Otevři nabídku a uvidíš ji tady",
    pickMyOffer: "Otevři některou ze svých nabídek",
    circleHiddenToast: "Okruh skrytý.",
    hiddenCircles: {
      title: "Skryté okruhy",
      body: "Nabídky, které chodí jen přes tyhle okruhy, se na trhu neukazují.",
      empty: "Žádný skrytý okruh.",
      show: "Znovu ukázat",
    },
    refreshA11y: "Obnovit nabídky",
    newOffersPill: {
      one: "{count} nová nabídka",
      few: "{count} nové nabídky",
      many: "{count} nové nabídky",
      other: "{count} nových nabídek",
    },
    sections: {
      saved: "Uložené",
      all: "Všechny nabídky",
      active: "Aktivní",
      paused: "Pozastavené",
      ended: "Ukončené",
    },
    card: {
      free: "Zdarma",
      makeOffer: "Navrhni cenu",
      priceRange: "{min} – {max}",
      upTo: "Do {max}",
      perHour: "{price} za hodinu",
      perDay: "{price} za den",
      perMonth: "{price} za měsíc",
      overMarket: "{percent} % nad trhem",
      underMarket: "{percent} % pod trhem",
      atMarket: "Tržní kurz",
      saved: "Uloženo",
      alreadyTalking: "Už píšete",
      yours: "Tvoje",
      paused: "Pozastaveno",
      ended: "Ukončeno",
      swipeSave: "Uložit",
      swipeUnsave: "Odebrat",
      swipeHide: "Skrýt",
      hiddenToast: "Nabídka skryta.",
      undo: "Vrátit",
    },
    popularCircle: {
      collapsedRow: {
        one: "{count} další přes kontakt {name}",
        few: "{count} další přes kontakt {name}",
        many: "{count} další přes kontakt {name}",
        other: "{count} dalších přes kontakt {name}",
      },
      collapsedRowCapped: {
        one: "{count} další přes kontakt {name}. Další se dnes nenačetly.",
        few: "{count} další přes kontakt {name}. Další se dnes nenačetly.",
        many: "{count} další přes kontakt {name}. Další se dnes nenačetly.",
        other: "{count} dalších přes kontakt {name}. Další se dnes nenačetly.",
      },
      moreNotLoaded: "Další nabídky přes tohle propojení se dnes nenačetly.",
      ownNumberCapped: "Další nabídky přes tvoje číslo se dnes nenačetly.",
      suggestion:
        "Přes tento kontakt chodí hodně nabídek. V záložce Lidé můžeš kontakt {name} vynechat ze svých vlastních nabídek.",
      showAll: "Ukázat vše",
      manageInPeople: "Upravit kontakt",
    },
    filters: {
      title: "Filtry",
      clearAll: "Vymazat vše",
      applyCount: {
        one: "Ukázat {count} nabídku",
        few: "Ukázat {count} nabídky",
        many: "Ukázat {count} nabídky",
        other: "Ukázat {count} nabídek",
      },
      applyZero: "Žádné odpovídající nabídky",
      connection: {
        label: "Propojení",
        all: "Vše",
        friends: "Jen kamarádi",
        friendsOfFriends: "Kamarádi kamarádů",
        clubs: "Kluby",
      },
      place: {
        label: "Místo",
        placeholder: "Město nebo oblast",
        any: "Kdekoliv",
        distance: "Do {km} km",
      },
      price: {
        label: "Cena",
        min: "Od",
        max: "Do",
        freeOnly: "Jen zdarma",
        any: "Jakákoliv cena",
      },
      payment: {
        label: "Platba",
      },
      delivery: {
        label: "Způsob",
      },
      language: {
        label: "Jazyk",
        cs: "Čeština",
        sk: "Slovenština",
        en: "Angličtina",
        other: "Jiný",
      },
      club: {
        label: "Klub",
        all: "Všechny kluby",
      },
      sort: {
        label: "Seřadit",
        newest: "Nejnovější",
        oldest: "Nejstarší",
        priceLow: "Nejlevnější",
        priceHigh: "Nejdražší",
        premiumLow: "Nejnižší přirážka",
        closest: "Nejbližší propojení",
      },
    },
    empty: {
      noPeople: {
        title: "Přidej lidi, ať vidíš nabídky",
        body: "Nabídky chodí od kamarádů, z klubů a od lidí, které znají. Přidej kontakt přes QR kód nebo odkaz, vstup do klubu, nebo propoj kontakty z telefonu.",
        action: "Přidat lidi",
      },
      noOffers: {
        title: "V tvém okruhu je ticho",
        body: "Nikdo v tvém okruhu teď nemá aktivní nabídku. Začni jako první a napiš, co chceš směnit nebo prodat.",
        action: "Nová nabídka",
      },
      allFiltered: {
        title: "Filtrům nic neodpovídá",
        body: "Zkus rozšířit oblast, cenové rozpětí nebo způsoby platby.",
        activeHeading: "Zapnuté filtry",
        removeA11y: "Zrušit filtr {filter}",
        action: "Zrušit filtry",
      },
      offline: {
        title: "Jsi offline",
        body: "Připoj se k internetu, abychom mohli načíst nabídky z tvého okruhu.",
        action: "Zkusit znovu",
      },
      loadingFirst: {
        title: "Prohledáváme tvůj okruh",
        body: "Hledáme nabídky od tvých kamarádů a společných kontaktů.",
        action: "Obnovit",
      },
      myOffers: {
        title: "Zatím bez nabídek",
        body: "Nabídni bitcoin, kolo nebo pomoc s něčím, co umíš. Uvidí to jen lidé, které vybereš.",
        action: "Nová nabídka",
      },
    },
    setupCard: {
      bringPeople: {
        title: "Přidej další lidi",
        body: "Přidej lidi přes QR kód nebo odkaz, vstup do klubu, nebo propoj kontakty z telefonu, ať máš bohatší trh.",
        action: "Přidat lidi",
      },
      recoveryPhrase: {
        title: "Zapiš si svých 12 slov",
        body: "Už tady máš věci, o které nechceš přijít. Bez těchto slov se k účtu nevrátíš, když ztratíš telefon.",
        action: "Ukázat slova",
      },
      notifications: {
        title: "Zapni si oznámení",
        body: "Ať víš, když někdo odpoví na tvoji nabídku nebo ti napíše.",
        action: "Zapnout",
      },
      firstOffer: {
        title: "Vystav první nabídku",
        body: "Trh ožije, až někdo rozloží první stánek. Zabere to necelou minutu.",
        action: "Nová nabídka",
      },
      dismissA11y: "Skrýt kartu nastavení",
    },
  },

  offerDetail: {
    title: "Nabídka",
    labels: {
      price: "Cena",
      place: "Místo",
      payment: "Platba",
      how: "Způsob",
      languages: "Jazyky",
      posted: "Přidáno",
      ends: "Končí",
      rate: "Kurz",
    },
    placeHelper: "Jen přibližná oblast, nikdy přesná adresa.",
    endsOn: "Končí {date}",
    photoA11y: "Fotka nabídky {index} z {total}",
    photos: {
      loadFrom: "Načíst fotku z {server}",
      serverNote:
        "Tahle fotka je na serveru mimo tvůj seznam. Načtením uvidí {server} tvoji IP adresu.",
      gone: "Tahle fotka už na serveru není.",
      damaged: "Tahle fotka je poškozená a nejde otevřít.",
      notLoaded: "Fotku se nepodařilo načíst.",
    },
    youGet: "Dostaneš asi",
    youGive: "Dáš asi",
    theirPrice: "Cena nabídky",
    marketNow: "Trh teď",
    rateMoves: "Množství se mění s trhem.",
    rateUnknown: "Aktuální kurz bitcoinu teď nejde načíst.",
    actions: {
      save: "Uložit nabídku",
      unsave: "Odebrat z uložených",
      hideOffer: "Skrýt nabídku",
      hideCircle: "Skrýt vše z tohoto okruhu",
      hideCircleConfirm: {
        title: "Skrýt vše z tohoto okruhu?",
        body: "Okruh: {circle}. Nabídky odtud zůstanou skryté na tvém zařízení. Nikoho to nehlásí ani neinformuje.",
        myNumber: "tvoje číslo",
        friend: "přímé spojení",
        confirm: "Skrýt okruh",
      },
    },
    connection: {
      heading: "Kudy se k tobě dostala",
      commonContacts: "Společné kontakty",
      noCommonContacts:
        "Nejsou vidět žádné společné kontakty. Než pošleš peníze nebo se potkáte, dej si zvlášť pozor.",
      clubCaution:
        "Sdíleno v klubu. Přidat se mohl kdokoliv s odkazem.",
      nobodyVouches:
        "Ukazuje to jen, kudy se k tobě nabídka dostala. Nikdo se za tohoto člověka nezaručuje.",
      askFriend: "Zeptat se kamaráda",
      askNamed: "Zeptat se: {name}",
      showMore: {
        one: "Zobrazit {count} další",
        few: "Zobrazit {count} další",
        many: "Zobrazit {count} dalšího",
        other: "Zobrazit {count} dalších",
      },
      askSheet: {
        title: "Zeptej se kamaráda",
        body: "Otevře tvoji aplikaci pro volání nebo zprávy, ať se můžeš zeptat společného kontaktu.",
        call: "Zavolat",
        message: "Napsat zprávu",
        copyMessage: "Kopírovat zprávu",
        prefill:
          "Ahoj, máš chvilku? Mám dotaz na někoho ze společných známých.",
      },
    },
    footer: {
      writeRequest: "Napsat žádost",
      whatTheySee:
        "Druhá strana uvidí zprávu a jedno vaše propojení, ne tvoje jméno.",
      requestPlaceholder: "Napiš krátkou zprávu na úvod",
      sendRequest: "Poslat žádost",
      requestEmptyError: "Před odesláním napiš alespoň krátkou zprávu.",
      requestTooLong: "Zpráva je moc dlouhá. Zkrať ji.",
      requestFailedError:
        "Žádost se nepodařilo odeslat. Zkontroluj připojení a zkus to znovu.",
      alreadyTalkingNote: "K téhle nabídce už máš otevřený chat.",
      openChat: "Otevřít chat",
      coolingDownNote: {
        one: "Tvoje minulá žádost byla zamítnutá. Znovu to můžeš zkusit za {count} den.",
        few: "Tvoje minulá žádost byla zamítnutá. Znovu to můžeš zkusit za {count} dny.",
        many: "Tvoje minulá žádost byla zamítnutá. Znovu to můžeš zkusit za {count} dne.",
        other: "Tvoje minulá žádost byla zamítnutá. Znovu to můžeš zkusit za {count} dní.",
      },
      coolingDownButton: {
        one: "Počkej {count} den",
        few: "Počkej {count} dny",
        many: "Počkej {count} dne",
        other: "Počkej {count} dní",
      },
      endedNote: "Tahle nabídka už skončila.",
      pausedNote: "Tahle nabídka je pozastavená. Může se ještě vrátit.",
      yoursNote: "Tohle je tvoje nabídka.",
      manageOffer: "Spravovat nabídku",
    },
  },

  newOffer: {
    title: "Nová nabídka",
    editTitle: "Upravit nabídku",
    preview: "Živý náhled",
    previewNote: "Každý tu uvidí svoje vlastní propojení s tebou.",
    draftRestored: "Koncept obnoven.",
    discardDraft: "Zahodit koncept",
    leaveConfirm: {
      title: "Odejít z nabídky?",
      body: "Koncept zůstane uložený v tomto zařízení, takže ho můžeš dopsat později, nebo ho rovnou zahodit.",
      keep: "Nechat koncept",
      discard: "Zahodit",
    },
    what: {
      question: "O co jde?",
      bitcoin: "Bitcoin",
      thing: "Věc",
      service: "Služba",
    },
    side: {
      question: "Máš, nebo hledáš?",
      have: "Mám",
      want: "Hledám",
    },
    summary: {
      haveBitcoin: "Prodávám bitcoin",
      wantBitcoin: "Kupuji bitcoin",
      haveThing: "Nabízím věc",
      wantThing: "Hledám věc",
      haveService: "Nabízím službu",
      wantService: "Hledám službu",
    },
    price: {
      question: "Cena",
      currency: "Měna",
      from: "Od",
      to: "Do",
      liveRate: "Kurz bitcoinu: {rate}",
      rateAge: {
        justNow: "Aktualizováno právě teď",
        minutesAgo: {
          one: "Aktualizováno před {count} minutou",
          few: "Aktualizováno před {count} minutami",
          many: "Aktualizováno před {count} minuty",
          other: "Aktualizováno před {count} minutami",
        },
        hoursAgo: {
          one: "Aktualizováno před {count} hodinou",
          few: "Aktualizováno před {count} hodinami",
          many: "Aktualizováno před {count} hodiny",
          other: "Aktualizováno před {count} hodinami",
        },
      },
      rateUnknown:
        "Aktuální kurz bitcoinu teď nejde načíst. Nabídku můžeš i tak zveřejnit s procentem nad nebo pod trhem.",
      premiumLabel: "Odchylka od trhu",
      premiumAtMarket: "Za tržní kurz",
      premiumAbove: "{percent} % nad trhem ({amount})",
      premiumBelow: "{percent} % pod trhem ({amount})",
      betterPrice: "Lepší cena",
      fasterDeal: "Rychlejší obchod",
      extremeWarning:
        "Tohle je hodně daleko od tržního kurzu. Před zveřejněním raději zkontroluj znaménko.",
      modes: {
        fixed: "Jedna cena",
        range: "Rozpětí",
        free: "Zdarma",
        makeOffer: "Navrhni cenu",
      },
      priceLabel: "Částka",
      pricePlaceholder: "0",
      unitLabel: "Cena za",
      units: {
        all: "Celou práci",
        hour: "Hodinu",
        day: "Den",
        month: "Měsíc",
      },
      percentA11y: "Procenta nad nebo pod trhem",
      errors: {
        minGreaterThanMax: "Spodní částka musí být nižší než horní.",
        invalidAmount: "Zadej platnou částku.",
      },
    },
    details: {
      question: "Slova a fotky",
      titleLabel: "Název",
      titlePlaceholder: "Co nabízíš nebo hledáš?",
      textLabel: "Podrobnosti",
      textPlaceholder: "Stav, kdy se ti to hodí, nebo cokoliv užitečného",
      noText: "Bez textu",
      bitcoinHint: "Nepovinné. Pokud cena stačí, nech prázdné.",
      charCount: "{used} / {max}",
      photosHeading: "Fotky (až 5)",
      photosHelper: "Údaje o poloze z fotek před nahráním odstraníme.",
      photoOrder:
        "Na kartě je první fotka. Pořadí změníš podržením a přetažením.",
      photoOrderMouse: "Na kartě je první fotka. Pořadí změníš přetažením.",
      dropPhotos: "Fotky sem můžeš přetáhnout nebo vložit.",
      moveEarlierA11y: "Posunout dopředu",
      moveLaterA11y: "Posunout dozadu",
      addPhoto: "Přidat fotku",
      takePhoto: "Vyfotit",
      chooseLibrary: "Vybrat z galerie",
      maxPhotos: "Můžeš přidat nejvýše 5 fotek.",
      photoTooLarge: "Tahle fotka má přes 5 MB. Vyber prosím menší.",
      photoUploadFailed:
        "Fotku se nepodařilo nahrát. Zkontroluj připojení a zkus to znovu.",
      missingTextError:
        "Napiš název nebo krátký popis, ať lidé vědí, o co jde.",
    },
    whereHow: {
      question: "Kde a jak",
      areasHeading: "Oblasti (až 3)",
      addArea: "Přidat oblast",
      areaPlaceholder: "Město nebo čtvrť",
      radiusLabel: "Okruh {km} km",
      areaHelper: "Sdílí se jen přibližná oblast, nikdy tvoje přesná adresa.",
      maxAreas: "Můžeš přidat nejvýše 3 oblasti.",
      paymentHeading: "Platba",
      languagesHeading: "Jazyky",
      remoteSafety: {
        title: "Pravidla pro obchod na dálku",
        rule1:
          "Na dálku obchoduj jen s lidmi, které znáš nebo si je ověříš přes společného kamaráda.",
        rule2:
          "Počkej, až peníze opravdu dorazí, než pošleš bitcoin nebo balík.",
        rule3: "Když na tebe někdo tlačí nebo ti cokoliv nesedí, hned skonči.",
      },
      errors: {
        selectMode: "Vyber osobně, na dálku, nebo obojí.",
        selectArea: "Pro osobní setkání přidej aspoň jednu oblast.",
        selectPayment: "Vyber aspoň jeden způsob platby.",
      },
    },
    audience: {
      question: "Kdo ji uvidí",
      friends: {
        label: "Kamarádi",
        body: "Jen lidé, kteří si přidali i tebe.",
        count: {
          one: "{count} kamarád",
          few: "{count} kamarádi",
          many: "{count} kamaráda",
          other: "{count} kamarádů",
        },
      },
      friendsOfFriends: {
        label: "Kamarádi kamarádů",
        reachWithFriends: {
          one: "{count} kamarád a lidé, které zná, plus lidé se stejnými kontakty jako ty.",
          few: "{count} kamarádi a lidé, které znají, plus lidé se stejnými kontakty jako ty.",
          many: "{count} kamaráda a lidé, které znají, plus lidé se stejnými kontakty jako ty.",
          other:
            "{count} kamarádů a lidé, které znají, plus lidé se stejnými kontakty jako ty.",
        },
        reachContactsOnly: "Lidé, kteří mají stejné kontakty jako ty.",
      },
      fewFriendsWarning:
        "Když máš míň než 5 kamarádů, snadno poznají, že je nabídka od tebe.",
      clubsHeading: "Kluby",
      clubsHelper: "Sdílet tuhle nabídku i ve vybraných klubech.",
      excludedHeading: "Vynechané kontakty",
      excludedNote:
        "Přes tyhle kontakty se nabídka nepošle, ale pořád ji můžou vidět přes jiný společný kontakt.",
      editExcluded: "Upravit",
      directoryLine:
        "Právě teď ověřovač i oba adresáře provozuje jeden provozovatel, takže může číst nabídky pro kamarády kamarádů a odhadnout, kdo je přidal.",
      directoryDetailsLink: "Podrobnosti o soukromí",
      selectAudienceError: "Než nabídku zveřejníš, vyber, kdo ji má vidět.",
    },
    publish: {
      publishButton: "Zveřejnit nabídku",
      saveChanges: "Uložit změny",
      backgroundNote:
        "Zveřejnění běží na pozadí. Aplikaci můžeš mezitím normálně používat.",
      status: {
        sending: "Odesílání {sent} z {total}",
        sent: "Odesláno",
        partialFailure: "Některé servery neodpověděly",
        retrying: "Zkoušíme znovu",
        waitingConnection: "Čeká na připojení",
      },
    },
    myOffer: {
      title: "Tvoje nabídka",
      editHint: "Klepnutím na libovolný řádek ho upravíš.",
      editHintMouse: "Kliknutím na libovolný řádek ho upravíš.",
      autoRenewNote:
        "Dokud Vextr používáš, obnovuje se automaticky. Bez aktivity vyprší {date}.",
      renew: "Prodloužit o 14 dní",
      renewed: "Prodlouženo. Bez používání skončí {date}",
      gone: "Tahle nabídka tu není.",
      audienceHeading: "Komu jde",
      requestsCount: {
        one: "{count} žádost",
        few: "{count} žádosti",
        many: "{count} žádosti",
        other: "{count} žádostí",
      },
      pause: "Pozastavit",
      resume: "Obnovit",
      end: "Ukončit nabídku",
      pauseConfirm: {
        title: "Pozastavit nabídku?",
        body: "Lidé ji přestanou vidět, dokud ji znovu neobnovíš.",
        confirm: "Pozastavit",
      },
      endConfirm: {
        title: "Ukončit tuhle nabídku?",
        body: "Ukončenou nabídku už nejde znovu otevřít. Pokud chceš jen pauzu, raději ji pozastav. Kopie už odeslané na servery vyprší do 14 dní.",
        pauseInstead: "Raději pozastavit",
        end: "Ukončit nabídku",
      },
    },
  },

  chats: {
    title: "Chaty",
    pick: "Otevři chat a uvidíš ho tady",
    searchPlaceholder: "Hledat v chatech",
    sections: {
      requests: "Žádosti",
      chats: "Chaty",
    },
    hiddenName: "Skrytý profil",
    requestAccepted: "Žádost přijata",
    closed: {
      title: "Chat je uzavřený",
      blocked: "Blokováno",
      youBlocked: "Tohoto člověka blokuješ.",
      youDeclined: "Z tvojí strany odmítnuto.",
    },
    gone: {
      title: "Tenhle chat tu není",
      body: "Možná patří k jinému účtu, nebo je odkaz neplatný.",
    },
    unreadA11y: {
      one: "{count} nepřečtená zpráva",
      few: "{count} nepřečtené zprávy",
      many: "{count} nepřečtené zprávy",
      other: "{count} nepřečtených zpráv",
    },
    empty: {
      noChats: {
        title: "Zatím žádné chaty",
        body: "Jakmile napíšeš na nějakou nabídku nebo se někdo ozve tobě, chat se ukáže tady.",
        action: "Otevřít trh",
      },
      noSearchResults: {
        title: "Žádné odpovídající chaty",
        body: "Zkus jiné slovo nebo jméno.",
        action: "Vymazat hledání",
      },
    },
    request: {
      receivedLabel: "Nová žádost",
      aboutOffer: "K tvojí nabídce",
      accept: "Přijmout",
      acceptNote: "Přijetím se otevře chat. Identity zůstanou skryté.",
      nobodyVouches:
        "Ukazuje to jen, jak jste propojení. Nikdo se za tohoto člověka nezaručuje.",
      unprovenNote:
        "Žádné propojení se neprokázalo. Vextr ví jen to, že druhá strana měla přístup k nabídce.",
      decline: "Odmítnout",
      declineSheet: {
        title: "Odmítnout žádost?",
        reasonLabel: "Důvod (nepovinný)",
        reasonPlaceholder: "Už je pryč, nehodí se termín, nebo nech prázdné",
        confirm: "Odmítnout",
      },
      sentTitle: "Čeká se na odpověď",
      sentBody: "Jakmile druhá strana žádost přijme, můžeš psát další zprávy.",
      cancelRequest: "Zrušit žádost",
      cancelConfirm: {
        title: "Zrušit tuhle žádost?",
        body: "Druhá strana uvidí, že žádost byla zrušena.",
        confirm: "Zrušit žádost",
      },
      declinedTitle: "Žádost odmítnuta",
      declinedWithReason: "Důvod: {reason}",
      declinedNoReason: "Druhá strana tuhle žádost odmítla.",
      cooldownNote: {
        one: "O tuhle nabídku můžeš znovu požádat za {count} den.",
        few: "O tuhle nabídku můžeš znovu požádat za {count} dny.",
        many: "O tuhle nabídku můžeš znovu požádat za {count} dne.",
        other: "O tuhle nabídku můžeš znovu požádat za {count} dní.",
      },
      cancelledTitle: "Žádost zrušena",
      cancelledBody: "Druhá strana tuhle žádost zrušila.",
      cancelledByYou: "Tvoje žádost je zrušená.",
      endedTitle: "Nabídka skončila",
      endedBody: "Tahle nabídka už není aktivní.",
    },
    chat: {
      you: "Ty",
      composerPlaceholder: "Napiš zprávu",
      tooLong: "Zpráva je moc dlouhá. Rozděl ji na dvě.",
      photoHelper: "Údaje o poloze před odesláním odstraníme.",
      photoFailed: "Fotku se nepodařilo načíst. Klepni pro opakování.",
      dropPhotos: "Sem přetáhni fotky",
      replyingTo: "Odpověď pro: {sender}",
      actions: {
        reply: "Odpovědět",
        react: "Reagovat",
        copy: "Kopírovat",
        deleteForBoth: "Smazat u obou",
      },
      deleteConfirm: {
        title: "Smazat u obou?",
        body: "Zpráva zmizí u tebe a pošleme žádost o smazání i druhé straně. Vextr ale nemůže zaručit, že zmizí úplně všude.",
        confirm: "Smazat",
      },
      deletedPlaceholder: "Zpráva smazána",
      status: {
        sending: "Odesílá se",
        sent: "Odesláno",
        failed: "Nepodařilo se odeslat. Klepni pro opakování.",
        failedMouse: "Nepodařilo se odeslat. Klikni pro opakování.",
      },
      viewOffer: "Zobrazit nabídku",
      noReadReceipts: "Vextr neposílá potvrzení o přečtení.",
      leaveChat: "Opustit chat",
      leaveConfirm: {
        title: "Opustit tenhle chat?",
        body: "Přestanou ti sem chodit další zprávy. Už odeslané zprávy ale zůstanou v zařízení druhé strany.",
        confirm: "Opustit",
      },
      blockPerson: "Zablokovat",
      blockConfirm: {
        title: "Zablokovat tohoto člověka?",
        body: "V tomhle chatu ti už nenapíše. Pokud máte společný kontakt, nabídky k tobě pořád můžou doputovat přes okruh toho kontaktu.",
        confirm: "Zablokovat",
      },
      youLeft: "Už nejsi v tomhle chatu.",
      otherLeft: "Druhá strana opustila tenhle chat.",
    },
    trade: {
      rowLabel: "Obchod",
      notSet: "Nenastaveno",
      changed: "Změněno",
      unchanged: "Beze změny",
      was: "Předtím {value}",
      agreeTo: "Souhlasím: {terms}",
      termsChanged:
        "Podmínky se právě změnily. Než potvrdíš souhlas, přečti si je znovu.",
      rateLine: "{rate}, asi\u00A0{amount} BTC",
      safetyBuyer:
        "Hotovost přepočítejte spolu. Předej ji, až uvidíš, že bitcoin dorazil.",
      safetySeller: "Hotovost přepočítejte spolu, než pošleš bitcoin.",
      safetyOnChain:
        "Platba on-chain trvá déle. Domluvte se, na kolik potvrzení spolu počkáte.",
      fields: {
        amount: "Částka",
        rate: "Kurz",
        place: "Místo",
        time: "Čas",
        payment: "Platba",
      },
      states: {
        nothingYet: "Domluvit detaily",
        theyProposed: "Zkontrolovat návrh",
        youProposed: "Čeká se na souhlas",
        agreed: "Domluveno",
        changed: "Změněno, potvrď znovu",
        done: "Hotovo",
      },
      pinned: {
        propose: "Chceš domluvit částku, místo, čas nebo platbu?",
        proposeAction: "Domluvit detaily",
        review: "Druhá strana navrhla podmínky obchodu.",
        reviewAction: "Zobrazit",
        waiting: "Čekáme, až druhá strana potvrdí tvůj návrh.",
        waitingAction: "Zobrazit",
        agreed: "Obchod domluven na {time}.",
        addCalendar: "Přidat do kalendáře",
        markDone: "Označit jako hotové",
        reviewChange:
          "Podmínky se po domluvě změnily. Musíte se na nich shodnout znovu.",
        reviewChangeAction: "Zkontrolovat",
      },
      sheet: {
        title: "Podmínky obchodu",
        subtitle:
          "Každá úprava vytvoří nový návrh. Obě strany musí potvrdit stejný.",
        amountPlaceholder: "Zadej částku",
        invalidAmount: "Zadej částku jako číslo, třeba 10000.",
        pricePerBitcoin: "Cena za 1 BTC",
        placePlaceholder: "Veřejné místo, nebo na dálku",
        timePlaceholder: "Vyber datum a čas",
        proposeButton: "Poslat návrh",
        agreeButton: "Souhlasím",
        changeButton: "Navrhnout změnu",
        emptyError: "Vyplň aspoň jeden údaj, než návrh pošleš.",
      },
      calendarTitle: "Schůzka",
      calendar: {
        added: "Přidáno do kalendáře.",
        denied: "Přístup ke kalendáři je vypnutý. Povol ho v nastavení zařízení.",
        unavailable: "V tomhle zařízení není žádný kalendář.",
      },
      when: {
        earlier: "O 15 minut dřív",
        later: "O 15 minut později",
        previousWeeks: "Předchozí týdny",
        nextWeeks: "Další týdny",
        past: "Tenhle čas už uplynul. Vyber pozdější.",
      },
      safety: {
        title: "Bezpečnost při setkání",
        tip1: "Potkejte se za světla na rušném veřejném místě.",
        tip2: "Než odejdeš, přepočítej hotovost nebo počkej na potvrzení platby.",
        tip3: "Řekni někomu blízkému, kam jdeš.",
      },
      doneConfirm: {
        title: "Označit obchod jako hotový?",
        body: "Potvrď až ve chvíli, kdy oba máte to, na čem jste se domluvili.",
        confirm: "Označit hotové",
      },
      done: {
        title: "Obchod je hotový!",
        body: "Díky za obchod přes Vextr.",
        endOfferPrompt: "Chceš tuhle nabídku rovnou ukončit?",
        endOffer: "Ukončit nabídku",
        keepOpen: "Nechat běžet",
      },
    },
    reveal: {
      button: "Odhalit",
      bothHidden: "Identity jsou zatím skryté",
      question: "Ukážete si, kdo jste?",
      theyAsked: "Druhá strana chce",
      yourTurn: "Teď ty",
      nothingSent: "Zatím se nic neposlalo.",
      inline: {
        name: "jméno",
        photo: "fotku",
        phone: "telefon",
        npub: "npub",
      },
      shareFields: "Poslat {fields}",
      askFor: "Požádat o {fields}",
      askLess: "Požádat jen o {fields}",
      askLessNote:
        "Pošle novou žádost, na kterou musí druhá strana odpovědět.",
      questionChanged: "Druhá strana žádost změnila. Podívej se na ni znovu.",
      signerRefused: "Podpisová aplikace to zamítla, takže se nic neposlalo.",
      signerUnreachable:
        "Podpisová aplikace neodpověděla, takže se nic neposlalo. Otevři ji a zkus to znovu.",
      notAsked: "Nebylo v žádosti",
      waitingTitle: "Čeká se na druhou stranu",
      waitingNote:
        "Možná má vypnutý telefon, nebo svoje údaje poslat nechce. Psát si můžete dál. Jakmile dorazí, ukážou se samy.",
      youSent: "Tvoje odeslané údaje",
      theirs: "Od druhé strany",
      notArrived: "Ještě nedorazilo",
      thisIs: "Tohle je {name}",
      bothSee: "Druhá strana vidí i tvoje údaje: {fields}.",
      chosenByThem: "Vlastní volba",
      askAbout: "Zeptat se: {friend}",
      askMore: "Požádat o víc",
      needsMore:
        "K přidání mezi kamarády potřebuješ ověřené telefonní číslo nebo npub.",
      alreadyFriends: "Přidáno mezi kamarády",
      backToTrade: "Zpět k obchodu",
      subtitle: "Vyber, co si vyměníte. Nic se neposílá, dokud nesouhlasíte oba.",
      fields: {
        name: "Jméno",
        nameHelper: "Vlastní volba, neověřeno",
        photo: "Fotka",
        photoHelper: "Vlastní volba, neověřeno",
        nameAndPhoto: "Jméno a fotka",
        phone: "Telefonní číslo",
        phoneHelper: "Ověřeno, pokud patří k tvému číslu",
        npub: "Nostr npub",
        npubHelper: "Ověřeno tvou Nostr identitou",
      },
      setInAccount: "Nejdřív nastav v Účtu",
      previewHeading: "Co pošleš",
      previewNote:
        "Druhá strana nejdřív uvidí jen to, jaká pole chceš vyměnit, ne samotné údaje.",
      askButton: "Požádat o odhalení",
      emptyError: "Vyber aspoň jeden údaj ke sdílení.",
      waiting: "Žádost o odhalení odeslána. Čekáme na druhou stranu.",
      incoming: {
        title: "Žádost o odhalení",
        body: "Druhá strana si chce vyměnit: {fields}.",
        accept: "Přijmout",
        chooseLess: "Vybrat méně",
        chooseLessNote:
          "Odmítne tuhle žádost a pošle zpět novou s méně údaji.",
        decline: "Odmítnout",
        declineNote: "Důvod není třeba. Nic se sdílet nebude.",
      },
      declined: "Odhalení odmítnuto. Nic se nesdílelo.",
      waitingTheirValues:
        "Tvoje údaje odešly. Údaje druhé strany ještě nedorazily.",
      revealed: {
        title: "Identity odhaleny",
        verified: "Ověřeno",
        notVerified: "Neověřeno",
        selfChosenNote: "Jméno a fotku si každý volí podle sebe.",
      },
      postReveal: {
        askFriendTitle: "Ověř si to u společného kamaráda",
        askFriendBody:
          "Než budete obchodovat, zkus se společného kamaráda zeptat na kontakt {name}.",
        askFriendButton: "Zeptat se kamaráda",
        askFriendPrefill:
          "Ahoj, znáš člověka jménem {name}? Přemýšlím, že spolu vyřídíme jednu drobnou věc.",
        addFriendTitle: "Přidat kontakt {name} mezi kamarády?",
        addFriendBody: "Uvidíte si navzájem i nabídky jen pro kamarády.",
        addFriendButton: "Přidat kamaráda",
      },
    },
  },

  people: {
    title: "Lidé",
    pick: "Vyber kontakt nebo klub",
    questionsA11y: {
      one: "{count} otázka čeká na odpověď",
      few: "{count} otázky čekají na odpověď",
      many: "{count} otázky čeká na odpověď",
      other: "{count} otázek čeká na odpověď",
    },
    searchPlaceholder: "Hledat lidi",
    noMatch: "Hledání nikdo neodpovídá.",
    friendsHeading: "Kamarádi",
    circleNote: "a lidé, které znají. Kolik jich je, nespočítá nikdo.",
    seeAll: "Zobrazit vše",
    sources: {
      phone: "Telefon",
      nostr: "Nostr",
      qr: "QR kód",
    },
    empty: {
      title: "Zatím žádní kamarádi",
      body: "Přidej lidi z kontaktů v telefonu, naskenováním QR kódu nebo přes jiný účet.",
      action: "Přidat lidi",
    },
    keyChange: {
      heading: "Čeká na tvoje potvrzení",
      title: "Má kontakt {name} nový telefon?",
      body: "K číslu kontaktu {name} se přihlásil jiný účet. Potvrď to až po ověření, ať se do tvého okruhu nedostane ukradená SIM karta.",
      nostrTitle: "{name}: nový Nostr klíč?",
      nostrBody:
        "Kontakt {name} teď používá jiný klíč. Potvrď to až po ověření.",
      confirm: "Ano, aktualizovat",
      reject: "Ne, nechat starý",
      rejectedNote:
        "Nic se nezměnilo. Tvůj okruh jsme novému účtu neposlali.",
    },
    confirmAgain: {
      title: "Potvrď znovu číslo {number}",
      taken: "Tohle číslo potvrdil i jiný účet Vextr a kamarádi teď najdou ten. Pokud je číslo tvoje, potvrď ho znovu.",
      runsOut: "Platnost potvrzení brzy skončí a sama se neprodlouží. Bez nového tě kamarádi podle tohoto čísla přestanou nacházet.",
      ended: "Platnost potvrzení skončila, takže tě kamarádi podle tohoto čísla už nenajdou.",
      nostrTitle: "Potvrď znovu svůj Nostr účet",
      nostrTaken: "Tvůj npub potvrdil i jiný účet Vextr a kamarádi teď najdou ten. Odpoj Nostr a připoj ho znovu.",
      nostrRunsOut: "Platnost potvrzení brzy skončí a sama se neprodlouží. Odpoj Nostr a připoj ho znovu.",
      nostrEnded: "Platnost potvrzení skončila, takže tě kamarádi podle npubu už nenajdou. Odpoj Nostr a připoj ho znovu.",
      confirm: "Potvrdit znovu",
      openAccount: "Otevřít účet",
      later: "Teď ne",
    },
    qrRequest: {
      lateCode:
        "Někdo použil tvůj QR kód dlouho po zobrazení a poslal tohle jméno. Přidej tenhle kontakt jen tehdy, když víš, o koho jde.",
    },
    connecting: {
      heading: "Kontakty, které tě propojují",
      subtitle:
        "Ještě nepoužívají Vextr, ale přes jejich čísla k tobě můžou chodit nabídky od společných známých.",
      count: {
        one: "{count} uložené číslo tě propojuje",
        few: "{count} uložená čísla tě propojují",
        many: "{count} uloženého čísla tě propojuje",
        other: "{count} uložených čísel tě propojuje",
      },
      searchPlaceholder: "Hledat v uložených číslech",
      leaveOut: "Vynechat",
      include: "Zahrnout",
      leaveOutNote:
        "Když kontakt vynecháš, tvoje nabídky nepůjdou přes tohle číslo. Pořád je ale může vidět přes jiný společný kontakt.",
    },
    addFriend: "Přidat kamaráda",
    inviteLink: "Pozvat odkazem",
    inviteMessage:
      "Přidej se na Vextr, tržiště mezi kamarády a lidmi, které znají: {link}",
    clubs: {
      heading: "Kluby",
      empty: {
        title: "Zatím žádné kluby",
        body: "Kluby dovolí skupině sdílet nabídky bez výměny telefonních čísel.",
        create: "Vytvořit klub",
        join: "Připojit se",
      },
      create: {
        title: "Vytvořit klub",
        nameLabel: "Název klubu",
        namePlaceholder: "Pražští cyklisté",
        linkNote:
          "Kdo má odkaz na klub, může vstoupit, a odkazy zatím nejdou vzít zpět. Sdílej ho jen s lidmi, které v klubu chceš.",
        submit: "Vytvořit klub",
        nameError: "Napiš název klubu.",
      },
      join: {
        title: "Připojit se ke klubu",
        body: "Naskenuj klubový QR kód nebo vlož pozvánkový odkaz.",
        scanQr: "Skenovat QR",
        linkLabel: "Odkaz na klub",
        linkPlaceholder: "vextr://...",
        submit: "Pokračovat",
      },
      detail: {
        membersNote:
          "Seznam členů neexistuje, protože nikdo neví, kdo všechno v klubu je.",
        shareNote:
          "Kdo má tento odkaz nebo QR kód, může vstoupit, a zatím nejde vzít zpět.",
        shareLink: "Sdílet odkaz",
        showQr: "Ukázat QR",
        leave: "Opustit klub",
      },
      leaveConfirm: {
        title: "Opustit klub {club}?",
        body: "Přestaneš vidět nabídky z tohoto klubu a tvoje nabídky v něm skončí. Ostatní se o tvém odchodu nedozví.",
        confirm: "Opustit klub",
      },
    },
    friendDetail: {
      rename: "Přejmenovat",
      notAddedYou: "Zatím tě nemá mezi kamarády",
      nicknameLabel: "Přezdívka",
      nicknamePlaceholder: "Jak si kontakt uložíš",
      leaveOutLabel: "Vynechat z mých nabídek",
      leaveOutNote:
        "Přestane dostávat tvoje nabídky napřímo a nabídky nepůjdou ani přes tohle číslo. Pořád je ale může vidět přes jiný společný kontakt nebo společný klub.",
      hiddenNote:
        "U nabídky od kamaráda uvidíš jen \"Tvůj kamarád\", nikdy který.",
      remove: "Odebrat kamaráda",
      removeConfirm: {
        title: "Odebrat kontakt {name}?",
        body: "Tvůj okruh kamarádů se obmění a aktivní nabídky se aktualizují, takže k nim kontakt {name} ztratí přímý přístup. Nabídky ale pořád můžou projít přes jiný společný kontakt. Znovu se můžete propojit novým QR kódem nebo odkazem.",
        confirm: "Odebrat",
      },
      block: "Zablokovat",
      blockConfirm: {
        title: "Zablokovat kontakt {name}?",
        body: "Kontakt {name} zmizí z kamarádů a nevrátí se, dokud ho v záložce Lidé neodblokuješ. Společný kontakt ale pořád může přenést nabídku mezi vámi.",
        confirm: "Zablokovat",
      },
    },
    blocked: {
      heading: "Blokovaní lidé",
      note: "Přímo od tebe nic nedostanou a dokud jsou blokovaní, nic je nevrátí zpátky. Po odblokování se můžete znovu propojit novým QR kódem nebo odkazem.",
      empty: "Nikdo není blokovaný.",
      unblock: "Odblokovat",
    },
    resetCircle: {
      action: "Obnovit můj okruh",
      description:
        "Použij, pokud ti jako kamarádi začnou chodit nabídky od cizích lidí.",
      confirm: {
        title: "Obnovit tvůj okruh?",
        body: "Vextr vytvoří nový okruh a pošle ho jen tvým současným kamarádům. Kdokoliv měl starý uniklý okruh, přijde o přístup.",
        confirm: "Obnovit okruh",
      },
      doneToast: "Okruh kamarádů obnoven.",
    },
  },

  account: {
    title: "Účet",
    pick: "Vyber nastavení, které chceš upravit",
    me: {
      heading: "Já",
      helper:
        "Použije se jen tehdy, když se rozhodneš odhalit identitu v chatu. Na nabídkách se nikdy neukazuje.",
      nameLabel: "Jméno",
      namePlaceholder: "Tvoje jméno",
      photoLabel: "Fotka",
      changePhoto: "Změnit fotku",
      removePhoto: "Odebrat fotku",
      phonesHeading: "Telefonní čísla",
      addPhone: "Přidat číslo",
      mainPhone: "Pošle se při odhalení",
      makeMain: "Použít při odhalení",
      verifyAgain: "Ověřit znovu",
      removePhone: "Odebrat číslo",
      removePhoneTitle: "Odebrat {number}?",
      removePhoneBody:
        "Kamarádi, které už máš, zůstanou. Číslo můžeš kdykoliv ověřit znovu.",
      verified: "Ověřeno",
      unverified: "Neověřeno",
      nostrHeading: "Nostr identita",
      connectNostr: "Propojit Nostr",
      disconnectNostr: "Odpojit",
      signerAway:
        "Podpisová aplikace neodpovídá. Otevři ji, nebo se připoj znovu.",
      viaSigner: "Připojeno přes podpisovou aplikaci",
      viaExtension: "Připojeno přes rozšíření prohlížeče",
      viaKey: "Připojeno pomocí klíče",
      disconnectConfirm: {
        title: "Odpojit Nostr?",
        body: "Tvůj npub už nepůjde odhalit v chatu. Už přidaní kamarádi ti zůstanou.",
        confirm: "Odpojit",
      },
    },
    recovery: {
      title: "Obnovovací fráze",
      backedUp: "Zálohováno",
      notBackedUp: "Nezálohováno",
      introTitle: "Zapiš si svých 12 slov",
      introBody:
        "Těchto 12 slov je jediná cesta zpět k tvému účtu. Nikdo je za tebe neumí obnovit. Napiš si je na papír, mimo internet, a nikomu je neukazuj.",
      showWords: "Ukázat slova",
      listHelper: "Zapiš si všech 12 slov v přesném pořadí.",
      screenshotNote:
        "Nedělej snímek obrazovky. Fotky se často ukládají i jinam.",
      wroteDown: "Mám zapsáno",
      confirmTitle: "Potvrď tři slova",
      confirmBody:
        "Napiš tahle tři slova ze svého papíru, ať máš jistotu, že sedí.",
      wordPrompt: "Slovo č. {number}",
      confirmButton: "Potvrdit",
      mismatchError:
        "Některé ze slov nesouhlasí. Zkontroluj svůj papír a zkus to znovu.",
      successToast: "Obnovovací fráze zálohována.",
    },
    notifications: {
      title: "Oznámení",
      masterToggle: "Povolit oznámení",
      deniedBanner: "Oznámení jsou vypnutá v nastavení zařízení.",
      browserBlocked:
        "Prohlížeč blokuje oznámení pro Vextr. Povol je v nastavení pro tenhle web.",
      types: {
        requests: "Žádosti",
        requestsHelper: "Když někdo odpoví na tvoji nabídku",
        messages: "Zprávy",
        messagesHelper: "Nové zprávy v chatu a návrhy obchodu",
        offers: "Nové nabídky",
        offersHelper: "Když se v tvém okruhu objeví odpovídající nabídky",
        friends: "Kamarádi",
        friendsHelper: "Noví kamarádi a kontrola změny telefonu",
      },
      lateNote:
        "Kontrola na pozadí běží, jen když ji systém pustí. Když je aplikace zavřená, oznámení můžou přijít i o hodiny později.",
      browserNote:
        "Oznámení chodí jen tehdy, když je Vextr otevřený v některé kartě.",
      push: {
        newRequestTitle: "Nová žádost",
        newRequestBody: "Někdo odpověděl na tvoji nabídku.",
        newMessageTitle: "Nová zpráva",
        newMessageBody: "Máš novou zprávu v aplikaci Vextr.",
        tradeUpdateTitle: "Změna v obchodu",
        tradeUpdateBody: "V chatu je nová aktualizace.",
        revealTitle: "Žádost o odhalení",
        revealBody: "Někdo si chce vyměnit údaje.",
        newOffersTitle: "Nové nabídky",
        newOffersBody: {
          one: "{count} nová nabídka v tvém okruhu.",
          few: "{count} nové nabídky v tvém okruhu.",
          many: "{count} nové nabídky v tvém okruhu.",
          other: "{count} nových nabídek v tvém okruhu.",
        },
        friendChangeTitle: "Kontrola kamaráda",
        friendChangeBody: "Ověř, jestli má kontakt {name} nový telefon.",
      },
    },
    network: {
      title: "Síť",
      intro:
        "Relaye můžou vypadávat po jednom a aplikace jede dál. Ověřovač a oba adresáře ne: odpovědět musí všechny.",
      verifier: "Ověřovač",
      verifierHelper:
        "Jednou ověří tvoje číslo nebo npub a naslepo zkontroluje, které kontakty používají Vextr.",
      operatorSees: "Co může vidět provozovatel",
      change: {
        stays: "Zůstává",
        added: "Přidáno",
        removed: "Odebráno",
      },
      kinds: {
        directory: "adresář",
        relay: "Nostr relay",
        syncRelay: "synchronizační relay",
        photoServer: "fotkový server",
        priceSource: "zdroj kurzu",
      },
      nostrRelays: "Nostr relaye",
      nostrRelaysHelper: "Přenášejí šifrované nabídky a zprávy.",
      syncRelays: "Synchronizační relaye",
      syncRelaysHelper: "Synchronizují tvoje šifrovaná data mezi zařízeními.",
      directories: "Adresáře",
      directoriesHelper:
        "Každý drží polovinu tajemství za okruhy kamarádů kamarádů. Ani jeden nedostane tvoje číslo.",
      photoServers: "Fotkové servery",
      photoServersHelper: "Ukládají šifrované fotky z nabídek a chatů.",
      priceSources: "Zdroje kurzů",
      priceSourcesHelper: "Dodávají aktuální kurz bitcoinu.",
      status: {
        connected: "Připojeno",
        connecting: "Připojování",
        offline: "Nedostupné",
        error: "Chyba",
      },
      recommendedTag: "Doporučené",
      add: "Přidat",
      remove: "Odebrat",
      resetRecommended: "Vrátit doporučené",
      addModal: {
        title: "Přidat: {kind}",
        addressLabel: "Adresa",
        addressPlaceholder: "https:// nebo wss://",
        checking: "Ověřujeme adresu...",
        submit: "Přidat",
        invalidUrl: "Zadej platnou adresu začínající na https:// nebo wss://.",
        alreadyAdded: "Tahle adresa už v seznamu je.",
        unreachable:
          "Na tuhle adresu se nejde připojit. Zkontroluj překlepy a zkus to znovu.",
        unsupported:
          "Tento server neodpověděl ve formátu, který Vextr podporuje.",
        otherVerifier:
          "Tenhle adresář neuznává tvůj ověřovač, takže by ti neodpovídal.",
        sameDirectory: "Tenhle adresář už máš pod jinou adresou.",
      },
      removeConfirm: {
        title: "Odebrat {address}?",
        body: "Kdykoliv ji můžeš přidat zpátky nebo vrátit doporučený seznam.",
        confirm: "Odebrat",
      },
      resetConfirm: {
        title: "Vrátit doporučené?",
        body: "Tvůj vlastní seznam se nahradí doporučeným výchozím nastavením.",
        confirm: "Obnovit",
      },
      directoriesInfo: {
        matchingNotice:
          "Lidé se potkají jen tehdy, když používají stejný ověřovač a adresáře. Jejich změna znovu ověří tvoje kontakty.",
        singleOperatorTruth:
          "Právě teď ověřovač i oba výchozí adresáře provozuje jeden provozovatel. Může spočítat kontaktní okruhy a číst nabídky pro kamarády kamarádů.",
        singleOperatorAuthor:
          "Když vidí, ve kterých okruzích je stejná nabídka, může poznat, z čích kontaktů pochází, a tak určit autora. Žádný z adresářů tvoje číslo nedostane a jeden adresář sám žádný okruh nespočítá. Oba adresáře dohromady, nebo nepoctivý ověřovač, který si vymyslí čísla a zeptá se obou, ale pořád můžou spočítat okruhy a číst nabídky pro kamarády kamarádů.",
        relaysNotice:
          "Nabídky a okruhy půjdou i přes jeho relaye: {relays}",
        changeConfirmTitle: "Změnit adresáře?",
        changeConfirmBody:
          "Tvoje kontakty se znovu ověří a potkáš jen lidi, kteří používají stejné adresáře. Nový kód z SMS není potřeba.",
        changeConfirmButton: "Použít změny",
      },
    },
    preferences: {
      appearance: "Vzhled",
      system: "Podle systému",
      light: "Světlý",
      dark: "Tmavý",
      currency: "Měna",
      czk: "CZK",
      eur: "EUR",
      usd: "USD",
      language: "Jazyk",
      en: "English",
      cs: "Čeština",
      sk: "Slovenčina",
    },
    about: {
      helpTitle: "Nápověda a jak to funguje",
      helpItems: {
        circles: {
          title: "Jak fungují okruhy",
          body: "Nabídky chodí přes vzájemné kamarády, společné kontakty z telefonu nebo kluby. Řádek propojení říká jen, kudy nabídka přišla, ne že se za někoho někdo zaručuje.",
        },
        offers: {
          title: "Jak fungují nabídky",
          body: "Každá nabídka má jiný skrytý obrázek, takže vypadá jako jiný člověk. Lidé, se kterými máš víc společných kontaktů, ale můžou přesto uhodnout, že jde o tebe. Z fotek se před nahráním smaže poloha a zašifrují se.",
        },
        reveal: {
          title: "Jak funguje odhalení",
          body: "Tvoje identita v chatu zůstává skrytá, dokud se obě strany neshodnou, které údaje si vymění. Jméno a fotku si každý volí podle sebe.",
        },
        recovery: {
          title: "Jak funguje obnova",
          body: "Tvých 12 slov obnoví účet i zašifrovaná synchronizovaná data. Bez nich účet nikdo neobnoví.",
        },
      },
      privacyTitle: "Soukromí",
      privacyIntro: "Co kdo vidí a co nevidí.",
      privacyParties: {
        otherUsers: {
          title: "Ostatní lidé používající Vextr",
          body: "Ostatní vidí jen to, kudy se k nim nabídka dostala, nikdy tvoje jméno, fotku ani číslo, dokud si je oba neodhalíte. Společné kontakty nebo méně než 5 kamarádů ale můžou stačit k tomu, aby poznali, kdo ji přidal.",
          extra:
            "Dva kamarádi, kteří tě znají pod různými údaji, třeba podle čísla a podle npub, můžou zjistit, že oba patří tobě. Kdokoliv má tvoje číslo a volný limit vyhledávání, může zjistit, že používáš Vextr, nebo číst okruh toho čísla.",
        },
        smsProvider: {
          title: "Poskytovatel SMS (Prelude)",
          body: "Prelude vidí tvoje telefonní číslo při odesílání ověřovacího kódu a nestanovuje pevnou dobu, kdy ho smaže.",
        },
        verifier: {
          title: "Ověřovač",
          body: "Ověřovač ověří tvoje telefonní číslo jedním kódem z SMS přes Prelude, nebo ověří tvůj npub. Číslo ani npub po kontrole neukládá, drží si jen zakódované počítadlo pro limity. Dokáže zjistit, která čísla používají Vextr, a odpovídá, které z tvých kontaktů Vextr používají, aniž vidí, na koho se ptáš.",
        },
        directories: {
          title: "Adresáře",
          body: "Oba adresáře tvoje telefonní číslo ani npub nikdy nedostanou. Každý drží polovinu tajemství za okruhy kamarádů kamarádů a vidí jen zaslepené dotazy a zakódovaná potvrzení. Jeden adresář sám žádný okruh nespočítá.",
          extra:
            "Oba adresáře dohromady, nebo nepoctivý ověřovač, který si vymyslí čísla a zeptá se obou, můžou spočítat kontaktní okruhy, číst nabídky pro kamarády kamarádů a odhadnout, kdo je přidal. Právě teď všechny tři provozuje jeden provozovatel.",
        },
        relays: {
          title: "Relaye",
          body: "Relaye přenášejí šifrované nabídky a zprávy a jejich obsah nepřečtou. Vidí tvoji IP adresu, na jaké adresy se připojení ptá a na jaké posílá. Dotazované adresy se časem nemění a fungují jako adresář pod přezdívkami, zatímco odesílání ukáže, které připojení zveřejnilo nabídku a které dvě chatovací adresy spolu mluví. VPN nebo Tor skryje jen tvoji IP adresu.",
        },
        photoServers: {
          title: "Fotkové servery",
          body: "Z fotek se odstraní poloha a před nahráním se zašifrují. Fotkové servery ukládají jen šifrované soubory, ale vidí jejich velikost, čas nahrání a tvoji IP adresu. Když fotku odebereš nebo její nabídka skončí, Vextr je požádá o smazání.",
        },
        sync: {
          title: "Synchronizační relaye",
          body: "Tvoje kontakty, chaty, nabídky a nastavení se před synchronizací zašifrují tvými 12 obnovovacími slovy. Synchronizační relaye obsah nikdy nevidí, jen tvoji IP adresu, časování a přibližnou velikost dat.",
        },
      },
      licences: "Open source licence",
      showLicence: "Zobrazit licenci: {name}",
      version: "Verze {version}",
      diagnosticsTitle: "Exportovat diagnostiku",
      diagnosticsHelper:
        "Vytvoří technický výpis bez osobních údajů, kontaktů a zpráv.",
      diagnosticsButton: "Exportovat",
      diagnosticsSuccess: "Diagnostika je připravená ke sdílení.",
      diagnosticsError:
        "Diagnostiku se nepodařilo vytvořit. Zkus to prosím znovu.",
    },
    deleteAccount: {
      action: "Smazat účet",
      confirmTitle: "Smazat tvůj účet?",
      confirmBody:
        "Tím ukončíš aktivní nabídky, opustíš kluby a smažeš data z tohoto zařízení. Nelze ale zaručit smazání kopií, které už jsou na relayích nebo v zařízeních jiných lidí. Bez svých 12 slov účet znovu neobnovíš.",
      confirmInputLabel: "Pro potvrzení napiš {word}",
      confirmWord: "SMAZAT",
      confirmButton: "Smazat účet",
      offersNotEnded:
        "Žádný relay nepřijal zprávy pro ukončení tvých nabídek. Pokud účet přesto smažeš, můžou zůstat viditelné až 14 dní.",
      deleteAnyway: "Přesto smazat",
    },
  },

  everywhere: {
    appTooOld: {
      title: "Aktualizuj Vextr",
      body: "Data v tomhle zařízení uložila novější verze. Pro otevření aktualizuj Vextr.",
      action: "Aktualizovat",
    },
    storageFailed: {
      title: "Data aplikace nejdou otevřít",
      action: "Restartovat Vextr",
    },
    offlineBanner: {
      title: "Jsi offline",
      body: "Změny se zařadily do fronty a odešlou se, jakmile se připojíš.",
    },
    queuedWrites: {
      label: "Čeká na připojení",
      count: {
        one: "{count} změna čeká na odeslání",
        few: "{count} změny čekají na odeslání",
        many: "{count} změny čeká na odeslání",
        other: "{count} změn čeká na odeslání",
      },
    },
    anotherTab: {
      title: "Vextr je otevřený v jiné záložce",
      body: "Používej vždy jen jednu záložku, ať zůstanou tvoje data v souladu.",
      action: "Použít tuhle záložku",
    },
    temporaryStorage: {
      title: "Dočasné úložiště prohlížeče",
      body: "Anonymní okno může po zavření smazat tvoje data. Zapiš si svých 12 slov nebo přejdi do běžného okna.",
      action: "Ukázat slova",
    },
    shortcuts: {
      title: "Klávesové zkratky",
      singleKey: "Zkratky jednou klávesou",
      newLine: "Nový řádek ve zprávě",
      moveInList: "Pohyb v seznamu",
    },
    errors: {
      network: "Připojení selhalo. Zkontroluj internet a zkus to znovu.",
      unexpected:
        "Tady se něco pokazilo. Zkus to znovu, případně restartuj Vextr.",
      rateLimited: "Teď bylo moc požadavků. Počkej minutu a zkus to znovu.",
      wrongClock:
        "Tohle zařízení má špatný čas. Zapni automatické nastavení, jinak tvoje zprávy nedorazí.",
      storageFull:
        "V zařízení dochází místo. Uvolni trochu prostoru a zkus to znovu.",
      notPicture: "Tenhle soubor není obrázek.",
      cameraDenied:
        "Přístup k fotoaparátu je vypnutý. Povol ho v nastavení zařízení.",
      tooLong: "Moc dlouhé. Vejde se nejvýše 60 znaků.",
    },
  },
};
