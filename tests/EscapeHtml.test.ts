import { test, expect } from 'vitest'
import { escapeHtml, unescapeHtml } from '../src/Exports.ts'

// `escapeHtml` escapes six characters: the five that are significant to an
// HTML parser, plus U+00A0. That set is a superset of the "escaping a string"
// algorithm of the standard (section 13.4.2.3 of the HTML specification),
// which escapes `&`, U+00A0, `<` and `>`, and `"` only when serializing an
// attribute value. Escaping more than the algorithm requires is always safe,
// because the escaped text parses back to the original text in every context.
// The tests below pin the behavior in both directions: the six escaped
// characters, and the characters that are deliberately left alone.

const escapeExpectations: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	"'": '&#39;',
	'"': '&quot;',
	'\u00A0': '&nbsp;'
}

test(`Escapes every documented character`, () => {
	for (const [character, escapeCode] of Object.entries(escapeExpectations)) {
		expect(escapeHtml(character), `escape of ${JSON.stringify(character)}`).toBe(escapeCode)
	}
})

test(`Escapes every occurrence of a documented character`, () => {
	expect(escapeHtml('&&&')).toBe('&amp;&amp;&amp;')
	expect(escapeHtml(`<<>>`)).toBe('&lt;&lt;&gt;&gt;')
	expect(escapeHtml(`'"'"`)).toBe('&#39;&quot;&#39;&quot;')
	expect(escapeHtml('\u00A0\u00A0')).toBe('&nbsp;&nbsp;')
})

test(`Escapes the documented characters wherever they appear`, () => {
	expect(escapeHtml(`a&b<c>d'e"f`)).toBe(`a&amp;b&lt;c&gt;d&#39;e&quot;f`)
	expect(escapeHtml(`&at the start`)).toBe(`&amp;at the start`)
	expect(escapeHtml(`at the end&`)).toBe(`at the end&amp;`)
	expect(escapeHtml(`two\u00A0words`)).toBe(`two&nbsp;words`)
})

test(`Escapes a no-break space, which is indistinguishable from a plain space in source`, () => {
	// A no-break space looks exactly like a space in a terminal, an editor and a
	// diff, so a formatter or a hand edit can replace one with a plain space
	// without anyone noticing. The standard's serializer escapes it for that
	// reason, and the escape is the only form that survives such an edit.
	expect(escapeHtml('\u00A0')).toBe('&nbsp;')
	expect(escapeHtml('10\u00A0km')).toBe('10&nbsp;km')
	expect(unescapeHtml(escapeHtml('10\u00A0km'))).toBe('10\u00A0km')
})

test(`Leaves characters outside the documented set unchanged`, () => {
	expect(escapeHtml('')).toBe('')
	expect(escapeHtml('plain text 1234')).toBe('plain text 1234')
	expect(escapeHtml('`=[](){}/\\|;:#!?*+')).toBe('`=[](){}/\\|;:#!?*+')

	expect(escapeHtml(' \t\n\f\r\u007F')).toBe(' \t\n\f\r\u007F')
	expect(escapeHtml('\uFFFD \u{1F600} \u0301 \uFEFF')).toBe('\uFFFD \u{1F600} \u0301 \uFEFF')
})

test(`Escapes text that already contains escape codes`, () => {
	// Escaping is not idempotent: the ampersand of an existing escape code is
	// escaped again, so the text reaches a browser unchanged rather than being
	// decoded a second time.
	expect(escapeHtml('&amp;')).toBe('&amp;amp;')
	expect(escapeHtml('&lt;')).toBe('&amp;lt;')
	expect(escapeHtml('&#38;')).toBe('&amp;#38;')
	expect(escapeHtml(escapeHtml('&'))).toBe('&amp;amp;')
})
