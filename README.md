# Standards-compliant HTML escaper and unescaper

[Standards-compliant](https://developer.mozilla.org/en-US/docs/Glossary/Character_reference) HTML escape and unescape methods.

* Escapes the characters that are significant to an HTML parser, plus the no-break space
* Unescapes all [2231 possible named entities](https://html.spec.whatwg.org/entities.json), decimal and hexadecimal code patterns
* Forgiving by default. Will skip invalid escape patterns when unescaping. Optional *strict mode* will error when an invalid escape code is encountered
* No dependencies

## Installation

```sh
npm install standard-html-escaper
```

## Usage
```ts
import { escapeHtml, unescapeHtml } from 'standard-html-escaper'

const escapedText = escapeHtml(myText)
const unescapedText = unescapeHtml(escapedText)
```
## Methods

### `escapeHtml(text: string)`

Escapes a string.

Replaces every occurrence of these characters with an escape code:

* `&`: `&amp;`
* `<`: `&lt;`
* `>`: `&gt;`
* `'`: `&#39;`
* `"`: `&quot;`
* a no-break space (U+00A0): `&nbsp;`

The escaping algorithm in the standard writes escape codes for `&`, `<`, `>`, the no-break space, and `"` when the text is an attribute value. This function escapes `"` and `'` in every context, which is safe in any quoting style, so the output always parses back to the original text.

The no-break space is escaped because it is indistinguishable from a plain space in an editor, a terminal, or a diff. A formatter or a hand edit can replace one with the other without anyone noticing, and `&nbsp;` is the only form that survives that. Escaping a handful of characters rather than the whole non-ASCII range is generally recommended, since not all decoders handle less common escape codes correctly.

`&#39;` is commonly used instead of the equivalent named entity `&apos;`, to ensure compatibility with the widest range of `unescape` implementations.

### `unescapeHtml(text: string, options)`

Unescapes a string.

Handles all escape patterns specified in the standard:

* All 2231 possible named entities, like `&lt;`, `&angle;` or `&rightleftharpoons;`
* Decimal encoded codepoints, like `&#12;`, `&#9132;` or `&#153412;`
* Hexadecimal encoded codepoints, like `&#x9a;`, `&#Xb915f;` or `&#XE523A6;`

Numeric references follow the standard's replacement rules: `&#0;` decodes to U+FFFD, the 27 values in the range `0x80` to `0x9F` that have a Windows-1252 character are replaced by that character (for example `&#x9a;` decodes to `š`), the other five values in that range (`0x81`, `0x8D`, `0x8F`, `0x90`, `0x9D`) are kept as control characters, and surrogate values or values above `0x10FFFF` decode to U+FFFD.

Every escape code must end with a semicolon. The standard treats a missing semicolon as a parse error, so a reference written without one is left as written: `&copy 2024` stays `&copy 2024`, and so do `&amp` and `&#128`.

Documents written before HTML5 rely on the semicolon-less form, where 106 of the named entities, such as `&copy`, `&amp` and `&nbsp`, are decoded by browsers without the semicolon. Pass `allowSemicolonlessReferences: true` to decode them the same way. Only those 106 names match, the longest matching name is consumed, and the text is read as text content rather than as an attribute value, so `&notit;` becomes `¬it;` and `&copy=1` becomes `©=1`.

`options`:
* `strict`: throw an error when an invalid escape code is encountered: an unknown named reference, a reference without a terminating semicolon, a malformed numeric reference, or a numeric value that is not a valid Unicode scalar value. Otherwise, decode what can be decoded and leave the rest of the text unchanged. Defaults to `false`
* `allowSemicolonlessReferences`: decode named and numeric references that omit the terminating semicolon. Applies to the forgiving path only, so `strict` throws for those references whether the option is set or not. Defaults to `false`

## Other exports

### `htmlEntitiesTable`

The full [WHATWG HTML entities table](https://html.spec.whatwg.org/entities.json), as a JavaScript object. Contains all named entities and their decoded values, both as strings and sequences of integer codepoints.

The published list is mirrored in the repository at `reference/entities.json`, and the test suite compares the exported object with that mirror entry by entry. Treat the object as read-only, since `unescapeHtml` reads it directly.

## Release notes

### 0.3.0

`unescapeHtml` was rewritten as a linear scanner in place of the previous regular expression, and now follows the standard's character reference rules:

* Numeric references are replaced as the standard specifies: `&#0;` becomes U+FFFD, the 27 values in `0x80` to `0x9F` that have a Windows-1252 character are replaced by it, and surrogates or values above `0x10FFFF` become U+FFFD.
* The semicolon-less form is opt-in. Unless `allowSemicolonlessReferences` is set, every reference must end with `;`, and the reference is left as written otherwise. With the option, the 106 legacy names decode and the longest matching name is consumed, so `&notit;` decodes to `¬it;`, and numeric references without `;` decode as well.
* Strict mode reports a missing semicolon, an unknown name, a malformed numeric reference and an invalid scalar value, and no longer throws on ordinary text that contains `&`.
* `escapeHtml` now writes a no-break space as `&nbsp;`, as the standard's escaping algorithm does, so the escape survives an editor or formatter that cannot see the difference between a no-break space and a plain space.

This release changes the output of `unescapeHtml` for input that contains plain text with `&`, and the output of `escapeHtml` for text that contains a no-break space, so it is a minor version rather than a patch.

## License

MIT
