import { test, expect } from 'vitest'
import { escapeHtml, htmlEntitiesTable, unescapeHtml } from '../src/Exports.ts'

// The expected replacements for numeric references in the range 0x80 to 0x9F,
// as defined by the WHATWG HTML standard. The table is intentionally written
// out here so that the test does not reuse the implementation's own table.
const c1ReplacementExpectations: Record<number, string> = {
	0x80: '\u20AC',
	0x82: '\u201A',
	0x83: '\u0192',
	0x84: '\u201E',
	0x85: '\u2026',
	0x86: '\u2020',
	0x87: '\u2021',
	0x88: '\u02C6',
	0x89: '\u2030',
	0x8A: '\u0160',
	0x8B: '\u2039',
	0x8C: '\u0152',
	0x8E: '\u017D',
	0x91: '\u2018',
	0x92: '\u2019',
	0x93: '\u201C',
	0x94: '\u201D',
	0x95: '\u2022',
	0x96: '\u2013',
	0x97: '\u2014',
	0x98: '\u02DC',
	0x99: '\u2122',
	0x9A: '\u0161',
	0x9B: '\u203A',
	0x9C: '\u0153',
	0x9E: '\u017E',
	0x9F: '\u0178'
}

test(`Decodes the numeric references reported in issue #1`, () => {
	expect(unescapeHtml('&#128;')).toBe('\u20AC')
	expect(unescapeHtml('&#146;')).toBe('\u2019')
	expect(unescapeHtml('&#150;')).toBe('\u2013')
	expect(unescapeHtml('&#x9a;')).toBe('\u0161')
})

test(`Decodes every defined replacement in the 0x80 to 0x9F range`, () => {
	for (const [codepointText, expectedCharacters] of Object.entries(c1ReplacementExpectations)) {
		const codepoint = Number(codepointText)
		const expectedMessage = `codepoint 0x${codepoint.toString(16)}`

		expect(unescapeHtml(`&#${codepoint};`), `decimal ${expectedMessage}`).toBe(expectedCharacters)
		expect(unescapeHtml(`&#x${codepoint.toString(16)};`), `hexadecimal ${expectedMessage}`).toBe(expectedCharacters)
		expect(unescapeHtml(`&#x${codepoint.toString(16).toUpperCase()};`), `uppercase hexadecimal ${expectedMessage}`).toBe(expectedCharacters)
	}
})

test(`Keeps the five unmapped code points in the 0x80 to 0x9F range`, () => {
	for (const codepoint of [0x81, 0x8D, 0x8F, 0x90, 0x9D]) {
		expect(unescapeHtml(`&#${codepoint};`), `codepoint 0x${codepoint.toString(16)}`).toBe(String.fromCodePoint(codepoint))
	}
})

test(`Replaces the null character reference`, () => {
	expect(unescapeHtml('&#0;')).toBe('\uFFFD')
	expect(unescapeHtml('&#0000;')).toBe('\uFFFD')
	expect(unescapeHtml('&#x0;')).toBe('\uFFFD')
})

test(`Replaces surrogate and out-of-range values in the default mode`, () => {
	expect(unescapeHtml('&#xD800;')).toBe('\uFFFD')
	expect(unescapeHtml('&#xDFFF;')).toBe('\uFFFD')
	expect(unescapeHtml('&#x110000;')).toBe('\uFFFD')
	expect(unescapeHtml('&#99999999999;')).toBe('\uFFFD')
})

test(`Throws for surrogate and out-of-range values in strict mode`, () => {
	expect(() => unescapeHtml('&#xD800;', { strict: true })).toThrow()
	expect(() => unescapeHtml('&#xDFFF;', { strict: true })).toThrow()
	expect(() => unescapeHtml('&#x110000;', { strict: true })).toThrow()
	expect(() => unescapeHtml('&#99999999999;', { strict: true })).toThrow()
})

test(`Keeps noncharacters, control characters and whitespace values unchanged`, () => {
	expect(unescapeHtml('&#xFFFF;')).toBe('\uFFFF')
	expect(unescapeHtml('&#xFDD0;')).toBe('\uFDD0')
	expect(unescapeHtml('&#x1FFFE;')).toBe('\u{1FFFE}')
	expect(unescapeHtml('&#x10FFFF;')).toBe('\u{10FFFF}')
	expect(unescapeHtml('&#9;')).toBe('\t')
	expect(unescapeHtml('&#10;')).toBe('\n')
	expect(unescapeHtml('&#12;')).toBe('\f')
	expect(unescapeHtml('&#13;')).toBe('\r')
	expect(unescapeHtml('&#127;')).toBe('\u007F')
})

test(`Decodes numeric references with leading zeros`, () => {
	expect(unescapeHtml('&#000080;')).toBe('P')
	expect(unescapeHtml('&#x0000009a;')).toBe('\u0161')
	expect(unescapeHtml('&#0000000;')).toBe('\uFFFD')
})

test(`Decodes astral code points`, () => {
	expect(unescapeHtml('&#x1D504;')).toBe('\u{1D504}')
	expect(unescapeHtml('&#120068;')).toBe('\u{1D504}')
	expect(unescapeHtml('&#x10000;')).toBe('\u{10000}')
	expect(unescapeHtml('&#x104FFFF;')).toBe('\uFFFD')
})

test(`Replaces both halves of a surrogate pair written as two references`, () => {
	// Each reference holds a surrogate code point on its own, so both are
	// replaced and the pair is never combined into U+1F600.
	expect(unescapeHtml('&#xD83D;&#xDE00;')).toBe('\uFFFD\uFFFD')
	expect(unescapeHtml('&#55357;&#56832;')).toBe('\uFFFD\uFFFD')
})

test(`Leaves numeric references without a terminating semicolon unchanged by default`, () => {
	expect(unescapeHtml('&#128')).toBe('&#128')
	expect(unescapeHtml('&#x9a')).toBe('&#x9a')
	expect(unescapeHtml('&#65abc')).toBe('&#65abc')
})

test(`Decodes numeric references without a terminating semicolon when the option allows them`, () => {
	expect(unescapeHtml('&#128', { allowSemicolonlessReferences: true })).toBe('\u20AC')
	expect(unescapeHtml('&#x9a', { allowSemicolonlessReferences: true })).toBe('\u0161')
	expect(unescapeHtml('&#65abc', { allowSemicolonlessReferences: true })).toBe('Aabc')
})

test(`Throws for numeric references without a terminating semicolon in strict mode`, () => {
	expect(() => unescapeHtml('&#128', { strict: true })).toThrow()
	expect(() => unescapeHtml('&#x9a', { strict: true })).toThrow()
	expect(() => unescapeHtml('&#128', { strict: true, allowSemicolonlessReferences: true })).toThrow()
	expect(() => unescapeHtml('&#x9a', { strict: true, allowSemicolonlessReferences: true })).toThrow()
})

test(`Leaves malformed numeric references unchanged in the default mode`, () => {
	expect(unescapeHtml('&#')).toBe('&#')
	expect(unescapeHtml('&#x')).toBe('&#x')
	expect(unescapeHtml('&#;')).toBe('&#;')
	expect(unescapeHtml('&#abc;')).toBe('&#abc;')
	expect(unescapeHtml('&#xzy;')).toBe('&#xzy;')
})

test(`Throws for malformed numeric references in strict mode`, () => {
	expect(() => unescapeHtml('&#', { strict: true })).toThrow()
	expect(() => unescapeHtml('&#x', { strict: true })).toThrow()
	expect(() => unescapeHtml('&#x;', { strict: true })).toThrow()
	expect(() => unescapeHtml('&#abc;', { strict: true })).toThrow()
})

test(`Decodes every semicolon-terminated named entity in the table`, () => {
	for (const [escapeCode, entity] of Object.entries(htmlEntitiesTable)) {
		if (!escapeCode.endsWith(';')) {
			continue
		}

		expect(unescapeHtml(escapeCode), `entity ${escapeCode}`).toBe(entity.characters)
	}
})

test(`Decodes every semicolon-less legacy entity in the table when the option allows them`, () => {
	for (const [escapeCode, entity] of Object.entries(htmlEntitiesTable)) {
		if (escapeCode.endsWith(';')) {
			continue
		}

		expect(unescapeHtml(escapeCode, { allowSemicolonlessReferences: true }), `entity ${escapeCode}`).toBe(entity.characters)
	}
})

test(`Decodes the semicolon-less entities reported in issue #1 when the option allows them`, () => {
	expect(unescapeHtml('&copy 2024', { allowSemicolonlessReferences: true })).toBe('\u00A9 2024')
	expect(unescapeHtml('&copy', { allowSemicolonlessReferences: true })).toBe('\u00A9')
	expect(unescapeHtml('&amp', { allowSemicolonlessReferences: true })).toBe('&')
	expect(unescapeHtml('&nbsp', { allowSemicolonlessReferences: true })).toBe('\u00A0')
	expect(unescapeHtml('&AElig', { allowSemicolonlessReferences: true })).toBe('\u00C6')
})

test(`Leaves semicolon-less named references unchanged by default`, () => {
	expect(unescapeHtml('&copy 2024')).toBe('&copy 2024')
	expect(unescapeHtml('&copy')).toBe('&copy')
	expect(unescapeHtml('&amp')).toBe('&amp')
	expect(unescapeHtml('&nbsp')).toBe('&nbsp')
	expect(unescapeHtml('&AElig')).toBe('&AElig')
	expect(unescapeHtml('&notit;')).toBe('&notit;')
	expect(unescapeHtml('&sup12;')).toBe('&sup12;')
	expect(unescapeHtml('&frac12')).toBe('&frac12')
})

test(`Consumes only the longest matching legacy entity name when the option allows them`, () => {
	expect(unescapeHtml('&notit;', { allowSemicolonlessReferences: true })).toBe('\u00ACit;')
	expect(unescapeHtml('&noti;', { allowSemicolonlessReferences: true })).toBe('\u00ACi;')
	expect(unescapeHtml('&notin', { allowSemicolonlessReferences: true })).toBe('\u00ACin')
	expect(unescapeHtml('&notin;', { allowSemicolonlessReferences: true })).toBe('\u2209')
	expect(unescapeHtml('&ampx', { allowSemicolonlessReferences: true })).toBe('&x')
})

test(`Consumes the longest legacy entity name that ends with a digit`, () => {
	// The legacy names are not closed under prefix removal: `&sup1`, `&sup2` and
	// `&sup3` are recognized without a semicolon, while `&sup` is recognized only
	// with one.
	expect(unescapeHtml('&sup')).toBe('&sup')
	expect(unescapeHtml('&sup;')).toBe('\u2283')
	expect(unescapeHtml('&sup1')).toBe('&sup1')
	expect(unescapeHtml('&sup3;')).toBe('\u00B3')
	expect(unescapeHtml('&frac1')).toBe('&frac1')

	const options = { allowSemicolonlessReferences: true }

	expect(unescapeHtml('&sup1', options)).toBe('\u00B9')
	expect(unescapeHtml('&sup1x', options)).toBe('\u00B9x')
	expect(unescapeHtml('&sup12;', options)).toBe('\u00B92;')
	expect(unescapeHtml('&frac12', options)).toBe('\u00BD')
	expect(unescapeHtml('&frac123', options)).toBe('\u00BD3')
})

test(`Leaves semicolon-less references followed by an equals sign unchanged by default`, () => {
	// A reference followed by `=` or by an ASCII alphanumeric character is kept
	// as text inside an attribute value, and decoded in text content. The
	// default refuses the form outright, so the two contexts cannot disagree.
	expect(unescapeHtml('&copy=1')).toBe('&copy=1')
	expect(unescapeHtml('&amp=1')).toBe('&amp=1')
	expect(unescapeHtml('&lt=')).toBe('&lt=')
	expect(unescapeHtml('&gtx')).toBe('&gtx')
})

test(`Decodes semicolon-less references followed by an equals sign when the option allows them`, () => {
	// The library always follows the text-content reading, so a reference
	// followed by `=` decodes when the semicolon-less form is enabled.
	const options = { allowSemicolonlessReferences: true }

	expect(unescapeHtml('&copy=1', options)).toBe('\u00A9=1')
	expect(unescapeHtml('&amp=1', options)).toBe('&=1')
	expect(unescapeHtml('&lt=', options)).toBe('<=')
	expect(unescapeHtml('&gtx', options)).toBe('>x')
})

test(`Throws for semicolon-less references in strict mode`, () => {
	expect(() => unescapeHtml('&copy', { strict: true })).toThrow()
	expect(() => unescapeHtml('&notit;', { strict: true })).toThrow()
	expect(() => unescapeHtml('&ampx', { strict: true })).toThrow()
	expect(() => unescapeHtml('&copy', { strict: true, allowSemicolonlessReferences: true })).toThrow()
	expect(() => unescapeHtml('&notit;', { strict: true, allowSemicolonlessReferences: true })).toThrow()
	expect(() => unescapeHtml('&ampx', { strict: true, allowSemicolonlessReferences: true })).toThrow()
})

test(`Leaves unknown named references unchanged in the default mode`, () => {
	expect(unescapeHtml('&foo;')).toBe('&foo;')
	expect(unescapeHtml('&foo')).toBe('&foo')
	expect(unescapeHtml('&;')).toBe('&;')
	expect(unescapeHtml('&')).toBe('&')
	expect(unescapeHtml('& b')).toBe('& b')
})

test(`Throws for unknown named references in strict mode`, () => {
	expect(() => unescapeHtml('&foo;', { strict: true })).toThrow()
	expect(() => unescapeHtml('&;', { strict: true })).toThrow()
})

test(`Does not throw for ordinary ampersands in strict mode`, () => {
	expect(unescapeHtml('AT&T and Bob;', { strict: true })).toBe('AT&T and Bob;')
	expect(unescapeHtml('a & b', { strict: true })).toBe('a & b')
})

test(`Decodes references surrounded by plain text`, () => {
	expect(unescapeHtml('a&#128;b &copy; c')).toBe('a\u20ACb \u00A9 c')
	expect(unescapeHtml('&amp;&lt;&gt;')).toBe('&<>')
	expect(unescapeHtml('')).toBe('')
})

test(`Decodes adjacent ampersands`, () => {
	expect(unescapeHtml('&&')).toBe('&&')
	expect(unescapeHtml('&&amp;')).toBe('&&')
	expect(unescapeHtml('&#38;&#38;')).toBe('&&')
	expect(unescapeHtml('&amp;&amp;')).toBe('&&')
})

test(`Does not decode references that its own output produces`, () => {
	// The decoded characters are written as text and are never scanned again, so
	// an escaped escape code decodes in a single pass only.
	expect(unescapeHtml('&#38;lt;')).toBe('&lt;')
	expect(unescapeHtml('&#x26;lt;')).toBe('&lt;')
	expect(unescapeHtml('&#38;#38;')).toBe('&#38;')
	expect(unescapeHtml('&amp;lt;')).toBe('&lt;')
	expect(unescapeHtml('&amp;amp;')).toBe('&amp;')
	expect(unescapeHtml('&amp;not;')).toBe('&not;')
	expect(unescapeHtml('&amp;#38;')).toBe('&#38;')
})

test(`Treats an explicit non-strict option like the default`, () => {
	const text = '&copy &#128; &#xD800; &foo; &#'

	expect(unescapeHtml(text, { strict: false })).toBe(unescapeHtml(text))
})

test(`Round trips escaped text`, () => {
	const text = `Ampersand & angle < bracket > quote " apostrophe ' and \u00A9 and a no-break\u00A0space`

	expect(unescapeHtml(escapeHtml(text))).toBe(text)
})
