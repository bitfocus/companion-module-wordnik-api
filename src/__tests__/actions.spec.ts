import { describe, expect, it, vi } from 'vitest'
import type {
	CompanionActionCallbackContext,
	CompanionActionDefinitions,
	CompanionActionEvent,
} from '@companion-module/base'
import { ActionId, UpdateActions, type ActionSchema } from '../actions.js'
import type WordnikInstance from '../main.js'
import type { QueryType } from '../wordnik.js'

function fakeInstance() {
	return {
		query: vi.fn(async (type: QueryType, _signal?: AbortSignal): Promise<unknown> => ({ fetched: type })),
		setActionDefinitions: vi.fn<(actions: CompanionActionDefinitions<ActionSchema>) => void>(),
	}
}
type FakeInstance = ReturnType<typeof fakeInstance>

function definitions(self: FakeInstance) {
	UpdateActions(self as unknown as WordnikInstance)
	return self.setActionDefinitions.mock.calls.at(-1)![0]
}

async function run(self: FakeInstance, id: ActionId, signal = new AbortController().signal): Promise<unknown> {
	const definition = definitions(self)[id]
	if (!definition) throw new Error(`${id} not defined`)
	return await definition.callback(
		{ options: {} } as CompanionActionEvent<Record<string, never>>,
		{
			signal,
		} as CompanionActionCallbackContext,
	)
}

const QUERY_FOR: Record<ActionId, QueryType> = {
	[ActionId.Wotd]: 'wotd',
	[ActionId.RandomWord]: 'randomWord',
	[ActionId.RandomWords]: 'randomWords',
}

describe('actions', () => {
	it('keep the ids saved on existing buttons', () => {
		expect(Object.values(ActionId)).toEqual(['get_wotd', 'random_word', 'random_words'])
	})

	it.each(Object.values(ActionId))('%s declares a result', (id) => {
		expect(definitions(fakeInstance())[id]).toMatchObject({ hasResult: true })
	})

	it.each(Object.values(ActionId))('%s returns what its query fetched', async (id) => {
		const self = fakeInstance()
		await expect(run(self, id)).resolves.toEqual({ fetched: QUERY_FOR[id] })
		expect(self.query).toHaveBeenCalledOnce()
		expect(self.query.mock.calls[0][0]).toBe(QUERY_FOR[id])
	})

	it.each(Object.values(ActionId))('%s passes the action signal to its query', async (id) => {
		const self = fakeInstance()
		const signal = new AbortController().signal
		await run(self, id, signal)
		expect(self.query.mock.calls[0][1]).toBe(signal)
	})

	it.each(Object.values(ActionId))('%s throws when its query fails, so Companion logs why', async (id) => {
		const self = fakeInstance()
		self.query.mockRejectedValueOnce(new Error('Word Of The Day request failed: HTTP 401'))
		await expect(run(self, id)).rejects.toThrow('HTTP 401')
	})
})
