// What each app is for, everything it can do, and short "did you know" tips. The About page shows the description and the
// feature list; the tips appear when the Home activity feed is empty. Written for people who are new here, not for developers: say what you can DO.
// A new sub-app must add an entry here (a test fails otherwise); see docs/adding-a-sub-app.md.

import { CHAT_ENABLED } from "./features";

export const GUIDE_APPS = [
  "hub",
  "recipaint",
  "xendrive",
  "xenlink",
  "xensplit",
  "xenbudget",
  "xenroutine",
  "xenkitchen",
  "xennote",
  "xenstart",
  "xenforms",
] as const;

/** An app's key, or "hub" for the parts that belong to no single app (Home, people, messages, notifications). */
export type GuideApp = (typeof GUIDE_APPS)[number];

export interface Tip {
  /** A sentence that starts "You can" or "Try", about one thing the app does. */
  text: string;
  /** Where to try it. */
  link?: string;
}

export interface AppGuideEntry {
  /** Two or three plain sentences: what it is for and who it is for. */
  about: string;
  /** One line that gets someone who doesn't use the app to try it ("Try XenNote for…"), with a link to open it. The hub has none. */
  pitch?: Tip;
  /** Everything a person can do in the app, one plain sentence each, most important first. Shown on the About page. */
  features: string[];
  /** Things worth knowing once you already use the app. Shown only to people who do. */
  tips: Tip[];
}

/** What chat, communities and calls can do. Listed only while they are switched on (features.ts). */
const CHAT_FEATURES: string[] = [
  "Chat one to one or in groups, with photos, files, replies and reactions.",
  "Mention someone with @ so they are told even if they muted the chat, and see which channels name you.",
  "Start a voice or video call in a chat or group. Share your screen, choose your microphone, speaker and camera, or lower camera quality to save data.",
  "Blur the room behind you on camera, or put a plain background or a picture of your own there instead.",
  "Add voice channels to a community: drop in to talk (with video or a shared screen), see who is there, and keep talking while you browse the app.",
  "Choose how many people fit in a voice channel at once, and how clear it sounds.",
  "Deafen yourself in a call with one button, which silences everyone and turns your microphone off.",
  "Turn noise suppression, echo cancellation and automatic volume for your microphone on or off during a call.",
  "Turn on a stronger noise filter in a call to take out typing, fans and other background noise before anyone hears it.",
  "Make one person in a call louder or quieter, or mute them, just for yourself.",
  "Hear a short sound when someone joins or leaves your call, or switch it off.",
  "Turn your microphone or the whole call up or down, and test your microphone with a bar that moves as you talk.",
  "Send your voice only when you talk louder than a line you set on the microphone bar, or use push to talk with a key you choose or a Talk button you hold.",
  "Share your screen with its sound, so everyone hears the video or game you are showing (in Chrome or Edge on a computer).",
  "Block someone so neither of you can message or invite the other, with their messages folded away in chats you share. Unblock them from Settings.",
  "Mute a chat or channel for 15 minutes, an hour, eight hours, a day, or until you unmute it.",
  "Mark a message as unread to come back to it, or mark every channel in a community as read at once.",
  "Slow a busy channel down with a wait between each person's messages.",
  "See what an edited message said before by pressing its edited mark.",
  "Forward a message to other chats, with the original sender named.",
  "Create a poll with up to ten options, let people vote live, and close it when you are done.",
  "Record a voice message, or hold the microphone on a phone and release to send. Play it with a waveform, speed control and slider.",
  "Search for a GIF and send it in a chat.",
  "Reply in a thread under a channel message to keep a side conversation out of the main chat, and follow a thread to hear about its replies.",
  "Jump to your first unread message, to the message a reply quotes, or to a message someone shared a link to.",
  "Save a message to your own saved list and jump back to it in its chat later.",
  "Copy a link to any message so others can open the chat right at it.",
  "Search your messages by words, sender, files, links or date, in one chat, one community or everywhere.",
  "Pin an important message in a channel so everyone can find it again from the pin button at the top.",
  "See a short preview of a web page when someone shares its link, and take it off your own message if you prefer.",
  "Format a message with headings, bold, italic, strikethrough, quotes, lists and coloured code, or hide a spoiler until it is clicked.",
  "Give a link your own words, and see where it really goes before it opens.",
  "Pick any emoji for a message or a reaction, with search, skin tones and the ones you used lately.",
  "Add your own emoji to a community or a group chat, and use them in messages and reactions.",
  "Make a community for a group, with its own channels, roles and people, and invite hub users to join.",
  "Make a channel private or read-only, and give people roles with the permissions you choose.",
  "Go by a different name in each community, shown on your messages, in the member list and when people mention you. People you trust can change the names others use there.",
  "Give a role every permission at once, in every channel, for the people who help you run your community.",
  "Ban someone from your community with a reason, and see or lift bans in its settings.",
  "Clean up a channel by picking several messages and deleting them together, or deleting someone's last messages at once.",
  "Time someone out of your community for a minute up to a week: they can still read, but can't post, react or talk until it ends.",
  "See your community's monthly bill in its settings, along with its fund and who chipped in.",
  "Chip in gems to your community's fund so it can cover the files it stores and its voice channels.",
  "See who is online, idle or busy, and set your own status, with a line that can clear itself.",
];

const CHAT_TIPS: Tip[] = [
  {
    text: "Try Do not disturb in your status (above your chats) to silence push notifications while you focus.",
    link: "/internal/messages",
  },
  {
    text: "Try the round tiles on the left of Chat: the top one is your direct messages, and each community below it has its own channels. Use the invite button to ask people to join.",
    link: "/internal/communities",
  },
  {
    text: "Try the phone or camera button at the top of a chat to call someone. Minimise the call to keep using the app.",
    link: "/internal/messages",
  },
  {
    text: "In a call, open the settings button and choose Background to blur the room behind you or show a picture instead.",
    link: "/internal/messages",
  },
  {
    text: "Try Edit on a voice channel in your community's settings to cap how many people can join, or to make it sound clearer.",
    link: "/internal/communities",
  },
  {
    text: "In a call, open the settings button and say something to test your microphone: the bar moves when the others can hear you.",
    link: "/internal/messages",
  },
  {
    text: "Noisy room? In a call's settings, turn on Stronger noise filter, drag the sensitivity line just above the bar while you're quiet, or switch to push to talk and pick a key.",
    link: "/internal/messages",
  },
  {
    text: "Try Forward in a message's menu to share it with other chats at once.",
    link: "/internal/messages",
  },
  {
    text: "Try Create a poll from the paperclip menu to settle a question quickly.",
    link: "/internal/messages",
  },
  {
    text: "Hold the microphone on a phone and release to send, or tap it to record and send when you’re ready. Voice messages can be up to five minutes.",
    link: "/internal/messages",
  },
  {
    text: "Try Reply in thread in a channel message's menu to keep a side conversation tidy. The threads button lists them all.",
    link: "/internal/messages",
  },
  {
    text: "Try pressing a name in a community's member list to block that person. Settings, Privacy lists everyone you blocked.",
    link: "/internal/settings/privacy",
  },
  {
    text: "Try pressing your own name in a community's member list to pick the name you go by there.",
    link: "/internal/communities",
  },
  {
    text: "Try Save message in a message's menu to keep it for later. The bookmark button above your chats, or beside a community's name, opens everything you saved.",
    link: "/internal/saved-messages",
  },
  {
    text: "Someone getting heated in your community? Try Time out in their menu under Members in its settings to give everyone a break.",
    link: "/internal/communities",
  },
  {
    text: "Try Select messages in a channel message's menu to pick several and delete them in one go.",
    link: "/internal/communities",
  },
  {
    text: "Try pressing Tab to move through your chats and notifications, then Enter to open one.",
    link: "/internal/messages",
  },
  {
    text: "Try tapping a reply's quote to jump to the message it answers.",
    link: "/internal/messages",
  },
  {
    text: "Try the magnifying glass at the top of a chat to find an old message by who sent it or when.",
    link: "/internal/messages",
  },
  {
    text: "Try typing @ and a name in a message to mention someone. They are told even if they muted the chat.",
    link: "/internal/messages",
  },
  {
    text: "Try putting ** around words to make them bold, or || around words to hide them as a spoiler.",
    link: "/internal/messages",
  },
  {
    text: "Try typing a colon and a word, like :smile, in a message. Pick an emoji from the list that appears.",
    link: "/internal/messages",
  },
  {
    text: "Open Messages to chat with a person or a group, and send photos in the conversation.",
    link: "/internal/messages",
  },
];

export const APP_GUIDE: Record<GuideApp, AppGuideEntry> = {
  hub: {
    about:
      "XenSuite is one place for the apps you share with the people around you. Your Home page shows what needs attention and what your people have been up to.",
    features: [
      "See what needs your attention, and what happened in your shared spaces, on one Home page.",
      "Pin the apps you use to the top of Home, with a count of what is waiting in each.",
      "Press Ctrl+K (or the search button) to jump to any app or page, or to find a person, note, notebook, file, recipe, routine, expense or budget item.",
      "Jump back into the apps you opened lately from Home.",
      ...(CHAT_ENABLED ? CHAT_FEATURES : []),
      CHAT_ENABLED
        ? "Find the people you share groups, books and notebooks with, and message them."
        : "Find the people you share groups, books and notebooks with.",
      "Get notifications on your phone or computer, and by email for the apps you choose.",
      "Choose for each app whether its notifications reach you in the app or by push, and turn on email for the apps you want it from.",
      "See how many notifications are waiting, mark them all read at once, and filter them by app or unread.",
      "Move around with the Tab key and open notifications, files, folders and expenses with Enter or Space.",
      "Send a link, some text or a photo from your phone's Share button, then save it as a note, a short link, a file or the start of an expense.",
      "Change the email on your account, confirmed with a link sent to the other address.",
      "Choose a light or dark look and your timezone.",
      "Create keys so your own scripts or smart-home tools can use your account.",
      "Send feedback to the people who run it, and earn gems when a bug you report is fixed or an idea you suggest is built.",
      "See what you've used each month and what it costs on your Billing page, with a free allowance every month.",
      "Buy badges, avatar frames and name colours in the Shop, then wear them from your Inventory so everyone sees them.",
      "Give some of your gems to a friend from your Inventory or their profile, with a note if you like. It is a handy way to pay someone back.",
      "Keep 50 GB of files, and scan recipes and receipts with a free allowance every month. Beyond it they cost a few gems, and nothing is ever deleted if you run out.",
    ],
    tips: [
      ...(CHAT_ENABLED ? CHAT_TIPS : []),
      {
        text: "Press Edit next to Pinned apps on Home to pin the apps you use. They show up at the top with a count of what is waiting.",
        link: "/internal",
      },
      {
        text: "Install XenSuite on your phone from your browser's menu to get it as an app, with reminders as notifications.",
        link: "/internal/settings/notifications",
      },
      { text: "Use your phone's Share button to send a link, some text or a photo straight to XenSuite." },
      {
        text: "Press your name at the top of the side menu and choose Billing to see what you've used so far this month.",
        link: "/internal/billing",
      },
      {
        text: "Open Billing and scroll to the bottom to see what costs gems, and how much of it is free.",
        link: "/internal/billing",
      },
      {
        text: "Found a bug or have an idea? Send feedback and describe it. If we fix or build it, you get gems as a thank you.",
        link: "/internal/feedback",
      },
    ],
  },
  recipaint: {
    about:
      "Recipaint is for keeping your paint recipes: the mixes, the images and the notes, so you can make the same colour again.",
    pitch: { text: "Try Recipaint to keep your paint recipes in one place.", link: "/internal/recipaint" },
    features: [
      "Keep paint recipes with a description, steps and the paints used in each step.",
      "Drag steps to put them in a different order.",
      "Add photos to a recipe and flip through them.",
      "Mark which paints you own, from a built-in catalogue or your own custom paints.",
      "Paint along: follow a recipe one step at a time, with big images, the paints for that step and a progress bar.",
      "Make a recipe public, or keep it private.",
      "Browse public recipes from other people and make your own copy to edit.",
      "Search, filter and sort your recipes.",
      "Copy a link to a public recipe from your list, and search other people's public recipes too.",
      "See every paint a recipe needs in one list, which works as a shopping list.",
    ],
    tips: [
      { text: "Add photos to a recipe so you can see the result next to the mix.", link: "/internal/recipaint" },
      { text: "Look through the public recipes for ideas from other people.", link: "/internal/recipaint" },
    ],
  },
  xendrive: {
    about:
      "XenDrive is your file storage: put files in folders, preview them, and share a file or a whole folder with a link.",
    pitch: { text: "Try XenDrive to store your files and share them with a link.", link: "/internal/xendrive" },
    features: [
      "Upload files by choosing them or dragging them in. Big files upload in pieces, with progress shown.",
      "Organize files in folders.",
      "Preview images, PDFs, video and audio, and read text, Markdown and CSV files, without downloading them.",
      "See thumbnails of your photos and videos in the list and grid.",
      "Share a file with a link, with an optional password and expiry date.",
      "Share a whole folder with a link that anyone can browse without an account.",
      "Let people download a shared folder in one go, as a single zip with its folders.",
      "Let people look at pictures, PDFs, video, audio and text in a shared folder without downloading them.",
      "See how many times a shared file or folder was downloaded.",
      "Search your drive and filter by type or link status.",
      "Switch between list and grid view, and act on several items at once.",
      "Sort your files by name, size or date.",
      "Rename, move, download and delete files and folders.",
      "Drag files and folders onto a folder to move them there, or choose Move to from the menu.",
      "Bring back a deleted file from the Trash within 30 days.",
    ],
    tips: [
      {
        text: "Switch to the grid view to see your photos at a glance.",
        link: "/internal/xendrive",
      },
      {
        text: "Share a folder with a link, and add a password, an expiry date or a download count if you want to control it.",
        link: "/internal/xendrive",
      },
      {
        text: "Upload big files without worry: they go up in pieces and show their progress.",
        link: "/internal/xendrive",
      },
    ],
  },
  xenlink: {
    about: "XenLink makes short links you can send to people, and shows you how many times each one was opened.",
    pitch: { text: "Try XenLink to make a short link and see how often it is opened.", link: "/internal/xenlink" },
    features: [
      "Turn a long web address into a short link you can send to people.",
      "Choose your own short name, like /x/summer-party, or get a random one.",
      "Set a date when a link stops working.",
      "Open a link's QR code to show or print it.",
      "See how many times a link was opened, when it was last opened, and a day-by-day chart.",
      "Pause a link without deleting it, and turn it back on later.",
      "Sort your links by age, clicks, name or expiry, and delete several at once.",
      "Edit, search and delete your links.",
    ],
    tips: [
      { text: "Choose your own short name, like /x/summer-party, instead of a random one.", link: "/internal/xenlink" },
      { text: "Give a link an expiry date so it stops working on its own.", link: "/internal/xenlink" },
      { text: "Open a link's QR code to print it or show it on a screen.", link: "/internal/xenlink" },
    ],
  },
  xensplit: {
    about: "XenSplit keeps track of who paid for what in a group, and works out who owes whom so you can settle up.",
    pitch: { text: "Try XenSplit to keep track of who paid for what in a group.", link: "/internal/xensplit" },
    features: [
      "Create groups for trips, households or friends, and add the people in them.",
      "Add expenses with who paid, and split them equally, by exact amounts or by percentage.",
      "Attach receipt photos to an expense, and scan a receipt photo into line items to split between people.",
      "Use several currencies in one group, with balances kept separate for each.",
      "Record a currency exchange between two people so balances stay right.",
      "Set up recurring expenses that repeat daily, weekly, monthly or yearly, and pause them.",
      "See who owes whom, and the fewest payments that settle everyone up.",
      "Record settlements, with a prompt to pay by e-transfer.",
      "Remind someone who owes you to settle up, once a day.",
      "See a map of who owes what to whom, simplified or direct.",
      "See spending by category, by member and by month.",
      "Look back through the group's activity, including deleted expenses.",
      "Start an expense from a receipt photo shared from your phone.",
      "Copy an expense to start a similar one.",
    ],
    tips: [
      {
        text: "Add a photo of the receipt to an expense so everyone can see what it was for.",
        link: "/internal/xensplit",
      },
      {
        text: "When you add an expense, tap Scan a receipt at the top, then tap who shared each line. Tax and tip are shared in proportion.",
        link: "/internal/xensplit",
      },
      {
        text: "Share a receipt photo from your phone's Share button and pick the group to start the expense.",
        link: "/internal/xensplit",
      },
      {
        text: "Open a group's Balances tab to see the fewest payments that settle everyone up.",
        link: "/internal/xensplit",
      },
    ],
  },
  xenbudget: {
    about:
      "XenBudget is a shared budget book: log what you spend, set budgets by category, and see where the money goes.",
    pitch: { text: "Try XenBudget to see where your money goes.", link: "/internal/xenbudget" },
    features: [
      "Keep budget books you share with other people.",
      "Log money in and out with a date, amount, note and receipt photos, and read a receipt photo to fill in the shop, total and date.",
      "Sort items with categories and flags, and share an item between people.",
      "Select several items to give them a category, add or remove a flag, or delete them together.",
      "Search, filter and review items by period, category, flag or person.",
      "Set budgets per category, with shared and per-person limits and a projection of where you will end up.",
      "See where the money goes in an overview and a report, and export the report to CSV.",
      "Import a bank CSV with guided column mapping, duplicate skipping and undo.",
      "Make rules that categorise or flag items automatically.",
      "Save towards a goal with piggy banks.",
      "See recurring charges that were found for you.",
      "Back up a book to a file and restore it.",
      "Start an item from a receipt photo shared from your phone.",
      "Copy an item to start a similar one.",
    ],
    tips: [
      { text: "Import a bank CSV and let rules sort the items into categories for you.", link: "/internal/xenbudget" },
      {
        text: "Add a photo of a receipt to an item, or share it from your phone straight into a book.",
        link: "/internal/xenbudget",
      },
      {
        text: "After adding a receipt photo to an item, tap Read receipt from photo to fill in the description, amount and date.",
        link: "/internal/xenbudget",
      },
      {
        text: "Set up a piggy bank to save towards something and add to it a little at a time.",
        link: "/internal/xenbudget",
      },
    ],
  },
  xenroutine: {
    about:
      "XenRoutine reminds you of things you do on a schedule, like changing a filter or testing a smoke alarm, and remembers when you last did them.",
    pitch: { text: "Try XenRoutine to get reminded about things you do on a schedule.", link: "/internal/xenroutine" },
    features: [
      "Make routines for things you do on a schedule: every few days, weeks, months or years.",
      "Start a routine today, from when you last did it, or on a date in the future.",
      "Track a job by a reading instead of the calendar, like an oil change every 5,000 km, and log readings until it is due.",
      "See what is overdue, due soon and coming up, and choose how far ahead to look.",
      "Slide to mark a routine done, or add a note and photos about what you did.",
      "Undo marking a routine as done for a few minutes after, if you slid it by mistake.",
      "Give a routine a checklist of steps to tick off.",
      "Get reminders in the app, by push or by email, with a heads-up before it is due and nudges while it is overdue.",
      "Pick a different reminder time for any routine.",
      "Share a routine so anyone in it can mark it done.",
      "Postpone a routine by a day, a week or more.",
      "See each routine's history with its notes and photos.",
      "Pause, edit or delete a routine, or archive one to put it away and keep its history.",
      "Search your routines, filter them by category, and copy one to start a similar one.",
    ],
    tips: [
      {
        text: "Slide a routine to mark it done, or press Done with a note or photos to say what you did.",
        link: "/internal/xenroutine",
      },
      { text: "Give a routine a checklist of steps so you can tick them off as you go.", link: "/internal/xenroutine" },
      { text: "Share a routine with someone at home so either of you can mark it done.", link: "/internal/xenroutine" },
      {
        text: "Want one routine at a different time? Open its menu, choose Notification options and pick a time.",
        link: "/internal/xenroutine",
      },
    ],
  },
  xenforms: {
    about:
      "XenForms is for asking questions and collecting the answers: sign-ups, RSVPs, surveys and quizzes. Share a link and anyone can fill it in, even without an account.",
    pitch: { text: "Try XenForms to collect answers from anyone with a link.", link: "/internal/xenforms" },
    features: [
      "Build a form from questions, starting blank or from a ready-made RSVP, survey, quiz or sign-up sheet.",
      "Share a link anyone can fill in, with no account needed, or show it as a QR code.",
      "See the answers as charts, one person at a time, or as a spreadsheet file to download.",
      "Ask short and long answers, multiple choice, checkboxes, dropdowns, scales, star ratings, dates, times and grids.",
      "Split a form into sections, and send people to a different section depending on their answer.",
      "Make a quiz that marks itself, with points, the right answers and a note for each right or wrong answer.",
      "Show scores as soon as people finish, or hold them back and release them when you are ready.",
      "Work on a form with other people as editors, or let them see the answers.",
      "Add pictures between questions, a header picture and a colour.",
      "Close a form yourself, on a date, or once it has enough answers.",
      "Ask people to sign in, and let each person answer only once.",
      "Let people change their answers afterwards with their own private link.",
    ],
    tips: [
      {
        text: "Make an answer skip ahead: pick a section next to an option and people who choose it go straight there.",
        link: "/internal/xenforms",
      },
      {
        text: "Show the Share link as a QR code so people can scan it from a poster or a screen.",
        link: "/internal/xenforms",
      },
      {
        text: "Turn on quiz mode in Settings to give questions points and see everyone's scores on one chart.",
        link: "/internal/xenforms",
      },
    ],
  },
  xenkitchen: {
    about:
      "XenKitchen is your recipe box and kitchen planner: keep recipes, plan the week's meals, and get a shopping list built for you.",
    pitch: { text: "Try XenKitchen to plan the week's meals and get a shopping list.", link: "/internal/xenkitchen" },
    features: [
      "Keep recipe books, and share them with others as editors or viewers.",
      "Give each recipe book a cover photo, and switch between your books from the page title.",
      "Save a whole recipe book as a PDF cookbook you can print or share.",
      "Write recipes with photos, times, servings, ingredient sections and steps with timers.",
      "Import a recipe from a web address.",
      "Import a recipe from photos of it, like a recipe card or the pages of a cookbook.",
      "Scale the servings and switch between metric and US units.",
      "Cook one step at a time in big text, with timers and the screen kept awake.",
      "Start a timer from a recipe step, or one of your own for anything, with a name if you like.",
      "Run several timers at once, always in view at the bottom of the screen, with optional halfway alerts.",
      "Plan meals from today on, as far ahead as you scroll, from recipes or as plain entries like Leftovers, with an optional breakfast, lunch or dinner.",
      "Keep several meal plans, each with its own name, meals, shopping list and people; everyone on a plan can plan on it and read the recipes planned there.",
      "Add several meals to a day in one go, and move a meal to another day.",
      "Undo removing a meal from the plan.",
      "Copy the last 7 days of meals onto the next 7, or repeat a meal on another day.",
      "Look back at what you planned on earlier days.",
      "Pick the days or the recipes to shop for and get one list with the ingredients added up, shared with everyone on the plan.",
      "Tick things off and add your own items; the list stays open until you finish it, even if you leave and come back later.",
      "Finish a list by marking its recipes as bought, or discard it.",
      "See your meal plans at the top of XenKitchen, each with today's meals, what is next, and a button to shop for it or go back to the open list.",
      "See today's meal and a shopping list that is under way on the home page.",
      "Export a shopping list to XenNote as a checklist.",
      "Organize recipes with categories, and mark favourites.",
      "Search and filter recipes by favourite or ingredient.",
      "Share a recipe or a whole book with a link anyone can read.",
      "Copy or move a recipe between books.",
    ],
    tips: [
      {
        text: "Paste a recipe's web address as the name of a new recipe and it is imported for you.",
        link: "/internal/xenkitchen",
      },
      {
        text: "Photograph a recipe card or a few cookbook pages in Import and the recipe is read off them for you to check.",
        link: "/internal/xenkitchen",
      },
      {
        text: "Press Step by step on a recipe to see one step at a time in big text, with timers that keep running.",
        link: "/internal/xenkitchen",
      },
      {
        text: "Plan the week in the meal planner and get one shopping list that adds up the ingredients.",
        link: "/internal/xenkitchen",
      },
      { text: "Switch a recipe between metric and US units with one tap.", link: "/internal/xenkitchen" },
      {
        text: "Open a book's menu and choose Export as PDF to get a cookbook with a cover and a page for each recipe.",
        link: "/internal/xenkitchen",
      },
      {
        text: "Add a cover photo in a book's settings, and it shows when you pick between your books.",
        link: "/internal/xenkitchen",
      },
    ],
  },
  xenstart: {
    about:
      "XenStart is a browser homepage for your favorite sites and web searches. You can also bring in your pinned apps, activity, and items that need attention from Home.",
    pitch: { text: "Try XenStart as a browser homepage for your favorite sites.", link: "/internal/xenstart" },
    features: [
      "Search the web with Google, DuckDuckGo, Bing, Brave Search, Startpage, Ecosia, Kagi, Perplexity, Wikipedia, YouTube, or GitHub.",
      "Add your own search engines, as many as you like, and choose one for each search box.",
      "Type a website's address in the search box to go straight there.",
      "Open search results in a separate tab, and keep XenStart where it is.",
      "Press / to jump to the search box.",
      "Set how wide each search box is, or let it fill the full width of its part of the page.",
      "Add quick links by typing an address like example.com, and get their names and icons filled in or choose your own.",
      "Get the right icon for about 1,000 websites and apps like Claude, ChatGPT, Home Assistant, and Plex, or search for the one you want.",
      "Keep quick links in as many groups as you like, and drag them to any box in any group.",
      "Choose how many columns and rows of links to have, how big the tiles are, and whether they are square, rounded, or round.",
      "Drag widgets anywhere on the page, and add several of the same kind, each with its own settings.",
      "Show clocks for different time zones, with their own title, size, font, time format, seconds, and date.",
      "Put spacers between widgets, as tall as you want in pixels or as a percent of the window, or let one fill the space that is left.",
      "Place widgets for your pinned apps, items that need attention, or recent activity.",
      "See due and overdue routines and mark them done from the Today widget.",
      "Pick your own colors, see-through cards, borders, corners, fonts, and text size, or start from a ready-made style.",
      "Get a warning when your colors make text hard to read, with a button that fixes it.",
      "Upload a background image, which counts toward your storage, or use an image address. Choose how it fits the screen and how much to dim it.",
      "Copy the address to set XenStart as your browser homepage.",
    ],
    tips: [
      {
        text: "Choose the pencil in XenStart's top corner to edit your page: click a widget to change it, or drag it to move it. Everything saves by itself.",
        link: "/internal/xenstart",
      },
      {
        text: "Keep an eye on another time zone: add a second clock to XenStart and choose its time zone.",
        link: "/internal/xenstart",
      },
      {
        text: "Add any site's search to XenStart: edit the page, click the search box, then choose Add search engine.",
        link: "/internal/xenstart",
      },
    ],
  },
  xennote: {
    about:
      "Use loose notes for quick notes, checklists, photos and links. Organize longer work in shareable notebooks.",
    pitch: { text: "Try XenNote for quick notes and checklists you can share.", link: "/internal/xennote" },
    features: [
      "Write notes, checklists and link notes.",
      "Open a note and start typing, with a formatting toolbar for text. It saves as you go.",
      "Text notes are stored as Markdown, and you can edit the Markdown directly.",
      "Link notes by title and see linked and unlinked references in the note dialog.",
      "Tick checklist items right from the board, which shows what is left to do first, and drag them to reorder.",
      "Add photos to a note.",
      "Pin, archive, colour and label notes.",
      "Organize notebook pages into sections and nest related pages underneath them.",
      "Write notebook pages with headings, checklists, tables, callouts, images and attachments.",
      "Find uploaded files in a page’s attachment list and insert them into the text.",
      "Choose notebook pages to link, find backlinks, and organize pages with tags.",
      "Share notebooks and pages with editors or viewers, or with a link anyone can open.",
      "Share a single note with chosen people as editors or viewers, or with a link anyone can open, and find notes shared with you in one place.",
      "Find shared notebooks and pages by the person who shared them.",
      "Keep a daily journal in each notebook and start pages from reusable templates.",
      "Browse earlier versions of a page and restore one when needed.",
      "Download a page or an entire notebook as Markdown.",
      "Explore connections between pages and tags in a notebook or across all notebooks.",
      "Link to a specific block, embed it in another page, and see which pages reference it.",
      "Add structured properties to pages and show matching pages in a live table.",
      "Open a note link while signed in and it opens right in the app, ready to edit if you are an editor.",
      "Set a reminder on a note or page and get a notification when it is due.",
      "Search loose notes and filter them by type or label.",
      "Bring back a deleted note from the Trash within 30 days.",
      "See how a note used to read and put an earlier version back, from its last 20.",
      "Archive, recolour or delete a note from its card, and sort the board by last edit, date created or title.",
      "Select several notes to archive, recolour, label or delete them together.",
    ],
    tips: [
      {
        text: "Type / in a notebook page to insert a table, checklist, callout or other block.",
        link: "/internal/xennote",
      },
      { text: "Type two opening square brackets in a page to link to another page.", link: "/internal/xennote" },
      { text: "Tick checklist items right from the board, without opening the note.", link: "/internal/xennote" },
      {
        text: "Link one note to another by typing its name in double square brackets, and see what links back.",
        link: "/internal/xennote",
      },
      {
        text: "Type / while editing a text note to insert a heading, checklist, table or quote.",
        link: "/internal/xennote",
      },
      {
        text: "Press the bell on a note to set a reminder, and get a notification when it is due.",
        link: "/internal/xennote",
      },
    ],
  },
};

/** A small, fixed shuffle: the same seed always gives the same order (so tips don't change on every render). */
function seededOrder<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return (h ^= h >>> 16) >>> 0;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = next() % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface PickedTip extends Tip {
  app: GuideApp;
  /** "try": an invitation to start using an app. "feature": something worth knowing about an app already in use. */
  kind: "try" | "feature";
}

export interface TipOptions {
  /** The apps this person already uses. */
  used?: ReadonlySet<string>;
  /** Only tips about this app (the feed is filtered to it). */
  app?: GuideApp;
}

/**
 * Up to `count` tips for the "did you know" block. They push people towards apps they don't use yet: one invitation per such
 * app comes first. Tips about how to get more out of an app are only for people who already use it (and the hub-wide ones), and
 * fill what is left. The same `seed` (use today's date) gives the same tips, so they stay put while someone is on the page
 * and change from day to day.
 */
export function pickTips(seed: string, count: number, { used = new Set(), app }: TipOptions = {}): PickedTip[] {
  const invite = (a: GuideApp): PickedTip[] =>
    APP_GUIDE[a].pitch ? [{ ...APP_GUIDE[a].pitch!, app: a, kind: "try" }] : [];
  const features = (a: GuideApp): PickedTip[] => APP_GUIDE[a].tips.map((t) => ({ ...t, app: a, kind: "feature" }));

  if (app) return (app === "hub" || used.has(app) ? seededOrder(features(app), seed) : invite(app)).slice(0, count);

  const apps = GUIDE_APPS.filter((a) => a !== "hub");
  const invitations = seededOrder(
    apps.filter((a) => !used.has(a)),
    seed,
  ).flatMap(invite);
  const inUse = GUIDE_APPS.filter((a) => a === "hub" || used.has(a));
  const oneFeatureEach = seededOrder(inUse, `${seed}:in-use`).flatMap((a) =>
    seededOrder(features(a), `${seed}:${a}`).slice(0, 1),
  );
  return [...invitations, ...oneFeatureEach].slice(0, count);
}
