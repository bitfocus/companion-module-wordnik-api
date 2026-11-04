import { describe, expect, it, vi } from 'vitest'
import type { CompanionVariableDefinitions, CompanionVariableValues } from '@companion-module/base'
import { UpdateVariableDefinitions, sanitiseVariableId, type VariablesSchema } from '../variables.js'
import type WordnikInstance from '../main.js'
import { RandomWord, RandomWords, WordOfTheDay } from '../schemas.js'
import type { WordnikData } from '../wordnik.js'
import { randomWordResponse, randomWordsResponse, wordOfTheDayResponse } from './fixtures.js'

function fakeInstance(data: WordnikData = {}) {
	return {
		data,
		setVariableDefinitions: vi.fn<(definitions: CompanionVariableDefinitions<VariablesSchema>) => void>(),
		setVariableValues: vi.fn<(values: CompanionVariableValues) => void>(),
	}
}

function update(data?: WordnikData) {
	const self = fakeInstance(data)
	UpdateVariableDefinitions(self as unknown as WordnikInstance)
	return {
		definitions: self.setVariableDefinitions.mock.calls[0][0],
		values: self.setVariableValues.mock.calls[0][0],
	}
}

const ALL: WordnikData = {
	wotd: WordOfTheDay.parse(wordOfTheDayResponse),
	randomWord: RandomWord.parse(randomWordResponse),
	randomWords: RandomWords.parse(randomWordsResponse),
}

describe('variables', () => {
	it('defines none before any query has succeeded', () => {
		// init defines the variables before the first response. flatten(undefined) threw there, and the error
		// set the connection status to Unknown Error
		expect(update()).toEqual({ definitions: {}, values: {} })
	})

	it('keeps the variable ids of 1.x, which buttons refer to', () => {
		const { definitions, values } = update(ALL)
		expect(values).toMatchObject({
			wotd_word: 'susurrus',
			'wotd_definitions.0.text': 'A whispering or rustling sound.',
			'wotd_contentProvider.name': 'wordnik',
			wotd__id: '6526b1f3c4a1b2e3f4a5b6c7',
			randomWord_word: 'brontide',
			'randomWords_0.word': 'apricity',
			'randomWords_2.word': 'sonder',
		})
		expect(definitions['wotd_definitions.0.text']).toEqual({ name: 'Word Of The Day: definitions.0.text' })
		expect(definitions['randomWords_0.word']).toEqual({ name: 'Random Words: 0.word' })
	})

	it('defines a variable for every value it sets', () => {
		const { definitions, values } = update(ALL)
		expect(Object.keys(definitions).sort()).toEqual(Object.keys(values).sort())
	})

	it('keeps nulls the API sent', () => {
		expect(update(ALL).values).toMatchObject({ wotd_htmlExtra: null, 'wotd_definitions.0.note': null })
	})

	it('only defines the queries that have succeeded', () => {
		const ids = Object.keys(update({ randomWord: ALL.randomWord }).definitions)
		expect(ids).toEqual(['randomWord_id', 'randomWord_word'])
	})

	it('replaces characters a variable id cannot hold', () => {
		expect(sanitiseVariableId('a b/c:d-e_f.g')).toBe('a_b_c_d-e_f.g')
	})
})
