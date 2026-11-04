import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import axios, { CanceledError, type AxiosInstance } from 'axios'
import { InstanceStatus } from '@companion-module/base'
import WordnikInstance from '../main.js'
import type { ModuleConfig } from '../config.js'
import type { StatusManager } from '../status.js'
import { API_CALLS } from '../enums.js'
import { httpError, randomWordResponse, randomWordsResponse, wordOfTheDayResponse } from './fixtures.js'

vi.mock('@companion-module/base', async (importOriginal) =>
	(await import('./instance-base.js')).mockBase(importOriginal),
)

const CONFIG: ModuleConfig = { apiKey: 'KEY', verbose: false }

type Get = (path: string, config: { params: object; signal: AbortSignal }) => Promise<{ data: unknown }>

const RESPONSES: Record<string, unknown> = {
	[API_CALLS.WordOfTheDay]: wordOfTheDayResponse,
	[API_CALLS.RandomWord]: randomWordResponse,
	[API_CALLS.RandomWords]: randomWordsResponse,
}

function responseFor(path: string): unknown {
	if (!(path in RESPONSES)) throw new Error(`No fixture for ${path}`)
	return RESPONSES[path]
}

describe('WordnikInstance', () => {
	let instance: WordnikInstance
	let get: ReturnType<typeof vi.fn<Get>>
	let updateStatus: MockInstance<StatusManager['updateStatus']>

	/** Connect, let the queries made on connecting finish, and forget them */
	async function connect(): Promise<void> {
		await instance.init(CONFIG)
		// The queue starts one request a second
		await vi.advanceTimersByTimeAsync(5000)
		get.mockClear()
		updateStatus.mockClear()
	}

	/** Run a query to completion, past the queue's rate limit */
	async function query(...args: Parameters<WordnikInstance['query']>): Promise<unknown> {
		const result = instance.query(...args)
		result.catch(() => {}) // asserted on below, once the timers have run
		await vi.advanceTimersByTimeAsync(2000)
		return result
	}

	beforeEach(() => {
		vi.useFakeTimers()
		get = vi.fn<Get>(async (path) => ({ data: responseFor(path) }))
		vi.spyOn(axios, 'create').mockReturnValue({ get } as unknown as AxiosInstance)
		instance = new WordnikInstance({})
		updateStatus = vi.spyOn(instance.statusManager, 'updateStatus')
	})
	afterEach(async () => {
		await instance.destroy()
		vi.useRealTimers()
		vi.restoreAllMocks()
	})

	describe('on connecting', () => {
		it('fetches a random word, random words, then the word of the day', async () => {
			await instance.init(CONFIG)
			await vi.advanceTimersByTimeAsync(5000)
			expect(get.mock.calls.map(([path]) => path)).toEqual([
				API_CALLS.RandomWord,
				API_CALLS.RandomWords,
				API_CALLS.WordOfTheDay,
			])
			expect(instance.data).toEqual({
				randomWord: { id: 0, word: 'brontide' },
				randomWords: randomWordsResponse,
				wotd: expect.objectContaining({ word: 'susurrus' }),
			})
		})

		it('stops at the first query to fail', async () => {
			get.mockRejectedValueOnce(httpError(401))
			await instance.init(CONFIG)
			await vi.advanceTimersByTimeAsync(5000)
			expect(get).toHaveBeenCalledOnce()
			expect(updateStatus).toHaveBeenCalledWith(InstanceStatus.ConnectionFailure, 'ERR_BAD_REQUEST')
		})
	})

	describe('query', () => {
		beforeEach(connect)

		it('returns the parsed response', async () => {
			const result = await query('wotd')
			expect(result).toMatchObject({ word: 'susurrus', definitions: wordOfTheDayResponse.definitions })
			// Parsing strips what the schema doesn't declare
			expect(result).not.toHaveProperty('extraField')
		})

		it('returns an array for random words', async () => {
			await expect(query('randomWords')).resolves.toEqual(randomWordsResponse)
		})

		it('keeps the result and publishes its variables', async () => {
			const setVariableValues = vi.spyOn(instance, 'setVariableValues')
			const result = await query('randomWord')
			expect(instance.data.randomWord).toEqual(result)
			expect(setVariableValues).toHaveBeenCalledWith(expect.objectContaining({ randomWord_word: 'brontide' }))
		})

		it('sends the API key', async () => {
			await query('wotd')
			expect(get).toHaveBeenCalledExactlyOnceWith(API_CALLS.WordOfTheDay, {
				params: { api_key: 'KEY' },
				signal: expect.any(AbortSignal),
			})
		})

		it('reports success on the connection status', async () => {
			await query('wotd')
			expect(updateStatus).toHaveBeenCalledWith(InstanceStatus.Ok)
		})

		it('throws with the HTTP status, and reports a connection failure', async () => {
			get.mockRejectedValueOnce(httpError(401))
			await expect(query('wotd')).rejects.toThrow('Word Of The Day request failed: HTTP 401')
			expect(updateStatus).toHaveBeenCalledWith(InstanceStatus.ConnectionFailure, 'ERR_BAD_REQUEST')
		})

		it('throws on a response of the wrong shape, keeping the last good result', async () => {
			const before = instance.data.randomWord
			get.mockResolvedValueOnce({ data: { word: 'no id' } })
			await expect(query('randomWord')).rejects.toThrow(/^Random Word request failed: Unexpected response/)
			expect(instance.data.randomWord).toBe(before)
			expect(updateStatus).toHaveBeenCalledWith(InstanceStatus.UnknownWarning, expect.any(String))
		})

		it('cancels the request when the signal aborts, without reporting a failure', async () => {
			let requestSignal: AbortSignal | undefined
			get.mockImplementationOnce(async (_path, { signal }) => {
				requestSignal = signal
				return await new Promise((_resolve, reject) => {
					signal.addEventListener('abort', () => reject(new CanceledError()))
				})
			})
			const controller = new AbortController()
			const result = instance.query('wotd', controller.signal)
			result.catch(() => {})
			await vi.advanceTimersByTimeAsync(2000)
			controller.abort()
			await expect(result).rejects.toThrow('Word Of The Day request failed')
			expect(requestSignal?.aborted).toBe(true)
			expect(updateStatus).not.toHaveBeenCalled()
		})

		it('drops a queued request when the signal aborts, without reporting a failure', async () => {
			const controller = new AbortController()
			const first = instance.query('randomWord')
			const second = instance.query('wotd', controller.signal)
			second.catch(() => {})
			controller.abort()
			await vi.advanceTimersByTimeAsync(2000)
			await first
			await expect(second).rejects.toThrow('Word Of The Day request failed')
			expect(get.mock.calls.map(([path]) => path)).toEqual([API_CALLS.RandomWord])
			expect(updateStatus).not.toHaveBeenCalledWith(InstanceStatus.UnknownError)
		})
	})
})
