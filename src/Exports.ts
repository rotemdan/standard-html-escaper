import { htmlEntitiesTable } from './HtmlEntitiesTable.js'

export function escapeHtml(text: string): string {
	return text.replaceAll(
		/[&<>"'\u00A0]/g,
		(char) => htmlEscapeLookup[char] ?? char
	)
}

const htmlEscapeLookup: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	"'": '&#39;',
	'"': '&quot;',
	'\u00A0': '&nbsp;'
}

export function unescapeHtml(escapedText: string, options?: UnescapeHtmlOptions): string {
	const chunks: string[] = []

	let chunkStartIndex = 0
	let searchIndex = 0

	while (true) {
		const ampersandIndex = escapedText.indexOf('&', searchIndex)

		if (ampersandIndex === -1) {
			break
		}

		const characterReference = readCharacterReference(escapedText, ampersandIndex, options)

		if (characterReference === undefined) {
			searchIndex = ampersandIndex + 1

			continue
		}

		chunks.push(escapedText.slice(chunkStartIndex, ampersandIndex))
		chunks.push(characterReference.characters)

		chunkStartIndex = characterReference.endIndex
		searchIndex = characterReference.endIndex
	}

	chunks.push(escapedText.slice(chunkStartIndex))

	return chunks.join('')
}

// The replacement table for numeric references in the range 0x80 to 0x9F,
// as defined by the WHATWG HTML numeric character reference rules.
// The five code points without an entry (0x81, 0x8D, 0x8F, 0x90 and 0x9D)
// are not defined in Windows-1252 and are kept as control characters.
const numericReferenceReplacements: Record<number, string> = {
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

const legacyEntityNamesByFirstCharacter = groupLegacyEntityNamesByFirstCharacter()

function readCharacterReference(text: string, ampersandIndex: number, options: UnescapeHtmlOptions | undefined): CharacterReference | undefined {
	if (text[ampersandIndex + 1] === '#') {
		return readNumericCharacterReference(text, ampersandIndex, options)
	}

	return readNamedCharacterReference(text, ampersandIndex, options)
}

function readNumericCharacterReference(text: string, ampersandIndex: number, options: UnescapeHtmlOptions | undefined): CharacterReference | undefined {
	let index = ampersandIndex + 2

	let radix = 10

	if (text[index] === 'x' || text[index] === 'X') {
		radix = 16

		index += 1
	}

	const digitsStartIndex = index

	if (radix === 16) {
		while (isHexadecimalDigit(text[index])) {
			index += 1
		}
	} else {
		while (isDecimalDigit(text[index])) {
			index += 1
		}
	}

	if (index === digitsStartIndex) {
		if (options?.strict) {
			throw new Error(`Couldn't unescape invalid numeric escape code '${text.slice(ampersandIndex, findEscapeCodeEndIndex(text, index))}'.`)
		}

		return undefined
	}

	const hasTerminatingSemicolon = text[index] === ';'

	if (!hasTerminatingSemicolon && options?.strict) {
		throw new Error(`Couldn't unescape character reference '${text.slice(ampersandIndex, index)}' without a terminating semicolon.`)
	}

	if (!hasTerminatingSemicolon && !options?.allowSemicolonlessReferences) {
		return undefined
	}

	const codepoint = parseInt(text.slice(digitsStartIndex, index), radix)

	if (hasTerminatingSemicolon) {
		index += 1
	}

	return {
		characters: resolveNumericReference(codepoint, options),
		endIndex: index
	}
}

function readNamedCharacterReference(text: string, ampersandIndex: number, options: UnescapeHtmlOptions | undefined): CharacterReference | undefined {
	const nameStartIndex = ampersandIndex + 1

	let index = nameStartIndex

	while (isAsciiAlphanumeric(text[index])) {
		index += 1
	}

	if (index === nameStartIndex) {
		if (text[index] === ';' && options?.strict) {
			throw new Error(`Couldn't unescape unrecognized escape code '${text.slice(ampersandIndex, index + 1)}'.`)
		}

		return undefined
	}

	const name = text.slice(nameStartIndex, index)

	if (text[index] === ';') {
		const entity = htmlEntitiesTable[`&${name};`]

		if (entity !== undefined) {
			return {
				characters: entity.characters,
				endIndex: index + 1
			}
		}
	}

	// A reference without a terminating semicolon only matches the 106 legacy
	// entity names in the table (for example `&copy` and `&amp`). The longest
	// matching name is consumed and any remaining characters stay literal, so
	// `&notit;` decodes to `¬it;`. The standard requires this form only for
	// documents written before HTML5, so it is decoded only when the caller
	// asks for it with `allowSemicolonlessReferences`.
	const legacyEntityName = findLegacyEntityName(name)

	if (legacyEntityName !== undefined) {
		if (options?.strict) {
			throw new Error(`Couldn't unescape character reference '${text.slice(ampersandIndex, index)}' without a terminating semicolon.`)
		}

		if (!options?.allowSemicolonlessReferences) {
			return undefined
		}

		return {
			characters: htmlEntitiesTable[`&${legacyEntityName}`].characters,
			endIndex: nameStartIndex + legacyEntityName.length
		}
	}

	if (text[index] === ';' && options?.strict) {
		throw new Error(`Couldn't unescape unrecognized escape code '${text.slice(ampersandIndex, index + 1)}'.`)
	}

	return undefined
}

function resolveNumericReference(codepoint: number, options: UnescapeHtmlOptions | undefined): string {
	if (codepoint === 0x00) {
		return '\uFFFD'
	}

	if (codepoint > 0x10FFFF || (codepoint >= 0xD800 && codepoint <= 0xDFFF)) {
		if (options?.strict) {
			throw new Error(`Codepoint ${codepoint} is not a valid Unicode scalar value (must be in the range 0 to 0x10FFFF, excluding the surrogate range 0xD800 to 0xDFFF).`)
		}

		return '\uFFFD'
	}

	return numericReferenceReplacements[codepoint] ?? String.fromCodePoint(codepoint)
}

function findEscapeCodeEndIndex(text: string, index: number): number {
	while (isAsciiAlphanumeric(text[index])) {
		index += 1
	}

	if (text[index] === ';') {
		index += 1
	}

	return index
}

function groupLegacyEntityNamesByFirstCharacter(): Record<string, string[]> {
	const namesByFirstCharacter: Record<string, string[]> = {}

	for (const key of Object.keys(htmlEntitiesTable)) {
		if (key.endsWith(';')) {
			continue
		}

		const name = key.slice(1)
		const firstCharacter = name[0]

		const names = namesByFirstCharacter[firstCharacter]

		if (names === undefined) {
			namesByFirstCharacter[firstCharacter] = [name]
		} else {
			names.push(name)
		}
	}

	return namesByFirstCharacter
}

function findLegacyEntityName(name: string): string | undefined {
	const candidateNames = legacyEntityNamesByFirstCharacter[name[0]]

	if (candidateNames === undefined) {
		return undefined
	}

	let longestMatchingName: string | undefined = undefined

	for (const candidateName of candidateNames) {
		if (name.startsWith(candidateName) && (longestMatchingName === undefined || candidateName.length > longestMatchingName.length)) {
			longestMatchingName = candidateName
		}
	}

	return longestMatchingName
}

function isDecimalDigit(character: string | undefined): boolean {
	return character !== undefined && character >= '0' && character <= '9'
}

function isHexadecimalDigit(character: string | undefined): boolean {
	return isDecimalDigit(character) || (character !== undefined && (
		(character >= 'a' && character <= 'f') ||
		(character >= 'A' && character <= 'F')
	))
}

function isAsciiAlphanumeric(character: string | undefined): boolean {
	return isDecimalDigit(character) || (character !== undefined && (
		(character >= 'a' && character <= 'z') ||
		(character >= 'A' && character <= 'Z')
	))
}

export { htmlEntitiesTable, type HtmlEntitiesTableElement } from './HtmlEntitiesTable.js'

export interface UnescapeHtmlOptions {
	strict?: boolean
	// Decodes named and numeric references that omit the terminating semicolon,
	// which the standard permits only for documents written before HTML5.
	// Off by default, because the form is a parse error and the names that
	// allow it are arbitrary.
	allowSemicolonlessReferences?: boolean
}

interface CharacterReference {
	characters: string
	endIndex: number
}
