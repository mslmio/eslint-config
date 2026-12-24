# eslint-config

Shared ESLint flat config. Consumer-facing docs are in `README.md`; this file is the
design rationale behind the rules, for anyone changing them.

## Surprises

- **Plain ESM `.js`, no build step, no `dist/`.** A sibling package would normally compile TS to
  `dist/` and publish that. This one does not: ESLint flat configs are loaded as JS by ESLint
  itself, and a build step only adds a way for the published config to disagree with the source.
  `files` in `package.json` ships `index.js`, `plugin.js` and `rules/` verbatim.
- **A rule here is only allowed to encode a convention that is already written down.** The value
  is that the doc and the check cannot drift; a lint rule with no doc behind it is a new house rule
  invented by whoever was on shift. Adding a rule means writing the convention down first, and
  giving the rule a `docsUrl` option so a consumer can point at their own.
- **`us-spelling` uses an explicit word map, never an `-ise`/`-ize` pattern.** A pattern flags
  `enterprise`, `surprise`, `advertise` and `otherwise`, all of which are correct US English. The
  map is the reason the rule is usable at `error`. An `-ise` verb is listed once, in `ISE_VERBS`,
  and matched in every form, also behind an `ISE_PREFIXES` prefix (un-, re-, de-...) by one pattern
  beside the map: listing those forms in the map tripled the rule's time. `analyse` stays out of
  it, since `analyses` is also the US plural.
  Any other word lists every form on its family's line: the map matches whole words, so
  `catalogue` alone let `catalogued` through until 2.2.0.
- **`require-leading-with-text-size` must tell a size from a color.** `text-[0.8125rem]` is the bug;
  `text-[oklch(...)]` is a color and needs no line height. `isLength` is what separates them - a
  naive `text-\[` match makes the rule unusable. **An unhinted variable is a color**:
  Tailwind reads `text-[var(--x)]` and `text-(--x)` as `color`, and only a `length:` hint makes one a
  size. Until 1.1.1 the rule called `var()` a size, and the "fix" it prompted
  (`text-[var(--chart-2)]/[1.5]`) compiled to an invalid 150% color-mix that dropped the color.
- **`no-property-shorthand` exists because the built-in `object-shorthand` is a near-miss.** Its
  `"never"` setting also bans METHOD shorthand (`create(ctx) {}`), which the convention never
  asked for and which is the mandatory idiom for an ESLint visitor - the config could not lint
  itself.
  The custom rule checks `parent.type === "ObjectExpression"`, which is also what keeps it off
  destructuring and imports; both parse as shorthand `Property` nodes and both are exempt.
- **`no-invisible-characters` refuses the bidi controls everywhere but the zero-width characters only in
  code.** An override or isolate reorders what a reader sees inside a string or a comment as much as in
  code, which is the whole Trojan Source attack, so it is refused wherever it is. A joiner, non-joiner,
  zero-width space or direction mark is text: when the rule was written (2026-10-16) the only three in
  any of our JS/TS were a non-joiner inside Persian words in a provider catalog (twice) and a joiner in
  an emoji sequence in a test. Outside a string, template, regex, JSX text or comment, the same
  character makes two names look like one, so there it is refused. It reads the source text, not the
  AST, so it needs no parser support, and a leading BOM, which ESLint strips, never reaches it.
- **`no-request-close` asks who made the request, not only what it is called.** `req` is also the name for
  a request the code sends, whose `close` does say the exchange is over. So one that a call or `new` made, or
  typed `ClientRequest`, is left alone, and so is one whose `data` or `end` the same code listens for, since
  `close` is how it notices an upload cut off. The price is a handler's request that a helper hands over
  (`getRequest()`) or that is reached as `ctx.req`: an error that stops a build should miss one rather than be
  wrong about one.
