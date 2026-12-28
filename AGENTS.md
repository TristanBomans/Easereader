# AGENTS.md — 

Dit document legt de ontwerp- en codeerfylosofie vast voor de  frontend, zodat toekomstige agents consistent blijven zonder telkens opnieuw de context te moeten reconstrueren.

## Projectcontext


- **React 19** + **TypeScript strict**
- **Vite 8**
- **Tailwind CSS 4** via `@tailwindcss/vite`
- **TanStack Query** voor server-state
- **Lucide React** voor iconen
- Kleine getypeerde fetch-client in `src/lib/api.ts`; alle queries en mutaties in `src/lib/data.ts`

De app is **mobile-first**: ontwerp voor iPhone SE (375×667) en Galaxy S25 (360×780), daarna pas breder. Vier tabs (`src/screens`) en bottom sheets (`src/sheets`). Tab en sheet leven in de browsergeschiedenis (`src/lib/route.ts`), zodat de terugknop een sheet sluit. Het doel van de app is een boek naar de Kindle sturen: dat is altijd de opvallendste actie, downloaden is secundair.

## Visuele fylosofie (t3code-geïnspireerd)

De UI is donker, ingetogen en informatiedicht. Geen grote gradients, felle glows of overdreven witruimte. De visuele hiërarchie ontstaat door:

- Zeer subtiele contrastverschillen tussen achtergrondlagen.
- Haarlijn-borders die structureel scheiden zonder zwaar aan te voelen.
- Kleur die vrijwel altijd semantisch is: status, acties, links.
- Compacte controls en dichte informatie.

### Designprincipes

1. **Donker als standaard**: bijna-zwarte neutrale achtergrond, kaarten nauwelijks lichter. Respecteer ook het lichte thema in `index.css` en gebruik de gedeelde kleurentokens.
2. **Subtiele diepte**: `bg` → `surface` → `elevated` zijn kleine stappen van 2–4% wit.
3. **Borders zijn structureel**, niet decoratief: 1px, laag contrast (`rgba(255,255,255,0.09)`), vaak alleen om kaarten en secties.
4. **Kleur is semantisch**:
   - `primary` voor links, focus en belangrijke acties.
   - `destructive` voor verwijderen / onherroepelijke acties.
   - `success` / `warning` / `info` voor statusbadges.
   - Vermijd willekeurige accentkleuren in tekst of iconen.
5. **Rustig en raakbaar**:
   - Raakvlakken minstens 44px; een chip mag kleiner ogen maar niet kleiner raken.
   - Lijsten als `divide-y` rijen met hairline-scheiding, geen boxed kaart per item.
   - Tekstvelden 16px, anders zoomt iOS in.
6. **Typografie**:
   - `DM Sans` (zelf gehost) met systeem-fallbacks. Body 15px, metadata 13px, koppen maximaal `font-medium`.
   - `tabular-nums` voor bytes, aantallen en datums.
7. **Hover/focus**:
   - Hover: lichte achtergrondverhoging (`hover`).
   - Focus: outline van 2px in `accent`.
   - Transities 120–180ms, `ease-out`.
8. **Respecteer `prefers-reduced-motion`** — zie `index.css`.

## Design tokens

Gedefinieerd in `frontend/src/index.css`, met een lichte variant onder `html[data-theme="light"]`: `bg` (puur zwart voor OLED), `surface`, `elevated`, `hover`, `border`, `border-strong`, `fg`, `fg-2`, `fg-3`, `primary` (vlak), `accent` (tekst en iconen), `danger`, `success`. Voeg geen harde kleurcodes toe in componenten.

## Bouwstenen

`src/ui` bevat onder meer `Button`, `Chip`, `Field`, `Sheet`, `BookRow`, `SendButton` en `EmptyState`. Op brede schermen wordt een `Sheet` een gecentreerde dialog en verhuizen de tabs naar de header. Meldingen gaan via `showToast` en `showError`; er is er altijd maar één zichtbaar.

## Toegankelijkheid

- Contrast moet WCAG AA halen.
- Focus-visible ringen moeten zichtbaar zijn.
- Knoppen en rijen die klikbaar zijn moeten `role`, `tabIndex`, keyboard handlers en `aria-label` hebben waar nodig.
- Geen informatie alleen via kleur overdragen.

## Wanneer je twijfelt

1. Kijk hoe een vergelijkbare pagina of component het al doet.
2. Gebruik de bestaande tokens, niet nieuwe kleurcodes.
3. Houd het donker, rustig en semantisch.
4. Test op kleine viewport-breedtes.
5. Laat `npm run typecheck`, `npm run lint` en `npm test` slagen voor je commit.

## Broninspiratie

De visuele richting is los geïnspireerd op [t3code](file:///Users/tristan/Documents/Projects/t3code/apps/web/src/index.css): DM Sans, subtiele dark-mode oppervlakken, hairline borders, compacte controls en semantisch kleurgebruik. Niet letterlijk overgenomen, maar dezelfde ingetogen hiërarchie.
