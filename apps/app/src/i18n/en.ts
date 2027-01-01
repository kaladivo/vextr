export type Plural = {
  readonly one?: string;
  readonly few?: string;
  readonly many?: string;
  readonly other: string;
};

type PluralKey = keyof Plural;

type Widen<T> = T extends string
  ? string
  : [keyof T] extends [PluralKey]
    ? T extends { readonly other: string }
      ? Plural
      : { readonly [K in keyof T]: Widen<T[K]> }
    : { readonly [K in keyof T]: Widen<T[K]> };

export const en = {
  nav: {
    market: "Market",
    chats: "Chats",
    people: "People",
    account: "Account",
    a11y: {
      marketTab: "Market tab",
      chatsTab: "Chats tab",
      peopleTab: "People tab",
      openAccount: "Open account",
    },
  },

  common: {
    actions: {
      back: "Back",
      close: "Close",
      cancel: "Cancel",
      done: "Done",
      save: "Save",
      edit: "Edit",
      delete: "Delete",
      retry: "Try again",
      continue: "Continue",
      skip: "Skip",
      search: "Search",
      clear: "Clear",
      share: "Share",
      open: "Open",
      copy: "Copy",
      copied: "Copied",
      confirm: "Confirm",
      yes: "Yes",
      no: "No",
      learnMore: "Learn more",
      openSettings: "Open settings",
    },
    a11y: {
      back: "Go back",
      close: "Close screen",
      search: "Search",
      clearSearch: "Clear search",
      filters: "Open filters",
      moreOptions: "More options",
      saveOffer: "Save offer",
      unsaveOffer: "Remove from saved",
      addPhoto: "Add photo",
      removePhoto: "Remove photo",
      sendMessage: "Send message",
      attachPhoto: "Attach photo",
      reply: "Reply to message",
      copy: "Copy to clipboard",
      share: "Share",
      scanQr: "Scan QR code",
      showQr: "Show QR code",
      dismiss: "Dismiss",
      editField: "Edit {field}",
      skipToContent: "Skip to content",
      previousPhoto: "Previous photo",
      nextPhoto: "Next photo",
      newestMessage: "Go to newest message",
    },
    place: {
      notFound: "No place with this name.",
    },
    connection: {
      hasYourNumber: "Has your number",
      sharedContact: "You both have {name}'s number",
      sharedContacts: "You both have numbers of {first} and {second}",
      friendOfFriend: "Also a friend of {name}",
      friendsInCommon: "Friends in common: {first}, {second}",
      directFriend: "Your friend",
      club: "In {club}",
      requestDirectFriend: "One of your friends",
      requestSharedContact: "Is {name}, or has {name}'s number",
      requestFriendOfFriend: "{name} or a friend of theirs",
      requestClub: "In {club}",
      requestUnproven: "No proven connection",
      nobodyVouches:
        "This only shows how the offer reached you. Nobody vouches for this person.",
      more: {
        one: "+{count} more",
        other: "+{count} more",
      },
      moreNumbers: {
        one: "+{count} shared number",
        other: "+{count} shared numbers",
      },
    },
    age: {
      today: "Today",
      thisWeek: "This week",
      lastWeek: "Last week",
      weeksAgo: {
        one: "{count} week ago",
        other: "{count} weeks ago",
      },
      older: "Earlier",
    },
    payment: {
      cash: "Cash",
      lightning: "Lightning",
      onChain: "On-chain",
      other: "Other",
    },
    offerType: {
      bitcoin: "Bitcoin",
      thing: "Thing",
      service: "Service",
    },
    delivery: {
      inPerson: "In person",
      remote: "Remote",
      both: "In person or remote",
    },
    side: {
      sells: "Sells",
      buys: "Buys",
      offers: "Offers",
      needs: "Needs",
      givesAway: "Gives away",
    },
  },

  start: {
    welcome: {
      title: "Vextr",
      headline: "Trade bitcoin privately.\nOn your own terms.",
      promise:
        "Buy and sell bitcoin for cash, plus things and services, with people you know.",
      note: "No sign-up form, no phone number needed. Your device starts fresh on its own.",
      getStarted: "Get started",
      alreadyUse: "I already use Vextr",
      haveAccount: "I have an account",
    },
    rules: {
      title: "Before you start",
      intro: "Vextr is a market among friends and the people they know. Some things have no place here:",
      items: {
        illegal: "Anything illegal or stolen",
        weaponsDrugs: "Weapons, ammunition, drugs, prescription medicines, tobacco, and vapes",
        sexual: "Sexual content and services",
        children: "Anything that harms or exploits children",
        harassment: "Threats, hate, and harassment",
        scams: "Scams and false descriptions",
      },
      noTolerance: "We do not tolerate offers or people that break these rules. Report them, and block anyone who bothers you. Nobody checks offers before you see them.",
      age: "Vextr is for people aged 18 or older.",
      agree: "I agree",
      privacyLink: "Privacy policy",
    },
    restore: {
      title: "Restore your account",
      body:
        "Paste your Vextr recovery key, or let your password manager fill it in. Never enter an nsec or the words that protect your bitcoin here.",
      label: "Recovery key",
      placeholder: "vextr1...",
      helper: "Nothing is sent to anyone until your saved data finishes loading.",
      lostDevice: "A lost device keeps your account. Vextr cannot log it out remotely.",
      show: "Show",
      hide: "Hide",
      paste: "Paste",
      submit: "Restore",
      errors: {
        invalid:
          "That is not a valid recovery key. Check that you pasted the full key starting with vextr1, with no typos, then try again.",
      },
    },
    loading: {
      title: "Getting your data",
      body: "Checking sync servers for your friends, offers, and chats. Nothing is sent while you wait.",
      found: {
        title: "Welcome back!",
        body: "Your synced data is back on this device.",
        friends: {
          one: "{count} friend",
          other: "{count} friends",
        },
        offers: {
          one: "{count} offer",
          other: "{count} offers",
        },
        chats: {
          one: "{count} chat",
          other: "{count} chats",
        },
        openMarket: "Open market",
      },
      nothingFound: {
        title: "Nothing found yet",
        body: "Sync servers have not returned saved data for this recovery key yet. Wait longer if you used Vextr elsewhere. Starting fresh cannot restore old offers, chats, clubs, blocks, or excluded contacts, and old offers may stay visible for up to 4 weeks without answers.",
        keepWaiting: "Keep waiting",
        startFresh: "Start fresh",
      },
      reviewContacts: {
        title: "Choose your people again",
        body:
          "Your earlier blocks could not be restored, so nobody is selected. Your offers go only through people you choose now, and friends you leave out are removed.",
        button: "Choose people",
        pickerNote:
          "Everyone you do not choose stays left out, and any friends among them are removed.",
        skip: "Continue without anyone",
        removeConfirm: {
          title: {
            one: "Remove {count} friend?",
            other: "Remove {count} friends?",
          },
          body: "Anyone you did not choose stops getting your direct offers. To reconnect later, use a new QR code or link.",
          confirm: "Remove",
        },
      },
      error: {
        title: "Could not reach sync servers",
        body: "Check your internet connection and try again. Nothing has been sent.",
        retry: "Try again",
      },
    },
  },

  bringPeople: {
    choose: {
      title: "Bring people",
      subtitle: "One friend is enough to start. You do not need a phone number.",
      skip: "Not now",
      phone: {
        title: "Phone contacts",
        needs: "Optional. Uses your number and one text code.",
        gives:
          "Finds people you know on Vextr and connects you through saved contacts",
      },
      nostr: {
        title: "Nostr",
        needs: "Needs a signer app, browser extension, or key",
        gives: "Lets you add people you know from Nostr",
      },
      qr: {
        title: "Add a friend",
        needs: "No phone number needed",
        gives: "With a QR code when you are together, with a link when you are not",
      },
      club: {
        title: "Join a club",
        gives: "Shows you what a whole group offers",
        needs: "Needs a club link or QR code",
      },
    },
    phone: {
      title: "Confirm a phone number",
      whoSees: "Who sees your number",
      privacyNotice:
        "Prelude sends your one text code for the verifier, so Prelude sees your phone number and gives no fixed time for deleting it.",
      directoryNotice:
        "The verifier sees your number while checking it and does not store it, keeping only a coded limit counter. It can tell which numbers use Vextr, and checks your contacts without seeing who you ask about. The two directories never get your number.",
      countryLabel: "Country",
      countryHelper: "Pick your country, or start with +.",
      countrySearch: "Name or code",
      noCountry: "No country matches. Try its code, such as +49.",
      numberLabel: "Phone number",
      submit: "Send code",
      confirmSend: {
        title: "Send code to {number}?",
        body: "Check the digits before we send the text message.",
        confirm: "Send code",
        edit: "Edit number",
      },
      errors: {
        invalidNumber:
          "That is not a mobile number of this country. Check the digits and the country.",
        countryNotSupported:
          "We do not send codes to this country yet. Add friends by QR code or Nostr instead.",
      },
    },
    smsCode: {
      title: "Enter the code",
      body: "We sent a 6-digit code to {number}.",
      label: "6-digit code",
      placeholder: "000000",
      submit: "Verify",
      resendIn: "Send again in {seconds}s",
      resendInMinutes: "Send again in {minutes} min",
      resend: "Send new code",
      changeNumber: "Change number",
      errors: {
        wrongCode: "That code did not match. Check the message and try again.",
        tooManyTries:
          "Too many wrong tries for this code. Request a new code to continue.",
        expired: "That code expired. Request a new code.",
        smsUnavailable:
          "Text messages are unavailable right now. Wait a few minutes and try again, or add friends by QR code.",
        tooManyCodes:
          "Too many codes were requested for this number, maybe not by you. Wait a while, or add friends by QR code.",
        dailyLimit:
          "The daily text message limit has been reached. Try again tomorrow, or add friends by QR code.",
        network:
          "Could not verify the code because of a connection problem. Check your internet and try again.",
      },
    },
    contacts: {
      explainer: {
        title: "Find people you know",
        body: "Vextr checks which saved numbers use Vextr and connects you through shared contacts. Names are never sent in the lookup, and numbers are coded before lookup.",
        skip: "Skip for now",
      },
      picker: {
        title: "Choose contacts",
        subtitle:
          "Everyone is selected by default. Turn off anyone you want to leave out. Your choices are remembered.",
        searchPlaceholder: "Search contacts",
        selectedCount: {
          one: "{count} contact selected",
          other: "{count} contacts selected",
        },
        select: {
          one: "Select {count} contact",
          other: "Select {count} contacts",
        },
        leaveOut: {
          one: "Leave out {count} contact",
          other: "Leave out {count} contacts",
        },
        leftOut: "Left out",
        includeA11y: "Include {name}",
        submit: "Continue",
      },
      denied: {
        title: "Contacts access is off",
        body: "Vextr cannot read your address book without permission. Turn it on in device settings, or add friends by QR code.",
        openSettings: "Open settings",
        useQr: "Use QR code",
      },
      limited: {
        title: "Limited contacts access",
        body: "Vextr only sees the contacts you selected. You can allow more in device settings any time.",
        manage: "Manage access",
      },
      noneFound: {
        title: "No phone numbers found",
        body: "None of your contacts had a usable phone number. Add numbers on your device or connect by QR code.",
        useQr: "Use QR code",
        retry: "Try again",
      },
      web: {
        title: "Add contacts",
        body: "Pick a .vcf contacts file exported from your phone, or type phone numbers below.",
        bodySideBySide:
          "Pick a .vcf contacts file exported from your phone, or type phone numbers.",
        dropTitle: "Drop your .vcf file here",
        staysLocal: "The file is read on this computer and is not uploaded.",
        howToExport: "How to export contacts",
        howIphone: "Open Contacts, tap Lists, hold a list and choose Export.",
        howAndroid: "Open Contacts, tap Organize, then Export to file.",
        howMove:
          "Then move the file to this computer. It holds all your contacts, so delete any spare copies.",
        pickFile: "Choose .vcf file",
        manualHeading: "Type numbers",
        manualLabel: "Phone numbers",
        manualPlaceholder: "+420 777 123 456",
        manualHelper:
          "Put one number per line. Add a comma and a label if you want, like +420 777 123 456, Bike shop.",
        submit: "Continue",
        invalidFile:
          "Could not read that file. Export a standard .vcf contacts file and try again.",
        invalidNumbers:
          "Check the format of these numbers and try again: {numbers}.",
      },
    },
    lookup: {
      title: "Looking up contacts",
      progress: "Checked {done} of {total}",
      backgroundBody:
        "This runs in the background. You can browse while it finishes.",
      backgroundButton: "Run in background",
      directoryWaiting: {
        title: "Waiting for servers",
        body: "The verifier and both directories must all answer before lookup can finish, so results stay complete.",
        retry: "Try again",
      },
      quotaReached: {
        title: "Lookup limit reached",
        body: "You have used your contact lookup allowance for now. More unlocks every week, and contacts already checked stay saved.",
        tooManyNew:
          "The daily limit for new numbers has been reached. Checking will resume on its own, and contacts already checked stay saved.",
        moreAt: "More from {when}",
        continue: "Continue",
      },
      newCodeNeeded:
        "The verifier needs a fresh text code before lookup can run. Contacts already checked stay saved.",
    },
    result: {
      title: "Contacts ready",
      foundOnVextr: {
        one: "{count} person you know is on Vextr",
        other: "{count} people you know are on Vextr",
      },
      friendsNote:
        "You become friends once they have your number saved too.",
      connectingNumbers: {
        one: "{count} saved number now connects you to people who share it",
        other: "{count} saved numbers now connect you to people who share them",
      },
      noneOnVextr:
        "None of your contacts are on Vextr yet. Your saved numbers still connect you to people who share them.",
      openMarket: "Open market",
      inviteFriends: "Invite a friend",
    },
    nostr: {
      title: "Connect Nostr",
      body: "Your npub is not shown on offers or in chats unless you reveal it.",
      privacyNote:
        "The verifier sees your npub while checking it, and anyone who already has your npub can check that it uses Vextr. The two directories never get your npub.",
      skip: "Skip",
      signer: {
        title: "Signer app",
        body: "Approve with your signer app by link or QR code. Your key stays out of Vextr.",
        openSigner: "Open signer",
        showQr: "Show QR code",
        pasteLink: "Paste a signer link",
        linkLabel: "Signer link",
        connect: "Connect",
        wrongLink: "That is not a signer link. It starts with bunker://.",
        unsupported: "This signer lacks something Vextr needs. Try another one.",
        waiting: "Waiting for approval in your signer app...",
      },
      extension: {
        title: "Browser extension",
        body: "Connect using a Nostr extension in this browser.",
        useExtension: "Use extension",
        waiting: "Waiting for approval in your browser extension...",
        missing:
          "No Nostr browser extension found. Install one or use a signer app instead.",
      },
      key: {
        title: "Paste a key",
        warning:
          "Pasting an nsec gives this device full access to that Nostr identity. Use a signer app if you can.",
        label: "Private key (nsec)",
        placeholder: "nsec1...",
        show: "Show key",
        hide: "Hide key",
        connect: "Connect key",
        invalidKey:
          "That is not a valid nsec key. Check that you copied the full key starting with nsec1.",
      },
      follows: {
        title: "Pick people from Nostr",
        subtitle: "Choose from people you follow or have in a private list. Only those you choose become friends on Vextr.",
        mutualNote: "You become friends once they pick you too.",
        loading: "Loading people from Nostr...",
        empty: "No people found for this Nostr account.",
        noneOnVextr: "None of them are on Vextr yet.",
        searchPlaceholder: "Search people",
        selectedCount: {
          one: "{count} person selected",
          other: "{count} people selected",
        },
        addSelected: "Add selected",
        noAnswer: "The Nostr relays did not answer. Try again.",
        showPictures: "Show Nostr photos",
        picturePrivacy: "These servers will see your IP address and which photos you load, including photos of people on private lists.",
        privateLists: {
          opening: "If your signer asks, let it open your private lists.",
          notOpened: "Your private lists could not be opened.",
        },
        linky: {
          action: "Find Linky contacts",
          note: "Two Linky relays will see your npub, and that it comes from the same internet address as Vextr.",
          found: "Your Linky contacts are in the list.",
          nothing: "No Linky contacts found for this npub.",
          noAnswer: "The Linky relays did not answer. Try again.",
        },
      },
      directorySilent:
        "The verifier did not answer, so nothing changed. Try again.",
      error: "Could not connect to Nostr. Check your signer and try again.",
    },
    qr: {
      title: "Add a friend",
      subtitle: "Show your code or scan theirs. Far apart? Send a link.",
      tabs: {
        myCode: "My code",
        scan: "Scan",
        link: "Paste link",
      },
      nicknameLabel: "Your name",
      nicknamePlaceholder: "How your friend knows you",
      nicknameHelper: "Friends you add see it, and people you reveal it to. Never shown on offers.",
      createCodeNote: "Next you get a QR code and a link to send.",
      expiryNote: "Works with any phone camera. For one friend, for one day.",
      friendScans: "Your friend points their phone at this code.",
      scanWithCamera: "Scan their code with this camera",
      orSendLink: "Or send this link",
      haveLink: "Paste a friend's link",
      noCamera: "This browser has no camera available. Paste a link instead.",
      newCode: "New code",
      createCode: "Create my code",
      addAnother: "Add another",
      alreadyFriends: "You and {name} are friends",
      shareLink: "Share my link",
      copyLink: "Copy my link",
      scanPrompt: "Point the camera at a friend's or club's QR code.",
      cameraDenied:
        "Camera access is off. Allow camera access in device settings, or paste a friend link instead.",
      cameraBlocked:
        "Allow the camera for this page in your browser, or paste a friend's link.",
      pasteLinkLabel: "Friend's link",
      pasteLinkPlaceholder: "https://...",
      pasteSubmit: "Check link",
      confirm: {
        title: "Add {name} as a friend?",
        yourNicknameLabel: "Name you save them under",
        myNicknameLabel: "Your name",
        addButton: "Add friend",
      },
      waiting: {
        title: "Waiting for {name}",
        body: "You will be friends once {name} opens Vextr. If that does not help, ask for a new link. Each link works for one person.",
        pasteNew: "Paste a new link",
      },
      success: {
        title: "Friend added!",
        body: "{name} is now in your friend list.",
      },
      app: {
        question: "Do you have the Vextr app on this phone?",
        open: "Open the app",
      },
      errors: {
        invalidCode: "This is not a Vextr invite. Ask your friend for their code or link.",
        expiredCode: "This invite expired after one day. Ask your friend for a new one.",
        noLink: "Open your invitation link again.",
        ownCode: "That is your own code. Scan a friend's code instead.",
        blocked: "You blocked this person. Unblock them in People first.",
      },
    },
    clubConfirm: {
      title: "Join {club}?",
      body: "You will see offers shared in this club and can post to it too. Nobody sees a member list, so treat club offers with more care than offers from friends.",
      relaysHeading: "Servers this club adds",
      relaysNote:
        "Joining connects your app to these servers so you can read and post in the club.",
      join: "Join club",
      decline: "No thanks",
      errors: {
        invalidLink:
          "This club link is not valid. Ask the person who shared it for a new one.",
        alreadyMember: "You are already in {club}.",
        expiredLink:
          "This club link no longer works. Ask for a fresh invite link.",
      },
    },
  },

  market: {
    segments: {
      market: "Market",
      myOffers: "My offers",
    },
    chips: {
      buyBitcoin: "Buy bitcoin",
      sellBitcoin: "Sell bitcoin",
      buyThings: "Buy things",
      sellThings: "Sell things",
      needService: "Need a service",
      offerService: "Offer a service",
    },
    searchPlaceholder: "Search offers",
    filtersButton: "Filters",
    filtersActiveA11y: {
      one: "Filters, {count} active",
      other: "Filters, {count} active",
    },
    resultCount: {
      one: "{count} offer",
      other: "{count} offers",
    },
    newOffer: "New offer",
    pick: "Open an offer to see it here",
    pickMyOffer: "Open one of your offers to see it here",
    circleHiddenToast: "Circle hidden.",
    hidden: {
      title: "Hidden",
      circlesHeading: "Hidden circles",
      circlesBody: "Offers that arrive only through these circles stay off your market.",
      offersHeading: "Hidden offers",
      empty: "Nothing is hidden.",
      youHid: "You hid it",
      youReported: "You reported it",
      reportedBy: {
        one: "Reported by {count} person: {reason}",
        other: "Reported by {count} people: {reason}",
      },
      showAgain: "Show again",
    },
    refreshA11y: "Refresh offers",
    loadingMore: "Loading more",
    newOffersPill: {
      one: "{count} new offer",
      other: "{count} new offers",
    },
    sections: {
      saved: "Saved",
      all: "All offers",
      active: "Active",
      paused: "Paused",
      ended: "Ended",
    },
    card: {
      free: "Free",
      makeOffer: "Make an offer",
      priceRange: "{min} – {max}",
      upTo: "Up to {max}",
      perHour: "{price} per hour",
      perDay: "{price} per day",
      perMonth: "{price} per month",
      overMarket: "{percent}% over market",
      underMarket: "{percent}% under market",
      atMarket: "Market rate",
      saved: "Saved",
      alreadyTalking: "Already talking",
      yours: "Yours",
      paused: "Paused",
      ended: "Ended",
      swipeSave: "Save",
      swipeUnsave: "Unsave",
      swipeHide: "Hide",
      hiddenToast: "Offer hidden.",
      undo: "Undo",
    },
    popularCircle: {
      collapsedRow: {
        one: "{count} more through {name}",
        other: "{count} more through {name}",
      },
      collapsedRowCapped: {
        one: "{count} more through {name}. More were not loaded today.",
        other: "{count} more through {name}. More were not loaded today.",
      },
      moreNotLoaded:
        "More offers through this connection were not loaded today.",
      ownNumberCapped:
        "More offers through your number were not loaded today.",
      suggestion:
        "This contact carries many offers. You can leave {name} out of your own offers in People.",
      showAll: "Show all",
      manageInPeople: "Manage contact",
    },
    filters: {
      title: "Filters",
      clearAll: "Clear all",
      applyCount: {
        one: "Show {count} offer",
        other: "Show {count} offers",
      },
      applyZero: "No matching offers",
      connection: {
        label: "Connection",
        all: "All",
        friends: "Friends only",
        friendsOfFriends: "Friends of friends",
        clubs: "Clubs",
      },
      place: {
        label: "Place",
        placeholder: "City or area",
        any: "Any place",
        distance: "Within {km} km",
      },
      price: {
        label: "Price",
        min: "Min",
        max: "Max",
        freeOnly: "Free only",
        any: "Any price",
      },
      payment: {
        label: "Payment",
      },
      delivery: {
        label: "How",
      },
      language: {
        label: "Language",
        cs: "Czech",
        sk: "Slovak",
        en: "English",
        other: "Other",
      },
      club: {
        label: "Club",
        all: "All clubs",
      },
      sort: {
        label: "Sort by",
        newest: "Newest",
        oldest: "Oldest",
        priceLow: "Lowest price",
        priceHigh: "Highest price",
        premiumLow: "Lowest premium",
        closest: "Closest connection",
      },
    },
    empty: {
      noPeople: {
        title: "Bring people to see offers",
        body: "Offers come from friends, clubs, and people they know. Add a friend by QR code or link, join a club, or connect contacts.",
        action: "Add a friend",
      },
      noOffers: {
        title: "Quiet in your circle",
        body: "Nobody in your circle has an active offer right now. Go first and post what you want to trade.",
        action: "New offer",
      },
      waiting: {
        title: "Waiting for your friend",
        body: "Offers appear here once your friend opens Vextr. Both apps have to answer each other, so it can take a while.",
        action: "Add another friend",
      },
      allFiltered: {
        title: "Nothing matches your filters",
        body: "Try widening the area, price range, or payment methods.",
        activeHeading: "Filters on now",
        removeA11y: "Remove filter {filter}",
        action: "Clear filters",
      },
      nothingFound: {
        title: "No matching offers",
        body: "Try a different word or name.",
        action: "Clear search",
      },
      offline: {
        title: "You are offline",
        body: "Connect to the internet to check for offers from your circle.",
        action: "Try again",
      },
      loadingFirst: {
        title: "Checking your circle",
        body: "Looking for offers from your friends, clubs, and circles.",
        action: "Refresh",
      },
      myOffers: {
        title: "No offers yet",
        body: "Post bitcoin, a bike, or a skill. You choose if it goes to friends, to their friends too, or to clubs.",
        action: "New offer",
      },
    },
    setupCard: {
      bringPeople: {
        title: "Bring more people",
        body: "Add friends by QR code or link, join a club, or connect phone contacts to grow your market.",
        action: "Bring people",
      },
      recoveryKey: {
        title: "Save your recovery key",
        body: "Keep it in a password manager so you do not lose your account if you lose this device.",
        action: "Save key",
      },
      notifications: {
        title: "Turn on notifications",
        body: "Know when someone answers your offer or sends a message.",
        action: "Turn on",
      },
      firstOffer: {
        title: "Post your first offer",
        body: "A local market wakes up when someone puts a table out. Takes under a minute.",
        action: "New offer",
      },
      dismissA11y: "Dismiss setup card",
    },
  },

  offerDetail: {
    title: "Offer",
    labels: {
      price: "Price",
      place: "Place",
      payment: "Payment",
      how: "How",
      languages: "Languages",
      posted: "Posted",
      ends: "Ends",
      rate: "Rate",
    },
    placeHelper: "Approximate area only, never an exact address.",
    endsOn: "Ends {date}",
    photoA11y: "Offer photo {index} of {total}",
    photos: {
      loadFrom: "Load photo from {server}",
      serverNote:
        "This photo is on a server outside your list. Loading it shows {server} your IP address.",
      gone: "This photo is no longer on the server.",
      damaged: "This photo is damaged and cannot open.",
      notLoaded: "Could not load this photo.",
    },
    youGet: "You get about",
    youGive: "You give about",
    howYouPay: "How you pay in\u00a0{currency}",
    howYouGetPaid: "How you get paid in\u00a0{currency}",
    howYouGetBitcoin: "How you get the bitcoin",
    howYouSendBitcoin: "How you send the bitcoin",
    theirPrice: "Their price",
    marketNow: "Market now",
    rateMoves: "The amount moves with the market.",
    rateUnknown: "Live bitcoin rate is unavailable right now.",
    actions: {
      save: "Save offer",
      unsave: "Remove saved",
      hideOffer: "Hide offer",
      reportOffer: "Report offer",
      blockAuthor: "Block author",
      blockAuthorConfirm: {
        title: "Block the author of this offer?",
        body: "You will not see this offer again, and they cannot write to you about it. Vextr cannot tell which other offers are theirs, because offers do not say who wrote them. They only see that a chat about it has ended.",
      },
      hideCircle: "Hide everything from this circle",
      hideCircleChoice: {
        title: "Which circle do you want to hide?",
        body: "A circle is everyone connected through one shared contact, friend or club. An offer that also reaches you another way stays visible.",
      },
      hideCircleConfirm: {
        title: "Hide everything from this circle?",
        body: "Offers arriving through {circle} will stay hidden on your device. Nobody is notified or reported.",
        myNumber: "your number",
        friend: "this friend",
        confirm: "Hide circle",
      },
    },
    connection: {
      heading: "How this reached you",
      commonContacts: "People in common",
      noCommonContacts:
        "No shared contacts shown. Be extra careful before paying or meeting.",
      friendStaysHidden:
        "One of your friends. You both stay hidden until you choose to show who you are.",
      clubCaution:
        "Shared in {club}. Anyone with the club link could join.",
      nobodyVouches:
        "This only shows how the offer reached you. Nobody vouches for this person.",
      askFriend: "Ask a friend",
      askNamed: "Ask {name} about them",
      showMore: {
        one: "Show {count} more",
        other: "Show {count} more",
      },
      askSheet: {
        title: "Ask a friend about them",
        body: "Opens your own call or message app so you can check with a shared contact.",
        call: "Call",
        message: "Message",
        copyMessage: "Copy message",
        prefill: "Hey, got a minute? Wanted to ask you about someone we might both know.",
      },
    },
    footer: {
      writeRequest: "Write a request",
      whatTheySee:
        "They see your message and one way you are connected, not your name.",
      requestPlaceholder: "Write a short note to start talking",
      sendRequest: "Send request",
      requestEmptyError: "Write a short message before sending.",
      requestTooLong: "This message is too long. Make it shorter.",
      requestFailedError:
        "Could not send your request. Check your connection and try again.",
      alreadyTalkingNote: "You already have a chat for this offer.",
      openChat: "Open chat",
      coolingDownNote: {
        one: "Your previous request was declined. You can try again in {count} day.",
        other: "Your previous request was declined. You can try again in {count} days.",
      },
      coolingDownButton: {
        one: "Wait {count} day",
        other: "Wait {count} days",
      },
      endedNote: "This offer has ended.",
      pausedNote: "This offer is paused. It may come back.",
      hiddenByYouNote: "You hid this offer.",
      yoursNote: "This is your offer.",
      manageOffer: "Manage offer",
    },
  },

  newOffer: {
    title: "New offer",
    editTitle: "Edit offer",
    preview: "Live preview",
    previewNote: "Each person sees their own connection here.",
    draftRestored: "Draft restored.",
    discardDraft: "Discard draft",
    leaveConfirm: {
      title: "Leave this offer?",
      body: "Your draft stays saved on this device so you can finish later, or you can discard it now.",
      keep: "Keep draft",
      discard: "Discard",
    },
    what: {
      question: "What is it?",
      bitcoin: "Bitcoin",
      thing: "A thing",
      service: "A service",
    },
    side: {
      question: "Have or want?",
      have: "I have",
      want: "I want",
    },
    summary: {
      haveBitcoin: "Selling bitcoin",
      wantBitcoin: "Buying bitcoin",
      haveThing: "Offering a thing",
      wantThing: "Looking for a thing",
      haveService: "Offering a service",
      wantService: "Looking for a service",
    },
    price: {
      question: "Price",
      currency: "Currency",
      from: "From",
      to: "To",
      liveRate: "Bitcoin rate: {rate}",
      rateAge: {
        justNow: "Updated just now",
        minutesAgo: {
          one: "Updated {count} min ago",
          other: "Updated {count} min ago",
        },
        hoursAgo: {
          one: "Updated {count} hour ago",
          other: "Updated {count} hours ago",
        },
      },
      rateUnknown:
        "Live bitcoin rate is unavailable right now. You can still post using a percentage above or below market.",
      premiumLabel: "Market adjustment",
      premiumAtMarket: "At market rate",
      premiumAbove: "{percent}% above market ({amount})",
      premiumBelow: "{percent}% below market ({amount})",
      betterPrice: "Better price",
      fasterDeal: "Faster deal",
      extremeWarning:
        "This is far from market rate. Check the direction carefully before publishing.",
      modes: {
        fixed: "One price",
        amount: "One amount",
        range: "Range",
        free: "Free",
        makeOffer: "Make me an offer",
      },
      priceLabel: "Amount",
      pricePlaceholder: "0",
      unitLabel: "Price per",
      units: {
        all: "Whole job",
        hour: "Hour",
        day: "Day",
        month: "Month",
      },
      percentA11y: "Percent above or below market",
      errors: {
        minGreaterThanMax:
          "The lower amount must be less than the higher amount.",
        invalidAmount: "Enter a valid number for the price.",
      },
    },
    details: {
      question: "Words and photos",
      titleLabel: "Title",
      titlePlaceholder: "What are you trading?",
      textLabel: "Details",
      textPlaceholder: "Timing, meeting place, or anything helpful",
      noText: "No text",
      bitcoinHint: "Optional. Leave blank if the price says enough.",
      charCount: "{used} / {max}",
      photosHeading: "Photos (up to 5)",
      photosHelper: "Location data is removed from photos before upload.",
      photoOrder:
        "The first photo is on the card. Hold and drag to change the order.",
      photoOrderMouse:
        "The first photo is on the card. Drag to change the order.",
      dropPhotos: "Drop or paste photos here.",
      moveEarlierA11y: "Move earlier",
      moveLaterA11y: "Move later",
      addPhoto: "Add photo",
      takePhoto: "Take photo",
      chooseLibrary: "Photo library",
      maxPhotos: "You can add up to 5 photos.",
      photoTooLarge: "This photo is over 5 MB. Choose a smaller one.",
      photoUploadFailed:
        "Could not upload this photo. Try again in a while, or go on without it.",
      forbiddenWordError:
        "This offer contains \"{word}\", which is not allowed by Vextr's rules. Change the text to continue.",
      missingTextError:
        "Add a title or short description so people know what this is.",
    },
    whereHow: {
      question: "Where and how",
      areasHeading: "Areas (up to 3)",
      addArea: "Add area",
      areaPlaceholder: "City or neighbourhood",
      radiusLabel: "Within {km} km",
      areaHelper: "Shared as an approximate area, never your exact address.",
      maxAreas: "You can add up to 3 areas.",
      paymentHeading: "Payment",
      languagesHeading: "Languages",
      remoteSafety: {
        title: "Remote trade rules",
        rule1:
          "Trade remotely only with people you know or confirm through a shared friend.",
        rule2:
          "Wait until the payment has arrived before you ship anything or start working.",
        rule3: "Stop immediately if anything feels rushed or off.",
      },
      errors: {
        selectMode: "Choose in person, remote, or both.",
        selectArea: "Add at least one area for an in-person offer.",
        selectPayment: "Choose at least one payment method.",
        selectNetwork: "Choose how the bitcoin is sent.",
      },
    },
    audience: {
      question: "Who sees it",
      friends: {
        label: "Friends",
        body: "Only people who added you too.",
        count: {
          one: "{count} friend",
          other: "{count} friends",
        },
      },
      friendsOfFriends: {
        label: "Friends of friends",
        reachWithFriends: {
          one: "{count} friend and the people they know, and people who share your contacts.",
          other:
            "{count} friends and the people they know, and people who share your contacts.",
        },
        reachFriendsOnly: {
          one: "{count} friend and the people they know.",
          other: "{count} friends and the people they know.",
        },
        reachContactsOnly: "People who share your contacts.",
      },
      nobody: "Nobody yet.",
      toNobody: "Nobody",
      nobodyWarning:
        "Nobody can get this offer yet. Save it now, and it goes out automatically once you add a friend.",
      fewFriendsWarning:
        "With fewer than 5 friends, they may guess this offer is from you.",
      clubsHeading: "Clubs",
      clubsCount: {
        one: "{count} club",
        other: "{count} clubs",
      },
      clubsHelper: "Also share this offer in selected clubs.",
      excludedHeading: "Contacts left out",
      excludedNote:
        "Offers do not go through these contacts. They may still see an offer another way, such as through a club or another shared contact. Leaving someone out is not blocking.",
      excludedFromFriends: "They do not get this offer.",
      editExcluded: "Edit",
      leftOutPage: {
        included: "Included again",
        note: "This counts for all your offers. Leaving someone out is not blocking: they may still see an offer another way.",
      },
      directoryLine:
        "Right now one operator runs the verifier and both directories, so they could read friends-of-friends offers and may work out who posted them.",
      directoryDetailsLink: "Privacy details",
      selectAudienceError: "Choose who should see this offer before publishing.",
    },
    publish: {
      publishButton: "Publish offer",
      saveChanges: "Save changes",
      saveOffer: "Save offer",
      backgroundNote:
        "Publishing runs in the background. You can keep using the app.",
      status: {
        sending: "Sending, {percent}%",
        sent: "Sent",
        partialFailure: "Some servers did not answer",
        retrying: "Retrying",
        waitingConnection: "Waiting for connection",
        photosMissing: "Uploading photos",
        photosMissingNote: "The offer is out. Its photos show up for others once they are uploaded.",
        nobodyYet: "Nobody gets it yet",
        nobodyYetNote: "It goes out automatically once you add a friend.",
      },
    },
    myOffer: {
      title: "Your offer",
      editHint: "Tap any line to edit it.",
      editHintMouse: "Click any line to edit it.",
      autoRenewNote:
        "Stays up for 2 to 4 weeks after you last opened Vextr. Opening Vextr renews it by itself. Expires on {date} if unused.",
      renew: "Renew for 4 weeks",
      renewed: "Renewed. Expires on {date} if unused.",
      gone: "This offer is not here.",
      audienceHeading: "Who it goes to",
      requestsCount: {
        one: "{count} request",
        other: "{count} requests",
      },
      pause: "Pause",
      resume: "Resume",
      end: "End offer",
      pauseConfirm: {
        title: "Pause this offer?",
        body: "People will stop seeing it until you resume.",
        confirm: "Pause",
      },
      endConfirm: {
        title: "End this offer?",
        body: "Ended offers cannot be reopened. Pause it instead if you only need a break. Copies already on servers expire within 4 weeks.",
        pauseInstead: "Pause instead",
        end: "End offer",
      },
    },
  },

  chats: {
    title: "Chats",
    pick: "Open a chat to read it here",
    searchPlaceholder: "Search chats",
    sections: {
      requests: "Requests",
      chats: "Chats",
    },
    hiddenName: "Hidden",
    requestAccepted: "Request accepted",
    closed: {
      title: "Chat closed",
      blocked: "Chat blocked",
      youBlocked: "They can no longer write to you here. Vextr does not know who they are, so they can still ask about another offer.",
      youDeclined: "You declined this request.",
      canAskAgain: "You can send a new request on the offer.",
    },
    gone: {
      title: "This chat is not here",
      body: "It may belong to another account, or the link is wrong.",
    },
    unreadA11y: {
      one: "{count} unread message",
      other: "{count} unread messages",
    },
    empty: {
      noChats: {
        title: "No chats yet",
        body: "When you request an offer or someone requests yours, the chat shows up here.",
        action: "Open market",
      },
      noSearchResults: {
        title: "No matching chats",
        body: "Try a different word or name.",
        action: "Clear search",
      },
    },
    request: {
      receivedLabel: "New request",
      aboutOffer: "About your offer",
      accept: "Accept",
      acceptNote: "Accepting opens the chat. You both stay hidden.",
      nobodyVouches:
        "This only shows how you are connected. Nobody vouches for this person.",
      unprovenNote:
        "No connection was proven. All Vextr knows is that they could read your offer.",
      decline: "Decline",
      declineSheet: {
        title: "Decline request?",
        reasonLabel: "Reason (optional)",
        reasonPlaceholder: "Already gone, bad timing, or leave blank",
        confirm: "Decline",
      },
      sentTitle: "Waiting for an answer",
      sentBody: "You can send messages once the other person accepts.",
      cancelRequest: "Cancel request",
      cancelConfirm: {
        title: "Cancel this request?",
        body: "The other person will see that you cancelled.",
        confirm: "Cancel request",
        keep: "Keep request",
      },
      showAll: "Show all requests ({count})",
      declinedTitle: "Request declined",
      declinedWithReason: "Reason: {reason}",
      declinedNoReason: "The other person declined this request.",
      cooldownNote: {
        one: "You can request this offer again in {count} day.",
        other: "You can request this offer again in {count} days.",
      },
      cancelledTitle: "Request cancelled",
      cancelledBody: "The other person cancelled this request.",
      cancelledByYou: "You cancelled this request.",
      endedTitle: "Offer ended",
      endedBody: "This offer is no longer active.",
    },
    chat: {
      you: "You",
      composerPlaceholder: "Write a message",
      tooLong: "This message is too long. Split it into two.",
      noRoom: "This device has no free space, so nothing was sent. Free up some space and send it again.",
      photoHelper: "Location data is removed before sending.",
      friendInvite: "Friend invitation from {name}",
      clubInvite: "Club invitation: {club}",
      photoFailed: "Could not load photo. Tap to try again.",
      dropPhotos: "Drop photos here",
      replyingTo: "Replying to {sender}",
      actions: {
        reply: "Reply",
        react: "React",
        copy: "Copy",
        deleteForBoth: "Delete for both",
      },
      deleteConfirm: {
        title: "Delete for both?",
        body: "This removes the message here and asks the other app to remove it too. Vextr cannot promise it is deleted everywhere.",
        confirm: "Delete",
      },
      deletedPlaceholder: "Message deleted",
      status: {
        sending: "Sending",
        late: "Not sent yet, still trying",
        notSaved: "Not saved, no space on this device",
        sent: "Sent",
        failed: "Not sent. Tap to retry.",
        failedMouse: "Not sent. Click to retry.",
      },
      viewOffer: "View offer",
      noReadReceipts: "Vextr does not send read receipts.",
      leaveChat: "Leave chat",
      leaveConfirm: {
        title: "Leave this chat?",
        body: "You will stop getting messages here. Messages already sent remain on the other person's device.",
        confirm: "Leave",
      },
      report: "Report",
      blockPerson: "Block",
      blockConfirm: {
        title: "Block this person?",
        body: "This chat ends for good, even if you unblock them later, and their offer disappears. You may still see their other offers, as Vextr cannot link them to this one.",
        bodyMine: "This chat ends for good, even if you unblock them later. Vextr cannot recognise them on another offer of yours.",
        friendToo: "They are also removed from your friends and blocked in other chats where they proved who they are, and your offers stop going through their contact. Offers can still pass through another contact you share.",
        confirm: "Block",
      },
      youLeft: "You left this chat.",
      otherLeft: "The other person left this chat.",
    },
    trade: {
      rowLabel: "Trade",
      notSet: "Not set",
      changed: "Changed",
      unchanged: "Unchanged",
      was: "Was {value}",
      agreeTo: "Agree to {terms}",
      termsChanged:
        "The details just changed. Read them again before you agree.",
      inOffer: "In the offer: {value}",
      bitcoinWas: "{amount}, was\u00A0{was}",
      youSuggested: "You suggested: {terms}",
      theySuggested: "They suggested: {terms}",
      safetyBuyer:
        "Count the cash together. Hand it over when you see the bitcoin arrive.",
      safetySeller: "Count the cash together before you send the bitcoin.",
      safetyOnChain:
        "On-chain payments take longer. Agree how many confirmations you will both wait for before you part.",
      fields: {
        amount: "Amount",
        rate: "Rate",
        place: "Place",
        time: "Time",
        payment: "Payment",
      },
      states: {
        nothingYet: "Set details",
        theyProposed: "Review proposal",
        youProposed: "Waiting for answer",
        agreed: "Agreed",
        changed: "Changed, review again",
        done: "Done",
      },
      pinned: {
        propose: "Ready to agree on amount, place, time, or payment?",
        proposeAction: "Set details",
        review: "The other person proposed trade details.",
        reviewAction: "Review",
        waiting: "Waiting for the other person to agree to your proposal.",
        waitingAction: "View",
        agreed: "Trade agreed for {time}.",
        addCalendar: "Add to calendar",
        markDone: "Mark as done",
        change: "Suggest changes",
        keepAgreed: "Keep as agreed",
        reviewChange: "The terms changed. Nothing is agreed until you confirm.",
        reviewChangeAction: "Review",
      },
      sheet: {
        title: "Trade details",
        subtitle:
          "Every change sends a new proposal. Both of you must agree to the same one.",
        amountPlaceholder: "Enter amount",
        invalidAmount: "Enter the amount as a number, such as 10000.",
        rateNeedsAmount: "Add an amount for this price, or clear the price.",
        pricePerBitcoin: "Price of 1 BTC",
        placePlaceholder: "Public place, or remote",
        publicPlacePlaceholder: "Public place",
        timePlaceholder: "Pick date and time",
        proposeButton: "Send proposal",
        agreeButton: "Agree",
        changeButton: "Suggest changes",
        emptyError: "Fill in at least one detail before sending a proposal.",
      },
      calendarTitle: "Meetup",
      calendar: {
        added: "Added to calendar.",
        denied: "Calendar access is off. Allow it in device settings.",
        unavailable: "No calendar found on this device.",
      },
      when: {
        earlier: "15 minutes earlier",
        later: "15 minutes later",
        previousWeeks: "Previous weeks",
        nextWeeks: "Next weeks",
        past: "That time has passed. Pick a later one.",
      },
      safety: {
        title: "Safety tips for meeting",
        tip1: "Meet in a busy public place during daylight.",
        tip2: "Count cash or wait for payment confirmation before leaving.",
        tip3: "Tell someone you trust where you are going.",
      },
      doneConfirm: {
        title: "Mark trade as done?",
        body: "Confirm only after both sides have received what was agreed. Only you see this.",
        confirm: "Mark done",
      },
      done: {
        title: "Trade complete!",
        body: "Thanks for trading on Vextr.",
        endOfferPrompt: "Do you want to end this offer now?",
        endOffer: "End offer",
        keepOpen: "Keep open",
      },
    },
    reveal: {
      button: "Reveal",
      bothHidden: "You are both still hidden",
      question: "Show each other who you are?",
      theyAsked: "They asked",
      yourTurn: "Your turn",
      nothingSent: "Nothing has been sent yet.",
      inline: {
        name: "name",
        photo: "photo",
        phone: "phone",
        npub: "npub",
      },
      shareFields: "Share {fields}",
      askFor: "Ask for {fields}",
      askLess: "Ask for {fields} only",
      askLessNote: "This sends a new request, so they must answer again.",
      questionChanged: "They changed their request. Check it again.",
      signerRefused: "Your signer app declined, so nothing was sent.",
      signerUnreachable:
        "Your signer app did not answer, so nothing was sent. Open it and try again.",
      notAsked: "They did not ask for this",
      askedFor: "They asked for this. Turn it on only if you want to share it.",
      waitingTitle: "Waiting for their details",
      waitingNote:
        "Their phone may be off, or they may not send them. You can keep chatting. This opens if their details arrive.",
      youSent: "You sent",
      theirs: "From them",
      notArrived: "Not here yet",
      thisIs: "This is {name}",
      bothSee: "They can see your {fields} too.",
      chosenByThem: "Chosen by them",
      askAbout: "Ask {friend} about {name}",
      sendFriendLink: "Send my friend link",
      alreadyFriends: "Added to your friends",
      backToChat: "Back to chat",
      subtitle:
        "Pick what to exchange. Nothing is sent until both of you agree.",
      fields: {
        name: "Name",
        nameHelper: "Self-chosen, not verified",
        photo: "Photo",
        photoHelper: "Self-chosen, not verified",
        nameAndPhoto: "Name and photo",
        phone: "Phone number",
        phoneHelper: "Verified when linked to your number",
        npub: "Nostr npub",
        npubHelper: "Verified by your Nostr identity",
      },
      setInAccount: "Set in Account first",
      previewHeading: "What you will send",
      previewNote:
        "The other person sees which fields you picked first, not the values.",
      askButton: "Ask to reveal",
      emptyError: "Choose at least one field to share.",
      waiting: "Reveal requested. Waiting for the other person to answer.",
      sharingIsFinal: "Once sent, your details cannot be taken back.",
      askIsFinal:
        "If they agree, your details go out right away. You cannot take the request back.",
      youAsked: "You asked to exchange: {fields}.",
      incoming: {
        title: "Reveal request",
        body: "The other person wants to exchange: {fields}.",
        accept: "Accept",
        chooseLess: "Choose less",
        chooseLessNote:
          "Declines this request and sends back a new one with fewer fields.",
        decline: "Decline",
        declineNote: "No reason needed. Nothing will be shared.",
      },
      declined: "Reveal declined. Nothing was shared.",
      waitingTheirValues:
        "Your details have been sent. Theirs have not arrived yet.",
      revealed: {
        title: "Identities revealed",
        preview: "Details exchanged",
        verified: "Verified",
        notVerified: "Not verified",
        selfChosenNote: "Name and photo are always self-chosen.",
      },
      postReveal: {
        askFriendTitle: "Check with a common friend",
        askFriendBody:
          "Ask someone you both know about {name} before trading.",
        askFriendButton: "Ask a friend",
        askFriendPrefill:
          "Hey, do you know {name}? Thinking of doing a quick deal with them.",
        addFriendTitle: "Add {name} as a friend?",
        addFriendBody: "You will see each other's friends-only offers.",
        addFriendButton: "Add friend",
      },
    },
  },

  report: {
    titleOffer: "Report this offer",
    titlePerson: "Report this person",
    titleMessage: "Report this message",
    submit: "Report",
    reasons: {
      scam: "Scam or false description",
      goods: "Weapons, drugs, or other forbidden goods",
      sexual: "Sexual content or services",
      hate: "Threats, hate, or harassment",
      child: "Harm to a child",
      other: "Something else against the rules",
    },
    shortReasons: {
      scam: "scam",
      goods: "forbidden goods",
      sexual: "sexual content",
      hate: "harassment",
      child: "harm to a child",
      other: "against the rules",
    },
    whatHappens: {
      others: "It disappears from your market. When 3 people report it, others stop seeing it, too. They see the reason, not who reported it. If only a few people can see the offer, its author may still guess.",
      nobody: "It disappears from your market. One of your friends wrote it, so nobody else is told. Otherwise they could guess it was you.",
      noNumber: "It disappears from your market. For others, your report counts only if you confirm your phone number within 7 days.",
      numberUsed: "It disappears from your market. This number already counts for another account this month, so your report does not count for others.",
    },
    whatHappensToPerson: "This blocks them in this chat. Vextr cannot recognise them in other chats, so nobody else is told.",
    done: {
      title: "Reported",
      bodyOffer: "The offer is gone from your market. The people who run Vextr do not receive reports automatically. If something breaks the law or you want a reply, write to us. We will see your email address, and email is not end-to-end encrypted.",
      bodyPerson: "This chat is closed and blocked. The people who run Vextr do not receive reports automatically. If something breaks the law or you want a reply, write to us. We will see your email address, and email is not end-to-end encrypted.",
      childDanger: "If a child is in danger, call the police first. Do not send us pictures.",
      writeUs: "Write to us",
    },
    mail: {
      subject: "Report: {reason}",
      bodyOffer: "What happened:\n\n\nOffer: {title}\n{excerpt}",
      bodyMessage: "What happened:\n\n\nMessage:\n{excerpt}",
      photos: "Photos: {urls}",
    },
  },

  people: {
    title: "People",
    pick: "Pick a friend or a club",
    questionsA11y: {
      one: "{count} item needs your answer",
      other: "{count} items need your answer",
    },
    searchPlaceholder: "Search people",
    noMatch: "Nobody matches your search.",
    nobodyYet: "Nobody here yet.",
    friendsHeading: "Friends",
    waitingHeading: "Not connected yet",
    circleNote: {
      one: "and the people they know. Nobody can count them.",
      other: "and the people they know. Nobody can count them.",
    },
    seeAll: "See all",
    sources: {
      phone: "Phone",
      nostr: "Nostr",
      qr: "QR code or link",
    },
    empty: {
      title: "No friends yet",
      body: "Add friends by QR code or link, join a club, connect Nostr, or use saved phone contacts.",
    },
    keyChange: {
      heading: "Needs your answer",
      title: "Did {name} change their phone?",
      body: "{name}'s number is now linked to a different account. Confirm only after checking with {name}, so a stolen SIM cannot join your circle.",
      nostrTitle: "Did {name} change their Nostr key?",
      nostrBody:
        "{name} now uses a different key. Confirm only after checking with {name}.",
      confirm: "Yes, update",
      reject: "No, keep old",
      rejectedNote:
        "Nothing changed. Your circle was not shared with the new account.",
    },
    confirmAgain: {
      title: "Confirm {number} again",
      taken: "Another Vextr account confirmed this number too, and friends now find that one. If the number is yours, confirm it again.",
      runsOut: "Your confirmation expires soon and cannot renew automatically. Confirm it again so friends can keep finding you by this number. Existing friends stay.",
      ended: "Your confirmation is no longer valid, so friends can no longer find you by this number. Existing friends stay.",
      nostrTitle: "Confirm your Nostr account again",
      nostrTaken: "Another Vextr account confirmed your npub too, and friends now find that one. Disconnect Nostr and connect it again.",
      nostrRunsOut: "Your confirmation expires soon and cannot renew automatically. Existing friends stay. Disconnect Nostr and connect it again.",
      nostrEnded: "Your confirmation is no longer valid, so friends can no longer find you by your npub. Existing friends stay. Disconnect Nostr and connect it again.",
      confirm: "Confirm again",
      openAccount: "Open account",
      later: "Not now",
    },
    qrRequest: {
      lateCode:
        "Someone used your QR code long after you showed it and sent this name. Add them only if you know who it is.",
    },
    connecting: {
      heading: "Contacts connecting you",
      subtitle:
        "Not on Vextr yet, but offers from people who share these numbers can reach you.",
      count: {
        one: "{count} saved number in use",
        other: "{count} saved numbers in use",
      },
      searchPlaceholder: "Search saved numbers",
      leaveOut: "Leave out",
      include: "Include",
      leaveOutNote:
        "Leaving someone out stops your offers going through their number. They can still see an offer through another contact you share.",
    },
    addFriend: "Add a friend",
    moreWays: "More ways to bring people",
    inviteMessage:
      "Add me on Vextr, a market among friends and people they know. The link works once, for one day: {link}",
    clubs: {
      heading: "Clubs",
      empty: {
        title: "No clubs yet",
        body: "Clubs let a group share offers without sharing phone numbers.",
        create: "Create club",
        join: "Join club",
      },
      create: {
        title: "Create a club",
        nameLabel: "Club name",
        namePlaceholder: "Prague cyclists",
        linkNote:
          "Anyone with the club link can join, and links cannot be taken back yet. Share only with people you want in the club.",
        submit: "Create club",
        nameError: "Enter a name for the club.",
      },
      join: {
        title: "Join a club",
        body: "Scan a club QR code or paste an invite link.",
        scanQr: "Scan QR",
        linkLabel: "Club link",
        linkPlaceholder: "https://...",
        submit: "Continue",
      },
      detail: {
        membersNote:
          "Members are not listed because nobody knows who is in a club.",
        shareNote:
          "Anyone with this link or QR code can join, and the link cannot be cancelled yet.",
        shareLink: "Share link",
        showQr: "Show QR",
        seeOffers: "See club offers",
        post: "Post to this club",
        leave: "Leave club",
      },
      leaveConfirm: {
        title: "Leave {club}?",
        body: "You will stop seeing offers from this club, and your offers will no longer be shared here. Other members are not told.",
        confirm: "Leave club",
      },
    },
    friendDetail: {
      rename: "Rename",
      noAnswerYet: "No answer yet",
      notOpenedYet: "Has not opened Vextr since",
      noAnswerNote:
        "You become friends once {name} opens Vextr and has your number saved too.",
      noAnswerNostrNote:
        "You become friends once {name} opens Vextr and adds you by Nostr too.",
      nicknameLabel: "Nickname",
      nicknamePlaceholder: "How you know them",
      leaveOutLabel: "Leave out of my offers",
      leaveOutNote:
        "They stop getting your offers directly and your offers stop going through their number. They can still see an offer through another contact you share or a club you are both in.",
      hiddenNote:
        "On an offer from a friend you see \"Your friend\", never which one.",
      remove: "Remove friend",
      removeConfirm: {
        title: "Remove {name}?",
        body: "{name} will stop getting your direct offers, including edits to active ones. Offers can still pass through a shared contact. To reconnect later, use a new QR code or link.",
        confirm: "Remove",
      },
      block: "Block",
      namesake: "{name} is among your friends more than once. If it is the same person, remove or block the other entries too.",
      blockConfirm: {
        title: "Block {name}?",
        body: "{name} will be removed from your friends and cannot reconnect until you unblock them in People. Chats in which they proved who they are end, too. Offers can still pass through a shared contact.",
        confirm: "Block",
      },
    },
    blocked: {
      heading: "Blocked people",
      note: "Blocked people cannot message you in blocked chats and get no offers from you directly. Unblocking a chat shows the offer again, but does not reopen the chat. Unblocking a friend does not reconnect you, and leaves \"Leave out\" on for their number.",
      friendsHeading: "Blocked friends",
      chatsHeading: "Blocked chats",
      empty: "Nobody is blocked.",
      unblock: "Unblock",
    },
    resetCircle: {
      action: "Reset my circle",
      description:
        "Use this if offers from strangers start arriving as friends.",
      confirm: {
        title: "Reset your circle?",
        body: "Vextr will create a fresh circle and send it only to your current friends. Anyone holding an old leaked circle will lose access.",
        confirm: "Reset circle",
      },
      doneToast: "Friend circle reset.",
    },
  },

  account: {
    title: "Account",
    pick: "Pick a setting to see it here",
    me: {
      heading: "Me",
      helper:
        "Friends you add by QR code or link see your name. Everyone else sees only what you reveal in a chat. Never shown on offers.",
      nameLabel: "Name",
      namePlaceholder: "Your name",
      photoLabel: "Photo",
      changePhoto: "Change photo",
      removePhoto: "Remove photo",
      phonesHeading: "Phone numbers",
      addPhone: "Add number",
      mainPhone: "Used when you reveal",
      makeMain: "Use on reveal",
      verifyAgain: "Verify again",
      removePhone: "Remove number",
      removePhoneTitle: "Remove {number}?",
      removePhoneBody:
        "Friends you already have stay. You can verify this number again any time.",
      verified: "Verified",
      unverified: "Unverified",
      nostrHeading: "Nostr identity",
      connectNostr: "Connect Nostr",
      disconnectNostr: "Disconnect",
      signerAway: "Your signer app is not answering. Open it, or connect again.",
      signerElsewhere:
        "You connected Nostr on another device. To use all of it here, disconnect it in your account and connect it again.",
      viaSigner: "Connected with signer app",
      viaExtension: "Connected with browser extension",
      viaKey: "Connected with key",
      disconnectConfirm: {
        title: "Disconnect Nostr?",
        body: "Your npub will no longer be available to reveal. Friends you already added stay.",
        confirm: "Disconnect",
      },
    },
    recovery: {
      title: "Recovery key",
      backedUp: "Saved",
      notBackedUp: "Not saved",
      introTitle: "Save your recovery key",
      introBody:
        "Save this key in your password manager as your Vextr password. Nobody can reset it, and whoever has it has your account.",
      saveToManager: "Save to password manager",
      managerPrompted:
        "Your browser was asked to save it. Confirm its prompt, or copy the key yourself.",
      savedConfirm: "I saved it",
    },
    notifications: {
      title: "Notifications",
      masterToggle: "Allow notifications",
      deniedBanner: "Notifications are turned off in device settings.",
      browserBlocked:
        "Notifications are turned off in your browser settings. Allow them for Vextr there, then come back.",
      types: {
        friends: "Friends",
        friendsHelper: "New friends and phone change checks",
        requests: "Requests",
        requestsHelper: "When someone answers your offer",
        messages: "Messages",
        trades: "Trades",
        tradesHelper: "New and changed trade proposals",
        reveals: "Reveals",
        revealsHelper: "Requests to share details and revealed profiles",
        offers: "New offers",
        offersHelper: "When new offers arrive in your circle",
        ending: "Before my offers disappear",
        endingHelper: "A reminder the day before an offer expires",
      },
      lateNote:
        "Your device decides when to check in the background. Notifications can arrive hours late while Vextr is closed.",
      browserNote:
        "In a browser, notifications arrive only while Vextr is open in a tab.",
      closed: {
        heading: "When Vextr is closed",
        selfTitle: "Vextr checks by itself",
        selfHelper: "At best every 15 minutes, less often if you rarely use it.",
        distributorTitle: "Wake through {name}",
        distributorHelper:
          "Its server sees your IP address and when something arrives. Our push server learns which keys belong to this phone, and which of them chat with each other when both sides use push. Neither sees names, numbers or messages.",
        expoHelper:
          "The signal goes through Expo and {name}. Both see your IP address, that you use Vextr and when something arrives. Our push server learns that all your keys belong to this phone, and which of them chat with each other when both sides use push. None of them sees names, numbers or messages.",
        appleLimits:
          "This works a few times an hour at best, and not at all after you swipe Vextr away.",
        withoutGoogle:
          "Without Google, a push app like Sunup or ntfy can wake Vextr.",
        noneInstalled:
          "For faster wake-ups while Vextr is closed, install a push app like Sunup or ntfy.",
        sunupLink: "Sunup, nothing to set up",
        ntfyLink: "ntfy, own server on port 443 possible",
        lastWokenToday: "Last woken today at {time}",
        lastWokenYesterday: "Last woken yesterday at {time}",
        lastWokenDate: "Last woken on {date} at {time}",
        neverWoken: "Not woken yet",
        tryButton: "Try it",
        trying: "Sending a test wake-up...",
        tryOk: "It worked. Vextr woke up.",
        tryFailed:
          "No wake-up arrived. Check {name} and battery settings for Vextr, then try again.",
        tryFailedExpo:
          "No wake-up arrived. Check your connection and battery settings for Vextr, then try again.",
      },
      browser: {
        title: "Also when Vextr is closed",
        helper:
          "You only see “Something new in Vextr”, for requests and in chats. The push server of your browser sees your IP address and when something arrives. Our push server learns which keys of your chats belong together, and which of them chat with each other when both sides use push. Neither sees names, numbers or messages.",
        failed:
          "Could not turn this on. Check your connection and whether your browser allows push, then try again.",
      },
      push: {
        somethingNew: "Something new in Vextr",
        newRequestTitle: "New request",
        newRequestBody: "Someone answered your offer.",
        newMessageTitle: "New message",
        newMessageBody: "You have a new message in Vextr.",
        tradeUpdateTitle: "Trade proposal",
        tradeUpdateBody: "New trade proposal in your chat.",
        tradeAgreedTitle: "Trade agreed",
        tradeAgreedBody: "The other person agreed to your proposal.",
        revealTitle: "Reveal request",
        revealBody: "Someone asked to exchange details.",
        revealedTitle: "Identity revealed",
        revealedBody: "Someone shared their details with you.",
        newOffersTitle: "New offers",
        newOffersBody: {
          one: "{count} new offer in your circle.",
          other: "{count} new offers in your circle.",
        },
        endingTitle: {
          one: "Your offer disappears tomorrow",
          other: "Your offers disappear tomorrow",
        },
        endingBody: {
          one: "Open Vextr to keep it for 4 more weeks.",
          other: "Open Vextr to keep them for 4 more weeks.",
        },
        newFriendTitle: "New friend",
        newFriendBody: "You have a new friend on Vextr.",
        friendChangeTitle: "Friend check",
        friendChangeBody: "Check if {name} changed their phone.",
      },
    },
    network: {
      title: "Network",
      intro:
        "Relays can fail one at a time and the app keeps working. The verifier and both directories cannot: every one of them must answer.",
      verifier: "Verifier",
      verifierHelper:
        "Checks your number or npub once and blindly checks which contacts use Vextr.",
      operatorSees: "What the operator could see",
      change: {
        stays: "Stays",
        added: "Added",
        removed: "Removed",
      },
      kinds: {
        directory: "directory",
        relay: "Nostr relay",
        syncRelay: "sync relay",
        photoServer: "photo server",
        priceSource: "price source",
      },
      nostrRelays: "Nostr relays",
      nostrRelaysHelper: "Carry encrypted offers and messages.",
      syncRelays: "Sync relays",
      syncRelaysHelper: "Keep your encrypted data synced across devices.",
      directories: "Directories",
      directoriesHelper:
        "Each holds half of the secret behind friends-of-friends circles. Neither gets your number.",
      photoServers: "Photo servers",
      photoServersHelper: "Store encrypted offer and chat photos.",
      priceSources: "Price sources",
      priceSourcesHelper: "Provide live bitcoin exchange rates.",
      status: {
        connected: "Connected",
        idle: "Not in use now",
        connecting: "Connecting",
        offline: "Unreachable",
        refused: "Did not accept the last photo",
        error: "Error",
      },
      recommendedTag: "Recommended",
      add: "Add",
      remove: "Remove",
      resetRecommended: "Reset to recommended",
      addModal: {
        title: "Add {kind}",
        addressLabel: "Address",
        addressPlaceholder: "https:// or wss://",
        checking: "Checking address...",
        submit: "Add",
        invalidUrl: "Enter a valid address starting with https:// or wss://.",
        alreadyAdded: "This address is already in your list.",
        unreachable:
          "Could not reach this address. Check the spelling and try again.",
        unsupported:
          "This server did not answer in a format Vextr supports.",
        otherVerifier:
          "This directory does not accept your verifier, so Vextr cannot use it.",
        sameDirectory: "This directory is already in your list under another address.",
      },
      removeConfirm: {
        title: "Remove {address}?",
        body: "You can add it again or reset to recommended any time.",
        confirm: "Remove",
      },
      resetConfirm: {
        title: "Reset to recommended?",
        body: "Your custom list will be replaced with the recommended defaults.",
        confirm: "Reset",
      },
      directoriesInfo: {
        matchingNotice:
          "People only meet if they use the same verifier and directories. Changing them looks up your contacts again.",
        singleOperatorTruth:
          "Right now, one operator runs the verifier and both default directories. They could compute contact circles and read friends-of-friends offers.",
        singleOperatorAuthor:
          "Seeing which circles hold one offer can reveal whose address book it came from, which may identify the author. Neither directory gets your number and one directory alone cannot compute a circle. Both directories together, or a dishonest verifier that invents numbers and queries both, could still compute circles and read friends-of-friends offers.",
        relaysNotice:
          "Offers and circles will also use these relays: {relays}",
        changeConfirmTitle: "Change directories?",
        changeConfirmBody:
          "Your contacts will be looked up again, and you will only meet people who use the same directories. You do not need a new text code.",
        changeConfirmButton: "Apply changes",
      },
    },
    install: {
      homeScreen: "Add to home screen",
      dock: "Add to Dock",
      computer: "Install on this computer",
      introTitle: "Open Vextr like any other app",
      ownStorage:
        "The app has its own storage and starts empty. Your recovery key brings your account to it.",
      sameStorage: "Your account and everything in it will be there, too.",
      saveKey: "Save your recovery key.",
      share: "Tap Share in the browser. It may be in the menu with three dots.",
      addToHomeScreen: "Choose Add to Home Screen. You may find it under View More.",
      addToDock: "In the File menu of the browser choose Add to Dock.",
      menu: "Open the menu of the browser and choose Add to Home screen or Install.",
      restore: "Open the new app, choose \"I have an account\" and enter the recovery key.",
      why: "This browser may delete the data of a website you have not used for a week. It does not do that to an installed app.",
      startsEmpty:
        "Do you use Vextr in the browser already? Choose \"I have an account\" and enter your recovery key.",
      openedElsewhere: "Do you have Vextr on your home screen? Copy the link and paste it there when you add a friend.",
      copyLink: "Copy link",
    },
    preferences: {
      appearance: "Appearance",
      system: "System",
      light: "Light",
      dark: "Dark",
      currency: "Currency",
      czk: "CZK",
      eur: "EUR",
      usd: "USD",
      language: "Language",
      en: "English",
      cs: "Čeština",
      sk: "Slovenčina",
    },
    about: {
      helpTitle: "Help and how it works",
      helpItems: {
        circles: {
          title: "How circles work",
          body: "Offers travel through mutual friends, shared phone contacts, or clubs. The connection line shows how an offer reached you, not an endorsement.",
        },
        offers: {
          title: "How offers work",
          body: "Every offer uses a different hidden figure, so it looks like a separate person. People who share several contacts with you may still guess it is you. Photos have location data removed and are encrypted before upload.",
        },
        reveal: {
          title: "How reveal works",
          body: "You stay hidden in chat until both sides agree to exchange chosen fields. Name and photo are always self-chosen.",
        },
        recovery: {
          title: "How recovery works",
          body: "Your recovery key restores your account, plus your friends, offers, and chats as far as they were synced. Keep it in a password manager. Nobody can reset it, and whoever has it has your account.",
        },
      },
      privacyTitle: "Privacy",
      privacyIntro: "What each party sees, and what they do not.",
      privacyEarly: "This is early software. Nobody has audited the code or the protocol.",
      privacyParties: {
        otherUsers: {
          title: "Other people on Vextr",
          body: "Others see how an offer reached them, never your name, photo, or number unless you both reveal it. Shared contacts or having fewer than 5 friends may still be enough to guess who posted it.",
          extra:
            "Two friends who know you by different details, such as your phone number and your npub, can work out that both belong to you. Anyone with lookup quota can check whether a number is confirmed in Vextr, and can read any number's circle, confirmed or not.",
        },
        smsProvider: {
          title: "SMS provider (Prelude)",
          body: "Prelude sees your phone number when sending the verification code, and does not promise a fixed time for deleting it.",
        },
        verifier: {
          title: "Verifier",
          body: "The verifier checks your phone number with one text code through Prelude, or checks your npub. It sees the number or npub while checking and does not store it, keeping only a coded limit counter. It can work out which numbers use Vextr, and answers which of your contacts use Vextr without seeing which contacts you ask about.",
        },
        directories: {
          title: "Directories",
          body: "The two directories never get your phone number or npub. Each holds half of the secret behind friends-of-friends circles, and sees IP addresses, lookup counts, blinded requests, and coded confirmations. One directory alone cannot compute a circle.",
          extra:
            "Both directories working together, or a dishonest verifier that invents numbers and queries both, could compute contact circles, read friends-of-friends offers, and may work out who posted them. Right now one operator runs all three.",
        },
        relays: {
          title: "Relays",
          body: "Relays carry encrypted offers and messages and cannot read the contents. They see your IP address, which addresses a connection asks for, and which ones it sends to. Asked-for addresses stay the same over time and act like a pseudonymous address book, while sending shows which connection posted an offer and which two chat addresses talk to each other. A VPN or Tor hides only your IP address.",
        },
        photoServers: {
          title: "Photo servers",
          body: "Location data is stripped and photos are encrypted before upload. Photo servers store encrypted files only, and see file size, upload time, and your IP address. Vextr asks them to delete a photo when you remove it or the offer ends.",
        },
        push: {
          title: "Push servers",
          body: "Only when you let another app wake Vextr, or your browser tell you about news while Vextr is closed. The server of that app or browser sees your IP address and when something arrives. Our push server keeps a list of your keys for up to 15 days, and can tell which keys chat with each other when both sides use push. Neither sees names, numbers, or messages. But the same person runs the verifier today, and could connect the keys with your number.",
          extra:
            "If you let {name} wake Vextr, the signal goes through Expo as well. Both see your IP address, that you use Vextr, and when something arrives. Our push server then knows for certain that all your keys belong to one phone.",
        },
        sync: {
          title: "Sync relays",
          body: "Your contacts, chats, offers, and settings are encrypted with your recovery key before syncing. Sync relays never see the contents, only your IP address, timing, and rough data size.",
        },
      },
      version: "Version {version}",
      diagnosticsTitle: "Export diagnostics",
      diagnosticsHelper:
        "Creates a technical log with no personal data, contacts, or messages.",
      diagnosticsButton: "Export",
      diagnosticsSuccess: "Diagnostics ready to share.",
      diagnosticsError: "Could not export diagnostics. Try again.",
    },
    safety: {
      title: "Rules and safety",
      reportsTitle: "How reports work",
      reportsBody: "When 3 people report an offer, the market stops showing it to people who do not know its author. You can find it under Hidden and show it again. Nobody at Vextr decides about offers, and we cannot delete them from relays run by others. The app does not tell the author.",
      childrenTitle: "Child safety",
      childrenBody: "Vextr has zero tolerance for child abuse or exploitation. Report it in the app or write to {email} without sending pictures. If a child is in danger, call the police first. We delete illegal photos from our server and report child abuse to the police.",
    },
    contact: {
      title: "Contact us",
      body: "Write to us if you need help, want to report something illegal, or have a question about Vextr. Email is not end-to-end encrypted, and we will see your email address.",
      openMail: "Write email",
    },
    logOut: {
      action: "Log out",
      title: "Only from this device",
      body:
        "Vextr removes your account from this device. It stays on your other devices, and your recovery key brings back your offers, friends, and chats, here or anywhere else.",
      offers: "Offers end 2 to 4 weeks after you last opened Vextr.",
      drafts: "Drafts are only on this device, so they will be gone.",
      keyNotSaved:
        "You have not saved your recovery key yet. Without it, nobody can bring your account back. Save it first.",
      saveKey: "Save recovery key",
      confirmTitle: "Log out of this device?",
      confirmBody: "You can only get back in with your recovery key.",
      notSynced:
        "Your newest changes are not on the servers yet. Check your connection and try again. If you log out anyway, you could lose them.",
      anyway: "Log out anyway",
    },
    deleteAccount: {
      action: "Delete account",
      confirmTitle: "Delete your account?",
      confirmBody:
        "This ends your active offers, withdraws any confirmed number or Nostr identity, and removes your data from this device. Copies already on servers or other people's devices cannot be guaranteed deleted. Without your recovery key, you cannot get this account back.",
      confirmInputLabel: "Type {word} to confirm",
      confirmWord: "DELETE",
      confirmButton: "Delete account",
      offersNotEnded:
        "No server accepted the messages ending your offers. If you delete anyway, they can stay visible for up to 4 weeks.",
      numberNotWithdrawn:
        "Some servers did not answer, so people who have your number may still see that you use Vextr. Try again in a moment. If you delete anyway, they can see it until the confirmation of your number runs out.",
      deleteAnyway: "Delete anyway",
    },
    eraseAccount: {
      body:
        "Enter your Vextr recovery key to end your active offers, withdraw your confirmed number or Nostr identity, and delete your photos from the photo servers. If the account is open in this browser, it is removed from here too.",
      confirmBody:
        "This ends your active offers, withdraws any confirmed number or Nostr identity, and deletes your photos from the servers. You cannot take it back.",
      limits:
        "Relays, sync servers, and other devices cannot be forced to delete copies they already hold. What servers keep of your offers, chats, and photos stays encrypted. On a phone, delete the Vextr app too.",
      lostKey:
        "Lost your recovery key? Nobody can delete the account for you, and your offers end by themselves within 28 days after you last opened Vextr. Write to {email} if you have questions.",
      unreachable: "No server answered, so nothing was deleted. Check your internet connection and try again.",
      nothingFound: "Servers have nothing stored for this key, so there was nothing to delete. Check that it is the right key.",
      incomplete: "Some servers did not answer, so not everything could be deleted. Try again in a moment.",
      doneTitle: "Account deleted",
      doneBody: "Your active offers have ended, your confirmed number and Nostr identity are withdrawn, and your photos are deleted from the photo servers.",
    },
  },

  everywhere: {
    appTooOld: {
      title: "Update Vextr",
      body: "A newer version saved the data on this device. Update Vextr to open it.",
      action: "Update",
    },
    opening: "Opening your data. This can take a moment.",
    storageFailed: {
      title: "Could not open app data",
      body: "Vextr could not read its local data. Restart the app to try again.",
      action: "Restart Vextr",
      webBody: "Vextr could not read its local data. Reload the page to try again.",
      webAction: "Reload",
    },
    offlineBanner: {
      title: "You are offline",
      body: "Changes are queued and will send when you reconnect.",
    },
    queuedWrites: {
      label: "Waiting for connection",
      count: {
        one: "{count} change waiting to send",
        other: "{count} changes waiting to send",
      },
    },
    anotherTab: {
      title: "Vextr is open somewhere else",
      body: "Use one tab or app at a time so your data stays in sync.",
      action: "Use it here",
    },
    fullStorage: {
      title: "No free space on this device",
      body: "New messages and changes are not saved or sent, and closing Vextr loses them. Free up some space and it goes on by itself.",
    },
    temporaryStorage: {
      title: "Temporary browser storage",
      body: "This private window may erase your data when it closes. Save your recovery key or switch to a regular window.",
      action: "Save key",
    },
    shortcuts: {
      title: "Keyboard shortcuts",
      singleKey: "Single key shortcuts",
      newLine: "New line in a message",
      moveInList: "Move in a list",
    },
    errors: {
      network: "Connection failed. Check your internet and try again.",
      unexpected:
        "Something went wrong here. Try again, or restart Vextr if it keeps happening.",
      rateLimited: "Too many requests right now. Wait a minute and try again.",
      wrongClock:
        "Your device clock is off. Turn on automatic time so your offers and messages get through.",
      notPicture: "This file is not a picture.",
      cameraDenied:
        "Camera access is off. Allow it in device settings to take photos.",
      tooLong: "Too long. Use at most 60 characters.",
    },
  },
} as const;

export type Copy = Widen<typeof en>;
