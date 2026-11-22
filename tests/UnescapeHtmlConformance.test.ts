import { test, expect } from 'vitest'
import { htmlEntitiesTable, unescapeHtml } from '../src/Exports.ts'
import { decodeTextContentCharacterReferences, type CharacterReferenceModelOptions } from './utilities/CharacterReferenceModel.ts'

// `unescapeHtml` is compared with an independent model of the WHATWG HTML
// character reference rules (`tests/utilities/CharacterReferenceModel.ts`) over
// three generated input spaces. The comparison replaces hand-written
// expectations with an exhaustive search, so a divergence in longest match
// handling, in prefix consumption or in the numeric replacement rules is
// reported with the exact input that triggers it.
//
// Both settings of `allowSemicolonlessReferences` are compared. The default
// requires the terminating semicolon, which is stricter than the standard, and
// the option restores the standard's optional-semicolon rule.
//
// Strict mode is not covered, because it rejects inputs that the standard
// decodes and is therefore not described by the model.

test(`Matches the model for exhaustively generated short inputs`, () => {
	expectMatchesModel(generateExhaustiveShortInputs())
})

test(`Matches the model for every entity name and name prefix`, () => {
	expectMatchesModel(generateEntityNameInputs())
})

test(`Matches the model for generated reference-like inputs`, () => {
	expectMatchesModel(generateRandomInputs())
})

test(`Models the examples given in the standard`, () => {
	// The named character reference state is illustrated with these two inputs.
	expect(decodeTextContentCharacterReferences(`I'm &notit; I tell you`, standardReferenceOptions)).toBe(`I'm \u00ACit; I tell you`)
	expect(decodeTextContentCharacterReferences(`I'm &notin; I tell you`, standardReferenceOptions)).toBe(`I'm \u2209 I tell you`)

	const modelExpectations: Record<string, string> = {
		'&amp;': '&',
		'&copy': '\u00A9',
		'&sup12;': '\u00B92;',
		'&#128;': '\u20AC',
		'&#x81;': '\u0081',
		'&#0;': '\uFFFD',
		'&#x110000;': '\uFFFD',
		'&;': '&;',
		'&&amp;': '&&'
	}

	for (const [input, expected] of Object.entries(modelExpectations)) {
		expect(decodeTextContentCharacterReferences(input, standardReferenceOptions), `model output for ${input}`).toBe(expected)
	}
})

const standardReferenceOptions = { allowSemicolonlessReferences: true }

// The alphabet contains the characters that take part in every decision of the
// character reference states: the ampersand, the numeric introducer with both
// radix letters, the terminating semicolon, decimal digits, a hexadecimal
// digit, the letters of the short legacy names (`amp`, `not`, `copy`), and the
// two characters that follow a reference in the ambiguous cases.
const characterReferenceAlphabet = ['&', '#', 'x', 'X', ';', '0', '1', '9', 'a', 'c', 'o', 'p', 't', '=']

const exhaustiveInputMaximumLength = 4

function* generateExhaustiveShortInputs(): Generator<string> {
	for (let length = 0; length <= exhaustiveInputMaximumLength; length++) {
		const indexes = new Array<number>(length).fill(0)

		while (true) {
			yield indexes.map((alphabetIndex) => characterReferenceAlphabet[alphabetIndex]).join('')

			let position = length - 1

			while (position >= 0 && indexes[position] === characterReferenceAlphabet.length - 1) {
				indexes[position] = 0

				position -= 1
			}

			if (position < 0) {
				break
			}

			indexes[position] += 1
		}
	}
}

// The suffixes cover the cases that decide which identifier the named character
// reference state consumes: the terminating semicolon, a semicolon-less
// reference followed by the end of the input, by an ASCII alphanumeric
// character, by an equals sign, by a space and by another ampersand. The digit
// suffixes reach the legacy names that end in a digit, like `&sup1` and
// `&frac12`.
const followingCharacters = ['', ';', 'x', 'x;', '1', '1;', '2', '=', ' ', '&']

function* generateEntityNameInputs(): Generator<string> {
	for (const escapeCode of Object.keys(htmlEntitiesTable)) {
		const name = escapeCode.slice(1, escapeCode.endsWith(';') ? -1 : undefined)

		for (let length = 1; length <= name.length; length++) {
			const namePrefix = name.slice(0, length)

			for (const followingCharacter of followingCharacters) {
				yield `&${namePrefix}${followingCharacter}`

				// Surrounding the reference with text exercises the chunk handling
				// around a reference that does not start at index zero.
				if (followingCharacter === '' || followingCharacter === ';') {
					yield `a&${namePrefix}${followingCharacter}b`
				}
			}
		}
	}
}

const referenceFragments = ['&', '#', 'x', 'X', ';', '&amp', '&not', '&notin', '&sup1', '&copy', '&frac12', '&#128', '&#x9a', '&foo', '&;', 'a', 'Z', '0', '7', ' ', '=']

const randomInputCount = 20000

function* generateRandomInputs(): Generator<string> {
	const nextRandom = createDeterministicRandom(20240611)

	for (let iteration = 0; iteration < randomInputCount; iteration++) {
		let input = ''

		const fragmentCount = nextRandom() % 9

		for (let fragmentIndex = 0; fragmentIndex < fragmentCount; fragmentIndex++) {
			input += referenceFragments[nextRandom() % referenceFragments.length]
		}

		yield input
	}
}

// A xorshift generator is used instead of `Math.random()` so that a failure can
// be reproduced from the seed.
function createDeterministicRandom(initialState: number): () => number {
	let state = initialState | 0

	return () => {
		state ^= state << 13
		state ^= state >>> 17
		state ^= state << 5

		return state >>> 0
	}
}

const maximumReportedMismatchCount = 20

function expectMatchesModel(inputs: Iterable<string>): void {
	const mismatches: CharacterReferenceMismatch[] = []

	for (const input of inputs) {
		expectMatchesModelWithOptions(input, undefined, mismatches)
		expectMatchesModelWithOptions(input, standardReferenceOptions, mismatches)
	}

	// A failing sweep can produce thousands of mismatches, so only the first few
	// are reported, together with the total count.
	const failureMessage = `${mismatches.length} inputs were decoded differently from the model`

	expect(mismatches.slice(0, maximumReportedMismatchCount), failureMessage).toEqual([])
}

function expectMatchesModelWithOptions(input: string, options: CharacterReferenceModelOptions | undefined, mismatches: CharacterReferenceMismatch[]): void {
	const expected = decodeTextContentCharacterReferences(input, options)
	const actual = unescapeHtml(input, options)

	if (expected === actual) {
		return
	}

	mismatches.push({
		input,
		allowSemicolonlessReferences: options?.allowSemicolonlessReferences === true,
		expected,
		actual
	})
}

interface CharacterReferenceMismatch {
	input: string
	allowSemicolonlessReferences: boolean
	expected: string
	actual: string
}
