import { htmlEntitiesTable } from './HtmlEntitiesTable.js'

export function escapeHtml(text: string) {
	return text.replaceAll(
		/[&<>"']/g,
		(char) => htmlEscapeLookup[char] ?? char
	)
}

const htmlEscapeLookup: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	"'": '&#39;',
	'"': '&quot;'
}

export function unescapeHtml(escapedText: string, options?: UnescapeHtmlOptions) {
	function replacer(escapeCode: string) {
		if (escapeCode.startsWith('&#')) {
			const nextChar = escapeCode[2]

			let codepoint: number

			if (nextChar === 'x' || nextChar === 'X') {
				// Parse as hexadecimal character string
				const hexString = escapeCode.substring(3, escapeCode.length - 1)

				if (!/^[0-9a-fA-F]+$/.test(hexString)) {
					if (options?.strict) {
						throw new Error(`Couldn't unescape invalid numeric escape code '${escapeCode}'`)
					} else {
						return escapeCode
					}
				}

				codepoint = parseInt(hexString, 16)
			} else {
				// Parse as decimal character string
				const decimalString = escapeCode.substring(2, escapeCode.length - 1)

				if (!/^[0-9]+$/.test(decimalString)) {
					if (options?.strict) {
						throw new Error(`Couldn't unescape invalid numeric escape code '${escapeCode}'`)
					} else {
						return escapeCode
					}
				}

				codepoint = parseInt(decimalString, 10)
			}

			if (isNaN(codepoint)) {
				if (options?.strict) {
					throw new Error(`Couldn't unescape invalid numeric escape code '${escapeCode}'`)
				} else {
					return escapeCode
				}
			}

			if (codepoint < 0 || codepoint > 0x10FFFF || (codepoint >= 0xD800 && codepoint <= 0xDFFF)) {
				if (options?.strict) {
					throw new Error(`Codepoint ${codepoint} is not a valid Unicode scalar value (must be in the range 0 to 0x10FFFF, excluding the surrogate range 0xD800 to 0xDFFF)`)
				} else {
					return escapeCode
				}
			}

			return String.fromCodePoint(codepoint)
		} else {
			const matchingChars = htmlEntitiesTable[escapeCode]?.characters

			if (matchingChars === undefined) {
				if (options?.strict) {
					throw new Error(`Couldn't unescape unrecognized escape code '${escapeCode}'`)
				} else {
					return escapeCode
				}
			}

			return matchingChars
		}
	}

	let regExp: RegExp

	if (options?.strict) {
		regExp = /&.*?;/g
	} else {
		regExp = /&(?:[a-zA-Z0-9]+|#[0]*[0-9]{1,7}|#[xX][0]*[0-9a-fA-F]{1,6});/g
	}

	return escapedText.replaceAll(
		regExp,
		replacer
	)
}

export { htmlEntitiesTable, type HtmlEntitiesTableElement } from './HtmlEntitiesTable.js'

export interface UnescapeHtmlOptions {
	strict?: boolean
}
