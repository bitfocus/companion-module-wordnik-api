import { AxiosError, type AxiosResponse } from 'axios'

/**
 * Wordnik API v4 responses, as raw JSON before parsing.
 *
 * Hand-written, not captured: they follow the response shapes in Wordnik's API documentation. Replace them with
 * captures from a real API key when one is to hand. They include what matters to the module:
 * - a field the schemas don't declare (`extraField`), which parsing strips
 * - nulls where the API sends them (`note`, `htmlExtra`)
 * - nested objects and arrays, which become dotted variable ids
 */

export const wordOfTheDayResponse = {
	_id: '6526b1f3c4a1b2e3f4a5b6c7',
	word: 'susurrus',
	contentProvider: { name: 'wordnik', id: 711 },
	definitions: [
		{ source: 'ahd-5', text: 'A whispering or rustling sound.', note: null, partOfSpeech: 'noun' },
		{ source: 'century', text: 'A whispering; a murmur.', note: null, partOfSpeech: 'noun' },
	],
	publishDate: '2026-11-04T03:00:00.000Z',
	examples: [
		{
			url: 'https://example.com/leaves',
			title: 'Autumn',
			text: 'The susurrus of the leaves carried across the field.',
			id: 1129384,
		},
	],
	pdd: '2026-11-04',
	htmlExtra: null,
	note: "The word 'susurrus' comes from a Latin word meaning 'a humming'.",
	extraField: 'not in the schema',
}

export const randomWordResponse = { id: 0, word: 'brontide', extraField: 'not in the schema' }

export const randomWordsResponse = [
	{ id: 0, word: 'apricity' },
	{ id: 0, word: 'petrichor' },
	{ id: 0, word: 'sonder' },
]

/** The error axios rejects with when the API answers with an error status */
export function httpError(status: number, data: unknown = {}): AxiosError {
	return new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', undefined, undefined, {
		status,
		data,
	} as AxiosResponse)
}
