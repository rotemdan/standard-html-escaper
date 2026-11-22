import fs from 'fs'
import { test, expect } from 'vitest'
import { type HtmlEntitiesTableElement, htmlEntitiesTable } from '../src/HtmlEntitiesTable.ts'

// The source file is read as text so that duplicate keys, which a JavaScript
// object literal silently collapses, can be detected.
const sourceText = fs.readFileSync(new URL('../src/HtmlEntitiesTable.ts', import.meta.url), 'utf8')

// The mirror of the published WHATWG list, so that the table can be verified
// without a network request.
const specificationEntries = Object.entries(
	JSON.parse(fs.readFileSync(new URL('../reference/entities.json', import.meta.url), 'utf8')) as Record<string, HtmlEntitiesTableElement>
)

const sourceEntryPattern = /^\t"(&[A-Za-z0-9]+;?)": \{ "codepoints": \[([0-9, ]+)\], "characters": "(.*)" \},?$/gm

const sourceEntries = [...sourceText.matchAll(sourceEntryPattern)].map((match) => ({
	escapeCode: match[1],
	codepoints: match[2].split(', ').map((codepoint) => Number(codepoint)),
	characters: JSON.parse(`"${match[3]}"`) as string
}))

const knownEntityExpectations: Record<string, string> = {
	'&amp;': '\u0026',
	'&AMP;': '\u0026',
	'&lt;': '\u003C',
	'&LT;': '\u003C',
	'&gt;': '\u003E',
	'&GT;': '\u003E',
	'&quot;': '\u0022',
	'&QUOT;': '\u0022',
	'&apos;': '\u0027',
	'&nbsp;': '\u00A0',
	'&copy;': '\u00A9',
	'&COPY;': '\u00A9',
	'&reg;': '\u00AE',
	'&REG;': '\u00AE',
	'&not;': '\u00AC',
	'&frac12;': '\u00BD',
	'&half;': '\u00BD',
	'&there4;': '\u2234',
	'&notin;': '\u2209',
	'&CounterClockwiseContourIntegral;': '\u2233',
	'&Dot;': '\u00A8',
	'&NewLine;': '\n',
	'&Tab;': '\t',
	'&zwj;': '\u200D',
	'&zwnj;': '\u200C',
	'&ThinSpace;': '\u2009',
	'&fjlig;': 'fj',
	'&NotEqualTilde;': '\u2242\u0338',
	'&ThickSpace;': '\u205F\u200A',
	'&nvgt;': '\u003E\u20D2',
	'&bne;': '\u003D\u20E5',
	'&angmsdaa;': '\u29A8',
	'&Afr;': '\u{1D504}',
	'&zscr;': '\u{1D4CF}'
}

test(`Matches the mirrored WHATWG entities list`, () => {
	expect(specificationEntries.map(([escapeCode]) => escapeCode)).toEqual(Object.keys(htmlEntitiesTable))

	for (const [escapeCode, specificationElement] of specificationEntries) {
		const tableElement = htmlEntitiesTable[escapeCode]

		expect(tableElement.codepoints, `codepoints of ${escapeCode}`).toEqual(specificationElement.codepoints)
		expect(tableElement.characters, `characters of ${escapeCode}`).toBe(specificationElement.characters)
	}
})

test(`Parses every table entry from the source file`, () => {
	expect(sourceEntries.length).toBe(2231)
	expect(sourceEntries.length).toBe(Object.keys(htmlEntitiesTable).length)
})

test(`Contains no duplicate keys in the source file`, () => {
	const escapeCodes = sourceEntries.map((entry) => entry.escapeCode)
	const uniqueEscapeCodes = new Set(escapeCodes)

	expect(uniqueEscapeCodes.size).toBe(escapeCodes.length)
})

test(`Keeps the source file and the exported object in sync`, () => {
	const sourceEscapeCodes = sourceEntries.map((entry) => entry.escapeCode)

	expect(sourceEscapeCodes).toEqual(Object.keys(htmlEntitiesTable))

	for (const entry of sourceEntries) {
		const tableElement = htmlEntitiesTable[entry.escapeCode]

		expect(tableElement.codepoints, `codepoints of ${entry.escapeCode}`).toEqual(entry.codepoints)
		expect(tableElement.characters, `characters of ${entry.escapeCode}`).toBe(entry.characters)
	}
})

test(`Uses well-formed escape codes`, () => {
	const escapeCodes = Object.keys(htmlEntitiesTable)

	expect(escapeCodes.filter((escapeCode) => escapeCode.endsWith(';')).length).toBe(2125)
	expect(escapeCodes.filter((escapeCode) => !escapeCode.endsWith(';')).length).toBe(106)
})

test(`Stores codepoints that match the characters`, () => {
	for (const [escapeCode, tableElement] of Object.entries(htmlEntitiesTable)) {
		const charactersCodepoints = [...tableElement.characters].map((character) => character.codePointAt(0))

		expect(charactersCodepoints, `codepoints of ${escapeCode}`).toEqual(tableElement.codepoints)
	}
})

test(`Stores only valid Unicode scalar values`, () => {
	for (const [escapeCode, tableElement] of Object.entries(htmlEntitiesTable)) {
		expect(tableElement.characters.length, `characters of ${escapeCode}`).toBeGreaterThan(0)

		for (const codepoint of tableElement.codepoints) {
			const isValidScalarValue = codepoint > 0 && codepoint <= 0x10FFFF && (codepoint < 0xD800 || codepoint > 0xDFFF)

			expect(isValidScalarValue, `codepoint U+${codepoint.toString(16).toUpperCase()} of ${escapeCode}`).toBe(true)
		}
	}
})

test(`Pairs every semicolon-less key with an identical semicolon-terminated key`, () => {
	for (const [escapeCode, tableElement] of Object.entries(htmlEntitiesTable)) {
		if (escapeCode.endsWith(';')) {
			continue
		}

		const semicolonTerminatedElement = htmlEntitiesTable[`${escapeCode};`]

		expect(semicolonTerminatedElement, `semicolon-terminated counterpart of ${escapeCode}`).toBeDefined()
		expect(semicolonTerminatedElement.characters, `characters of ${escapeCode}`).toBe(tableElement.characters)
		expect(semicolonTerminatedElement.codepoints, `codepoints of ${escapeCode}`).toEqual(tableElement.codepoints)
	}
})

test(`Is sorted by escape code`, () => {
	const escapeCodes = Object.keys(htmlEntitiesTable)

	for (let index = 1; index < escapeCodes.length; index++) {
		expect(escapeCodes[index - 1] <= escapeCodes[index], `order of ${escapeCodes[index - 1]} and ${escapeCodes[index]}`).toBe(true)
	}
})

test(`Decodes known entities correctly`, () => {
	for (const [escapeCode, expectedCharacters] of Object.entries(knownEntityExpectations)) {
		expect(htmlEntitiesTable[escapeCode]?.characters, `characters of ${escapeCode}`).toBe(expectedCharacters)
	}
})
