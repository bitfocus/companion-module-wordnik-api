import type { CompanionActionDefinitions } from '@companion-module/base'
import type WordnikInstance from './main.js'
import type { RandomWord, RandomWords, WordOfTheDay } from './schemas.js'

export enum ActionId {
	Wotd = 'get_wotd',
	RandomWord = 'random_word',
	RandomWords = 'random_words',
}

export type ActionSchema = {
	[ActionId.Wotd]: { options: Record<string, never>; result: WordOfTheDay }
	[ActionId.RandomWord]: { options: Record<string, never>; result: RandomWord }
	[ActionId.RandomWords]: { options: Record<string, never>; result: RandomWords }
}

export function UpdateActions(self: WordnikInstance): void {
	const actions: CompanionActionDefinitions<ActionSchema> = {
		[ActionId.Wotd]: {
			name: 'Word of the day',
			description: 'Fetch the word of the day, update its variables, and return it as the action result',
			options: [],
			hasResult: true,
			callback: async (_action, context) => await self.query('wotd', context.signal),
		},
		[ActionId.RandomWord]: {
			name: 'Random Word',
			description: 'Fetch a random word, update its variables, and return it as the action result',
			options: [],
			hasResult: true,
			callback: async (_action, context) => await self.query('randomWord', context.signal),
		},
		[ActionId.RandomWords]: {
			name: 'Random Words',
			description: 'Fetch a list of random words, update their variables, and return them as the action result',
			options: [],
			hasResult: true,
			callback: async (_action, context) => await self.query('randomWords', context.signal),
		},
	}
	self.setActionDefinitions(actions)
}
