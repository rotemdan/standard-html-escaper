import { htmlEntitiesTable } from '../../src/HtmlEntitiesTable.ts'

// A model of the character reference states of the WHATWG HTML tokenizer,
// restricted to text content, built from the specification text rather than
// from the library implementation, so that the two can be compared with each
// other. The states are described in sections 13.2.5.77 to 13.2.5.84 of the
// standard: https://html.spec.whatwg.org/multipage/parsing.html#character-reference-state
//
// The model reads its identifiers and their decoded values from the bundled
// entity table. The contents of that table are therefore assumed rather than
// modeled. `tests/HtmlEntitiesTable.test.ts` covers the table itself.
//
// `allowSemicolonlessReferences` models the library's default, which is
// stricter than the standard: a reference must end with a semicolon. With the
// option set, the model follows the standard exactly.

// The replacement table of the numeric character reference end state. The five
// code points without an entry (0x81, 0x8D, 0x8F, 0x90 and 0x9D) have no
// Windows-1252 character and keep their control character value.
const numericReplacementTable: Record<number, string> = {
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

export function decodeTextContentCharacterReferences(text: string, options?: CharacterReferenceModelOptions): string {
	const chunks: string[] = []

	let index = 0

	while (index < text.length) {
		const characterReference = readCharacterReference(text, index, options)

		if (characterReference === undefined) {
			chunks.push(text[index])

			index += 1
		} else {
			chunks.push(characterReference.characters)

			index = characterReference.endIndex
		}
	}

	return chunks.join('')
}

function readCharacterReference(text: string, index: number, options: CharacterReferenceModelOptions | undefined): CharacterReference | undefined {
	if (text[index] !== '&') {
		return undefined
	}

	const nextCharacter = text[index + 1]

	if (nextCharacter === '#') {
		return readNumericCharacterReference(text, index, options)
	}

	if (nextCharacter !== undefined && isAsciiAlphanumeric(nextCharacter)) {
		return readNamedCharacterReference(text, index, options)
	}

	// Anything else flushes the ampersand and reconsumes the character that
	// follows it in the return state, so no character reference is produced.
	return undefined
}

function readNumericCharacterReference(text: string, ampersandIndex: number, options: CharacterReferenceModelOptions | undefined): CharacterReference | undefined {
	let index = ampersandIndex + 2
	let radix = 10

	if (text[index] === 'x' || text[index] === 'X') {
		radix = 16

		index += 1
	}

	const digitsStartIndex = index

	while (radix === 16 ? isHexadecimalDigit(text[index]) : isDecimalDigit(text[index])) {
		index += 1
	}

	if (index === digitsStartIndex) {
		// An absence of digits flushes the characters consumed so far, which are
		// `&#`, or `&#x` when the letter that selects the radix was consumed.
		return { characters: text.slice(ampersandIndex, index), endIndex: index }
	}

	if (text[index] !== ';' && !options?.allowSemicolonlessReferences) {
		return undefined
	}

	const codepoint = parseInt(text.slice(digitsStartIndex, index), radix)
	const endIndex = text[index] === ';' ? index + 1 : index

	return { characters: resolveCodepoint(codepoint), endIndex }
}

function resolveCodepoint(codepoint: number): string {
	if (codepoint === 0x00 || codepoint > 0x10FFFF || (codepoint >= 0xD800 && codepoint <= 0xDFFF)) {
		return '\uFFFD'
	}

	return numericReplacementTable[codepoint] ?? String.fromCodePoint(codepoint)
}

// The named character reference state consumes the longest run of characters
// that forms one of the identifiers of the entity table. Every identifier is an
// ampersand, one or more ASCII alphanumeric characters and an optional
// semicolon, so measuring the alphanumeric run that follows the ampersand
// bounds the length of every candidate identifier, and the candidates can be
// tried from longest to shortest.
function readNamedCharacterReference(text: string, ampersandIndex: number, options: CharacterReferenceModelOptions | undefined): CharacterReference {
	let nameEndIndex = ampersandIndex + 1

	while (isAsciiAlphanumeric(text[nameEndIndex])) {
		nameEndIndex += 1
	}

	const longestCandidateLength = nameEndIndex - ampersandIndex + (text[nameEndIndex] === ';' ? 1 : 0)

	for (let candidateLength = longestCandidateLength; candidateLength >= 2; candidateLength--) {
		const candidate = text.slice(ampersandIndex, ampersandIndex + candidateLength)

		if (!candidate.endsWith(';') && !options?.allowSemicolonlessReferences) {
			continue
		}

		const entity = htmlEntitiesTable[candidate]

		if (entity !== undefined) {
			return { characters: entity.characters, endIndex: ampersandIndex + candidateLength }
		}
	}

	// Without a match, the ampersand is flushed and the ambiguous ampersand state
	// emits the alphanumeric run and the semicolon unchanged. Emitting the
	// ampersand alone and continuing with the next character reproduces that
	// output, because the remaining characters of the run cannot start another
	// character reference.
	return { characters: '&', endIndex: ampersandIndex + 1 }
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

interface CharacterReference {
	characters: string
	endIndex: number
}

export interface CharacterReferenceModelOptions {
	// When true, the model applies the standard's rule that a reference may end
	// at the end of its name instead of at a semicolon. When false, the model
	// requires the semicolon, which is stricter than the standard and matches
	// the default behavior of the library.
	allowSemicolonlessReferences?: boolean
}
