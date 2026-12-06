# Future Perfect English design system

Calm and focused: a quiet study tool where the exam text and the task are the
only things competing for attention. One navy accent, plain surfaces, no
decoration. Shared by every level and the site-wide pages through `style.css`.
Pages use the variable names below, never raw values. (The site was called C1 Prep
until November 2026; some internal names, such as localStorage keys, keep that name.)

The final design pass before launch (5 Dec 2026) is described in **Page shell**,
**Accessibility** and the components marked *(Dec 2026)* below.

## Color

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` | `#f6f6f3` | `#111316` | Page background |
| `--surface` | `#ffffff` | `#191c20` | Cards, inputs, header |
| `--surface-2` | `#efefeb` | `#22262c` | Callouts, hover fill, example answers |
| `--border` | `#e2e1dc` | `#2d3239` | Card and divider lines |
| `--border-strong` | `#8f8e87` | `#6b737e` | Input and button borders (3:1 against the surface) |
| `--text` | `#17191c` | `#ebecee` | Body text, headings |
| `--muted` | `#5a606a` | `#a3a9b3` | Secondary text, labels |
| `--primary` | `#1f4e79` | `#8fb8e3` | Buttons, links, selected state, focus |
| `--primary-hover` | `#173d60` | `#a9c9eb` | Button and link hover |
| `--primary-soft` | `#e7eef6` | `#1c2938` | Number badges, selected rows |
| `--on-primary` | `#ffffff` | `#0f1720` | Text on primary buttons |
| `--ok` / `--ok-soft` | `#17784b` / `#e5f3ec` | `#62cf95` / `#15291f` | Correct answers, word count in range |
| `--bad` / `--bad-soft` | `#b42318` / `#fcebe9` | `#f08b84` / `#371d1c` | Wrong answers, word count out of range |
| `--warn` / `--warn-soft` | `#8a5300` / `#fdf3e2` | `#f0c46b` / `#33280f` | "Saved offline" notice |

Navy `#1f4e79` and cream come from the favicon, so the brand stays the same.
Right and wrong are never shown by color alone: a ✓ or ✗ goes with them.
Text contrast is at least 4.5:1 in both themes.

### Themes (the settings menu, "Theme")
Besides the default (light or dark), visitors can pick a theme: Christmas, New Year,
Thanksgiving, Halloween, Valentine's Day, Whimsical and Kids. Each has one palette
(no light/dark pair): New Year and Halloween are dark, the others light. A theme
redefines the same tokens under `:root[data-skin="…"]` (after the dark-mode rules, so
it wins), adds a faint pattern behind the page (`--skin-pattern`), a 4px band along
the top (`--skin-band`) and its own confetti colours (`--confetti`). Kids also has
rounder corners and Poppins Bold headings; Whimsical sets h1/h2 in Lora Italic
(both fonts self-hosted, downloaded only when that theme is on). Every palette passes
the same contrast checks as the default (4.5:1 text, 3:1 input borders). While a theme
is on, theme.js sets `data-theme` to the theme's brightness; choosing Light, Dark or Device
goes back to the default theme.

## Typography

- **Inter** for the interface: headings, labels, buttons, questions.
- **Source Serif 4** only for exam texts (passages, paragraph banks, writing
  prompts' answer box), so reading feels like reading.
- Both are served from the site (`fonts/`, latin subset, variable weight, declared
  in style.css; Inter is preloaded on every page). Characters outside the subset
  (→, ✓, ✗) come from the system font, as before.

| Name | Size / line height | Weight | Use |
|---|---|---|---|
| Display | 32 / 1.15 (28 on phones) | 700, -0.02em | Page title (h1) |
| Title | 22 / 1.25 | 650 | Section heading (h2) |
| Heading | 18 / 1.35 | 600 | Card heading (h3), text title |
| Reading | 18 / 1.75 (17 on phones) | 400 serif | Exam passages |
| Body | 16 / 1.6 | 400 | Instructions, questions |
| Small | 14 / 1.5 | 400–500 | Descriptions, notes, explanations |
| Label | 12 / 1.3, +0.06em, uppercase | 600 | Kickers, part labels |

## Spacing

4px base: `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16, `--s5` 24, `--s6` 32,
`--s7` 48, `--s8` 64. Three page widths (`.wrap`):

| Width | Pages | How |
|---|---|---|
| 760px | Exercises, writing, speaking, guides, legal pages, search | default |
| 1240px from 1100px | Reading parts: text (left) and questions (right) | `.wrap.wide`, added by quiz.js |
| 1240px from 1000px | Pages to browse: the front page (and pt/), the six level homes, the teacher area, the teacher plan | `.wrap.browse`, added by brand.shell |

Text on wide pages keeps a reading measure (`.lead` 62ch). Side gutter 16px on
phones, 24px from 600px. The header is one bar across the whole window on every
page, its contents in the same 1240px, so it never changes width between pages.

## Shape and depth

Radius: `--r-sm` 6px (inline gaps, small inputs), `--r-md` 10px (buttons,
options, inputs), `--r-lg` 14px (cards, dialogs), pills 999px (chips only).
Shadows: `--shadow-sm` for cards that can be clicked; `--shadow-lg` for the
sticky action bar, dialog and toast. Everything else is flat with a 1px border.

## Page shell *(Dec 2026)*

Every page (brand.shell, run by every page writer through `brand.with_analytics` and
`brand.run`, so a rebuild keeps it):

1. `<a class="skip-link" href="#main">Skip to content</a>` first in `<body>` ("Pular para o
   conteúdo" on Portuguese pages): hidden above the window, shown at the top left on focus.
2. `<header class="site">` inside `.wrap`, drawn edge to edge (`margin-inline: calc(50% - 50vw)`,
   `body { overflow-x: clip }` so a desktop scrollbar never adds a sideways scroll).
3. `<main id="main">` around everything between the header and the footer.
4. `<footer class="site-foot">`.
5. `.wrap.browse` on the pages to browse (see Spacing): pages with level cards, the jump bar,
   the teacher area or the teacher plan.

Selectors that used `.wrap > …` use `:is(.wrap, main) > …` (style.css) or
`"main > …, .wrap > …"` (JS).

## Accessibility *(Dec 2026)*

Checked on every kind of page at 390 and 1280px, in light, dark and all seven themes
(a contrast, target, name, heading and landmark check in Playwright):

- **Contrast**: every text at least 4.5:1 (3:1 for large text), in every theme.
- **Landmarks and skip link**: one `<main>`, the skip link first.
- **Headings**: one h1; the headings inside exercises are h2 (`h2.ch`, with the look of a
  card heading; passage titles `h2.text-title`), so the page goes h1 → h2.
- **Targets**: header buttons 44 × 44px; the back link, Report a problem, Print a
  worksheet and Grammar A–Z rows have 44px tall targets without moving anything
  (negative margins); everything else at least 24px with space around it.
- **Focus**: a 2px navy ring on every control (`:focus-visible`); menus work with the
  arrow keys, Home, End and Escape.
- **Colour is never the only signal**: ✓ and ✗ go with green and red.

## Components

- **Header** *(Dec 2026)*: sticky from 600px, 60px, one bar across the window with a
  bottom border, contents within 1240px. Left: the logo (the level's own logo from
  700px, the site's on phones) and the name (hidden where space is short), then the
  six level buttons (from 700px) or the level menu ("B2 ▾", under 700px). Right: three
  44px icon buttons, Search, Class and Settings; a class student's name chip replaces
  the Class button on exercise pages.
- **Settings menu** *(Dec 2026, theme.js; replaces the Themes menu and the light/dark
  button)*: a sliders button opens one menu. *Appearance*: Light, Dark and Device (as on
  this device), three square buttons side by side, the chosen one navy-bordered on
  `--primary-soft`; the menu stays open so the change shows at once. *Theme*: every
  theme (Default first) with three colour dots and a tick on the current one; choosing
  one closes the menu. *Português* (only on pages with Portuguese explanations: the
  front page, A1 and A2): "Explicações em português", a switch (pt.js puts it in the
  slot, `window.fpSettingsSlot`). On those pages the button carries a small "PT" tag,
  outlined, filled navy while Portuguese is on. A theme's colour shows as a dot on the
  button. Arrow keys (left/right inside Appearance), Home/End, Enter and Escape work;
  clicking outside closes it. Kept in this browser: "c1prep-theme" (light/dark, none =
  device), "c1prep-skin", "c1p:pt".
- **Header level buttons** (theme.js, from 700px): the six level logos (A1, A2,
  B1, B2, C1, C2) right after the brand; the current level has a border. With a
  mouse, hovering or keyboard focus shows the level's name in a small label under the
  button (A1 Beginner, A2 Elementary, B1 Intermediate, B2 First, C1 Advanced, C2
  Proficiency) and tilts the logo. Under 700px they are one "B2 ▾" menu.
- **Buttons**: primary (navy fill), secondary (surface, strong border, navy
  text), quiet (text only). 44px tall, 10px radius. Hover darkens; focus shows a
  2px navy outline with 2px offset; disabled is 45% opacity.
- **Inputs**: 1px strong border, surface fill, 10px radius (6px inline). Focus:
  navy border + 3px soft ring. Checked: green or red border and fill plus a ✓/✗.
- **Set navigation**: previous button, a dropdown listing every set by number
  and title, next button. Works the same with 5 sets or 19.
- **Action bar**: sticks to the bottom of the screen on exercise pages, solid
  surface. Shows how many answers are filled in, then the score.
- **Part tiles**: cards with label, name, description and a chevron; the
  whole card is the link. On the home pages they are used for the exam parts,
  Writing and Personal practice.
- **Topic rows** (home pages: Grammar, Vocabulary and Games; generator/homelayout.py):
  one surface card per list, hairline dividers between rows, two columns from 640px.
  Each row: the topic number in navy (the word "Grammar"/"Vocabulary" stays for screen
  readers only), the name, the description on one line (cut with …) and a chevron;
  hover fills `--surface-2`. "Each topic has 5 sets of 10 sentences" is said once under
  the section heading instead of on every topic. Saved progress sits under the
  description. Games rows have no number.
- **Grammar groups** (A2 only, "groups" in generator/a2.json): 16px headings, each
  over its own row card; numbers keep their order inside a group. A topic that is not
  in a group yet shows under "More".
- **Jump bar** (home pages): pill links, one per section, under the search box. On
  phones it sticks to the top of the screen and scrolls sideways; from 600px it sticks
  under the header and wraps if needed. Section headings have a scroll margin so a jump
  lands just under the bars.
- **Level homes** *(Dec 2026)*: on phones the exam-part, writing, speaking and personal
  practice cards are one list like the topic rows (hairlines between rows, the
  description in two lines at most). From 1000px the page is 1240px wide: cards and
  topic rows in three columns; the search box, Continue rows and name banner keep 760px.
- **Tabs** (writing; Exercises / Grammar guide on grammar pages at every level; Exercises / How to tackle it on every
  Use of English and Reading page at B2, C1 and C2, written by generator/tips.py):
  underline tabs that scroll sideways on phones. Arrow keys move between tabs.
- **Callout**: instructions in `--surface-2` with a navy left rule. *(Dec 2026)* On phones,
  instructions longer than about six lines (key word transformations) show their first
  three, with "Show all the instructions" (theme.js). The generic note above sentence sets
  ("Each set has 15 sentences. Follow the instructions…") is hidden: brand.shell marks it
  `.generic`, and the action bar already counts the sentences.
- **Text and questions switch** *(Dec 2026, quiz.js `paneSwitch`)*: under 1100px, where a
  reading part's text and questions are one above the other, a bar sticks under the
  header with two pill buttons, Text and Questions (or Paragraphs, Sentences…: the first
  word of the side's heading). The current one is navy. Each jumps to the other part and
  back to where you were in it. Not in exam mode.
- **Model answers** (writing pages at every level, generator/writing_models.py from
  content/writing/<level>.txt): under each task, a closed `<details>` card, "Show a
  model answer" in navy with a small chevron. Open, it shows the length, the model in
  serif on `--surface-2`, and "Why it works" as a short list. Under the page intro, a
  card of the same style, "How your writing is marked, and how to check it
  yourself", lists the exam's marking criteria (three at A2, four from B1) as
  questions to ask about your own text.
- **Sentence sets** (A1/A2/B1 grammar and vocabulary, `type: "sentences"`): one
  numbered sentence per row with an inline gap. Typed gaps use the normal inline
  input; choices are pill-shaped radio chips under the sentence, and the chosen
  word fills the gap. An optional word bank sits above in its own card.
  Contractions are accepted either way (don't = do not), here and in key word
  transformations (Use of English Part 4).
- **Short texts** (A2/B1 Reading Part 1, `type: "mc-texts"`): each notice or
  message in its own box beside its options (stacked on phones). Notices are
  centred with a dark border; messages have a grey left rule and a From/To line.

- **Grammar guide** (A1/A2/B1 grammar pages, second tab): a short intro, then one
  card per point. Example lists are serif with the target form in navy bold,
  under small caps labels "The basics" and "You might also see"; an optional
  grey note line explains an example. Form tables are plain rows with hairline
  dividers. "Careful" notes use the `--surface-2` box.
- **Diagrams** (grammar guides): inline SVG on a 360-wide canvas, max 440px on
  screen, coloured only through theme tokens (`--primary` for the main form,
  `--warn` for the contrasting one, `--border-strong` for time lines), so they
  work in light and dark. Timelines run left to right with a dashed NOW marker.

- **Saved progress** (home pages, `progress.js`): a tile whose part has finished
  sets gets a line under its description with a small meter, "5 of 18 sets
  done" and the share of right answers; it turns green with a ✓ when every set
  is done. A "Continue" row in `--primary-soft` under the name banner links to
  the set left unfinished (or the next set, or a paper in progress). In the set
  menu, finished sets show their last score, with a ✓ for full marks.
- **Skill rows** (My weak spots, `weak.js`): name, one line saying what the
  skill covers, then a meter with the percentage and "7 of 11 right"; on the
  right a small secondary button ("Practise") or, for reading skills, a link to
  the next set. Up to three focus areas sit in a card at the top with the main
  button. Practice sets use the sentence-set layout with a grey instruction
  line above each question; the explanation ends with the skill and a link to
  the set the question comes from.
- **Exam mode** (`exam.js`): underline tabs, one per part, each with a count
  under it (answered/questions, then marks after the end). The action bar shows
  the clock (red in the last five minutes), the answered count, Previous part
  (an icon on phones), Next part and Finish. Finishing asks first, in a dialog
  with the look of the name dialog. Class students never see marks: the page is
  replaced by a card saying the paper is handed in, with the time used and a
  link back to the exercises, and the marks go to the teacher's sheet only.
  Everyone else gets a result card above the tabs (total in Display size, a
  table of Reading and Use of English marks with estimated Cambridge English
  Scale scores, a table of marks per part, Start a new paper / Back to all
  exercises); the bar goes, every part is marked with its explanations, the
  tab counts become marks and the answers are locked.
- **Class mode** (`log.js`, `class.html`): only students who joined with the
  class link (which saves their name) see the name chip and the home-page name
  banner and send results; nobody else is ever asked for a name. The class page
  is one card: name field and Join the class; once in, "You're in the class as
  …", Change my name, Leave the class on this device, and the level buttons.
- **Move my progress** (`progress.html` at every level, `move.js`): three cards.
  "Send your progress" says what this device holds and has the main button
  (Send to my other device, using the phone's share sheet, where there is one)
  and Copy link. "Paste a link" takes a pasted link or code. A card with a navy
  border at the top appears only when the page is opened from a link: what the
  link holds, and Add to this device. Results show under the button in green or
  red. The page loads neither log.js nor progress.js, so no name dialog opens
  before the progress (and the name) arrive. The link is `progress.html#code=` +
  `C1P1.` + base64url of the deflate-raw JSON of every `c1p:` key and the name
  (`C1P1j.` = not compressed). Adding merges and never deletes: the newer attempt
  per set, the larger counts per question, and the same link twice changes
  nothing. Nothing leaves the browser.

- **My weak spots** *(Dec 2026)*: in each group of All skills, the skills tried show in
  full; the ones not tried yet fold into one line ("Not tried yet: 12 skills · Word
  patterns, Prepositions…", a `<details>`). With no answers yet the page is under two
  phone screens (it was ten).
- **Search filters** *(Dec 2026)*: on phones each row (Level, Type) scrolls sideways
  instead of wrapping. **Crossword picker**: the same on phones.
- **Teacher area** *(Dec 2026, teach.js; styles in teachpages.STYLE)*: 1240px wide. The
  home has the intro, a free-until notice (with "What's in the plan" and Hide, kept in
  the browser as "fpe-notice-seen"), then tabs: Classes (count), My sets (count),
  Worksheets, Class screen, Account; the address keeps the tab (`#sets`, `#account`…).
  Inside a class or a set, the intro and the notice go and the class's name is the h1,
  with "← All classes" above it and the class's tabs under it. A new class opens on
  "Add students" first. Tab rows that don't fit a phone scroll sideways, fade at the
  edge and keep the chosen tab in view. Card headings in the teacher area are `h2.ch`.
- **Teacher plan** (`teacher-plan.html`, sitepages.teacher_plan) *(Dec 2026)*: kicker, h1,
  lead; a card "Free for every teacher until 31 January 2027" with the price line and
  Open the teacher area; two cards side by side from 800px, "Free for everyone" and
  "Teacher plan" (navy border), each a ✓ list; Questions as `<details>` rows. The price
  goes here in January 2027.
- **Site footer** (every page, written by generator/sitewide.py): after a 1px rule,
  the page's own note if it has one, then four links (All levels → the front
  page, Search, Level test, Privacy) and the Cambridge trademark disclaimer in 13px muted text.
- **Button links** (`a.btn`, `a.btn.secondary`): links that look like the primary
  and secondary buttons, for actions that go to another page.
- **Front page** (`index.html`, written by generator/sitepages.py) *(Dec 2026)*: a hero
  (kicker, title, a three-sentence lead, the homework card for class students, the
  search box) with the level test card beside it from 1000px (under it on phones);
  "Choose your level": six level cards (logo 48px, 40px on phones; level name; one line
  on what the level has; chevron), two per row from 640px, three from 1000px; a
  **teacher band** (the teachers icon, "For teachers", what the teacher area does, the
  free-until line, "Open the teacher area" and "The teacher plan"); "More on the site":
  Grammar A–Z (its own icon, `icons/grammar.svg`), the exam guides and Kids. From this
  browser's data it adds a "Continue" row (`a.continue`) to the level used last,
  and after a level test the card says the result and that level's card gets a
  navy border and a "Your result" pill. It loads neither log.js nor progress.js.
- **Level test** (`placement.html`, `placement.js`): six parts of 8 questions, one
  per level, as sentence sets with option chips. Above each part: "Part 2 of 6"
  and a row of six small bars (done = navy, current = soft with a navy edge).
  Under it: "5 of 8 answered" and Next part (full width on phones); trying to go
  on with gaps turns the count red and scrolls to the first gap. 6 of 8 opens the
  next part; the test stops at the first part with fewer. The result card says
  "Start with B1 Intermediate", why, a button to that level and Take the test
  again, a list of parts with scores (✓ green for passed, "Not needed" in grey),
  then every answer marked with its explanation. The result is kept in this
  browser (`c1prep-placement`) and is never sent.
- **Search** (`search.html`, `search.js`, index `search-index.js` written by
  generator/search_index.js): the grammar and vocabulary pages at every level.
  A 46px search field with a magnifier inside, then two rows of filter pills
  (Level: All, A1…C2; Type: All, Grammar, Vocabulary; the chosen one in navy,
  the label on its own line on phones). Results come as you type and the address
  keeps the search (`?q=…&level=…&kind=…`). "Topics" are level cards with a 36px
  logo, "B1 · Grammar 3", the name and description; "In the exercises" has one
  card per topic with up to 3 sentences (Show all…), the answer underlined in
  grey, matches in `<mark>` (soft navy, semibold), and "Set 2 ›" linking to
  `page.html#set-2`; 15 topics at a time. With no search, a row of suggestion
  buttons. A search of several words looks for them as a phrase first; words of
  4 letters or more also match longer words (rule out → ruled out).
  The same field, with a Search button, sits under the intro on the front page
  and every level home (it opens search.html with that level chosen).
- **Privacy, 404**: plain prose pages with the same header and footer. 404.html
  uses addresses from the site root (`/style.css`), because GitHub Pages shows it
  at any address.
- **Kids** (`kids/`, `kids.js`, `kids.css`; pages written by
  generator/kidspages.py): picture games with sound for children. The kids home
  has one big card per topic (pictures on top, name in Poppins, the stars won);
  a topic page (`kids/animals.html`) loads `kids/data/<topic>.js` and shows its
  games as cards (round icon, name, one line, three stars), one game at a time
  by address (`#listen`). Games: Look and listen, Listen and tap (4 pictures),
  Read and choose (3 words), Spell the word (letter tiles), Yes or no? and
  Listen and find (spots on one big picture, boxes in the picture's pixels).
  Rounds of 8–10; a wrong answer shakes and greys out, and the round goes on
  (Yes or no shows the right answer and a Next button). Stars from the answers
  right the first time: 90% three, 60% two, else one; kept in this browser
  (`c1p:kids`), the best one stays. Words are spoken by the browser's English
  voice (en-GB first, rate 0.85); with no English voice the word is written and
  a note says why. The pictures always sit on a cream tile (`#fff8ee`) because
  they are drawn for a light background, in dark mode and every theme too.
  Big words, tiles and buttons in Poppins; tap targets of 52–64px.
- **Games** (every level; `games.js`, `games.css`; pages written by
  generator/gamespages.py from generator/games/<level>.json into
  `<level>/data/games.js`): the game tiles under a "Games" heading above Personal
  practice, one page each (`game-scramble`, `game-pairs`, `game-odd`, `game-errors`, `game-hangman`, `game-crossword`, `game-escape`,
  `game-word`; C1's at the root). A status line on top (step on the left, score
  on the right); feedback in green ✓ / red ✗ text with the right answer shown;
  the end of a round is a centred card with the result, the best so far and
  Play again (confetti for a perfect round). Sentence scramble: word chips
  (surface, strong border, 44px) tapped into a dashed answer box, where they turn
  navy-soft; the first word is capitalised and the end mark added; a few other
  natural orders are accepted (`alt`). Memory pairs: 12 cards (3 across on
  phones, 4 from 600px) with a striped navy-soft back; phrasal verbs in bold
  navy, meanings plain; a match turns green with ✓, a miss shows ✗ for a moment.
  Odd one out: four options two by two; the frame (make …) in navy in the
  question; after answering, the odd one is green ✓, a wrong pick red ✗, and the
  reason below. Word of the day: 6×5 tiles and an on-screen keyboard; right
  place = `--ok` fill with a small ✓, wrong place = `--warn` fill with ↔, not
  in the word = `--surface-2`, with a legend under the keyboard; the same word
  for everyone at a level on a given date; guesses must be in `games-words.js`.
  Error hunt: the sentence as word buttons (18px, 1px border, navy-soft on
  hover); the wrong word turns red and struck through with ✗, a wrongly tapped
  word gets a dashed border; then three corrections as in Odd one out, and the
  wrong word is replaced in green with ✓; one point for finding, one for fixing
  (20 a round). Hangman: the clue in a small caps label and bold text, a line
  drawing (gallows in `--border-strong`, the figure in `--text`, one part per
  wrong letter, six to lose), the letters as underlined slots that shrink to fit
  14 letters at 320px, and the same keyboard as Word of the day without Enter
  and Delete; a lost word shows its missing letters in red.
  Crosswords: themed puzzles (five per level, ten at B2 and C1) as pill buttons on top (the current
  one navy, ✓ when solved); a navy-soft clue bar with previous/next arrows; the
  grid (at most 11 squares across, laid out by generator/crosswords.py) with
  small grey numbers, the current word in navy-soft and the current square with
  a 2px navy ring, empty space left blank rather than black; the keyboard with
  Delete; Check (wrong letters red and struck through), Show this word (letters
  in navy) and Clear (asks once more); Across and Down lists below, or in a
  sticky column beside the grid from 960px, where the page widens to 1100px.
  Letters are saved as you type. Escape room: a start card (story in serif), then
  a row of five door buttons (open = green with an open door, current = navy
  border, locked = greyed) with the timer and hints used on the right; each room
  is a card with "Room n of 5", the name, the story line in serif, the puzzle, a
  Show a hint button (hint on `--warn-soft`) and, when solved, "✓ Click! The door
  opens." Puzzles: answer chips with a small digit badge and a keypad lock; two
  columns of halves to match (a pair turns green with a number); answer chips
  and letter wheels; lines of a note to tap into order (serif); a paper note
  (cream, slightly tilted) with a typed answer. Open rooms can be revisited.
  Where a level has several escape rooms (B2 and C1 have six), the page opens on
  a list of story cards (number badge, title, first line of the story, and "Not
  started yet" / "In progress · time" / "✓ Escaped · best time"); inside a story a
  navy back link with its title returns to the list, keeping the progress.
  Eight tiles in all.
  Scores and today's game are kept in this browser (`c1p:games`).
- **Picture games** (A1 and A2; `games.js`, `games.css`; pages and `<level>/data/pictures.js` written by
  generator/picturegames.py from generator/pictures/words.json): a "Picture games" row section just after Games
  (no numbers, in the jump bar). Five pages: `game-picmatch` (Picture quiz: a 168px picture and four words, every
  third question a word and four pictures; wrong answers come from the same topic), `game-picpairs` (Picture pairs:
  memory cards, picture ↔ word, 6 pairs), `game-missing` (What's missing?: six pictures with their words, "I'm
  ready", then five and a "?" tile, four words to choose from; 6 rounds), `game-label` (Label the pictures: 8
  pictures from one topic with "?" labels, the word chips above them; tap a word, then its picture; a wrong picture
  shakes and the word stays chosen; score = labels right the first time) and `game-picspell` (Picture spelling:
  hangman with the picture instead of the gallows, 6 wrong letters, 5 words). A row of topic pills on top ("All
  topics" + the level's topics, the chosen one in navy; one scrolling row on phones), kept in `<level>:pictopic`;
  best scores per game and topic (`<level>:<game>:<topic>`). Pictures: one style only, OpenMoji (flat, black
  outlines), in `pics/` at the root, one file per word (`ice-cream.svg`); a `.webp`/`.png` of the same name wins, so
  generated or illustrated pictures replace them by name. They sit on the same cream tile as the kids' section
  (`#fff8ee`) in every theme. The OpenMoji credit (CC BY-SA 4.0) is a small grey line under every picture game.

## Offline

`sw.js` (written by generator/sitepages.py, registered by theme.js) keeps every
page and file a browser has opened, so it works without internet: files with
`?v=` come from the cache first (a newer version replaces the older one), pages
and everything else from the network first. A page never opened shows
`offline.html` (title "You're offline", Try again, Go to the front page).
Requests to other sites (the teacher's sheet) are not touched. The cache name
changes whenever sw.js changes, so bumping a ?v= in sitepages.py is enough.

- **Listening pages** (B2 and C1, `listening-*.html`, `listening.css` + the "listening" type in quiz.js): a
  "Play each recording twice" checkbox at the top (on by default, kept per browser), then one card per
  recording: label and situation, the player, then its questions (A–C or A–D options like reading, typed
  gaps like sentence sets). Multiple matching: one card per task with the lettered list (A–H) and one row per
  speaker with a dropdown. The **player** sits on `--surface-2`: a round 48px navy play/pause button, a
  position bar (navy fill on a `--border-strong` track) and the time; the note on the right says "Second
  listening in 5…", "Played twice" or "Recording coming soon". After checking (or Show answers) a closed
  "Transcript" card appears under each recording: serif text, speaker names in small sans bold, speaker
  headings in navy capitals.
- **Speaking tests** (C1 `speaking-N.html`, C2 `c2/speaking-N.html`, `speaking.css`, `speaking.js`; pages
  written by generator/speaking.py from content/speaking/<level>.json): one card per part under its heading,
  with the part's minutes in a grey pill. The examiner's words sit behind a 3px `--primary-soft` rule with a
  small grey EXAMINER label, in serif italic; the questions the candidates answer are a plain list. Part 2
  (C1) shows the questions printed on the candidate's sheet in a centred `--surface-2` box, then the three
  photos side by side (stacked on phones); C2's six photos sit in a 3 × 2 grid (2 across on phones) with a
  white letter badge. Photos are 3:2, tap to open the 1600px version in a dialog. C1 Part 3: the question in
  a `--primary-soft` box in the middle and the five prompts around it (stacked on phones). C2 Part 3: a
  bordered prompt card. Every timed step has a **timer**: a navy Start button (Pause, Resume, Start again),
  the time in tabular figures, a thin bar that fills, amber in the last 10 seconds, green "Time’s up" with
  two soft beeps; one timer runs at a time. Photo credits (Pexels, each name linked to its photo) close the
  page in small grey type. A test goes live (tile in a "Speaking" section after Writing, sitemap) once all
  its photos are in `photos/` (made by generator/photos.py).

## Motion

Hover and focus transitions of 120–150ms; a 150ms fade when a set changes.
Confetti on a perfect score is the only celebration. Everything is switched off
under `prefers-reduced-motion`.

## Imagery and icons

No illustrations or photos in the exercises (the grammar diagrams above are the only drawings). The kids
section is the exception: flat cartoon pictures with dark outlines on a transparent background
(`kids/img/<topic>-<word>.webp`, 512px, the drawing 448px across) and one scene per topic
(`kids/img/scene-<topic>.webp`, 1200px wide). The current pictures are placeholders made with Gemini. The Speaking
tests use real photos from Pexels (free licence, photographers credited on the page), cropped to 3:2. Icons are simple 1.75px-stroke line icons drawn
inline (chevrons, sun/moon, reset), in `currentColor`.

## Logo

**Future Perfect English** (the site). Drawn from Pedro's sketch (23 Nov 2026): an F whose top bar rises into
an arrow, and whose middle bar flows into the bowl of an upright P with a D-shaped bowl (option 3 "Upright" of the
five he was shown). Heavy strokes like the level letters (11 units on a 100-unit grid at 70 high), ends cut flat with
both stems square on the baseline, sharp corners, a solid triangular arrowhead. On the navy (`#1f4e79`) tile the
letters are cream (`#f7f5f0`) and the arrowhead light blue (`#a9c9eb`), as the numbers in the level marks. Corner
radius 22. The name beside it is Inter Display Bold, "English" in navy (light blue `#8fb8e3` on dark), converted to
outlines. Drawn by generator/logo.py.

| File | Use | Notes |
|---|---|---|
| `fp-icon.svg` | Browser tab and header logo (theme.js) on the site-wide and kids pages | Rounded tile, mark 70 high, strokes 11 |
| `fp-icon.ico` | Browsers without SVG icons | 16 px one colour, mark 86 high, strokes 13.5; 32 and 48 px mark 78 high |
| `fp-apple-touch-icon.png` | Phone home screen (site-wide and kids pages) | 180 px, square and full-bleed (the phone rounds it) |
| `icon-192.png`, `icon-512.png` | Web app (manifest.webmanifest) | As fp-icon.svg |
| `icon-maskable-512.png` | Android home screen | Full-bleed navy, mark 58 high, inside the 80% safe circle |
| `logo.svg`, `logo-dark.svg` | The tile and the name on one line, for light and dark backgrounds | Text as outlines |
| `logo-mark.svg` | The mark alone in navy, transparent | For light backgrounds |
| `og-image.png` | Share preview (Open Graph), 1200×630 | Page background, the logo, "English practice, from A1 to C2", the six level marks, the address; generator/ogimage.py |

Site icon links carry `?v=2` (`V["fp"]` in sitepages.py); bump it whenever these icons change.

**Levels.** One mark per level, same construction: the level in Inter Display Bold,
converted to outlines, on a navy (`#1f4e79`) tile. The letter is cream
(`#f7f5f0`), the number light blue (`#a9c9eb`). 64-unit grid, corner radius
14, letter cap height 30, letter and number almost touching (0.2–0.4 gap),
optically centred. Level pages show their level's mark in the tab and the header.

| File | Use | Notes |
|---|---|---|
| `favicon.svg` | Browser tab, site header (theme.js) | Rounded tile |
| `favicon.ico` | Browsers without SVG icons | 16 and 32 px drawn larger (cap 35, radius 12) so they stay legible; 48 px as the SVG |
| `apple-touch-icon.png` | Phone home screen | 180 px, square and full-bleed (the phone rounds it), cap 27 |

The root `favicon.*` and `apple-touch-icon.png` are the C1 mark, not the site's icon:
C1 lives at the root (its home page is `c1.html`; `index.html` is the site's front
page), A1 in `a1/`, A2 in `a2/`, B1 in `b1/`, B2 in `b2/`, C2 in `c2/`. Site-wide
pages (front page, level test, about, terms, privacy, 404) carry `data-site` on `<html>`, so no
level button is marked as current. The A1
mark is the A2 mark's A with the B1 mark's 1 (same 0.34 gap as in B1). In the A2
mark the gap is wider at the baseline (about 1) because the A's diagonal leaves
the top open; B1 keeps the same 1.4 closest gap as B2. Level icon links carry `?v=2`;
bump it whenever the level icons change.
