import { isAxiosError, isCancel } from 'axios'
import { z } from 'zod'
import { API_CALLS } from './enums.js'
import { RandomWord, RandomWords, WordOfTheDay } from './schemas.js'

/**
 * The queries the module makes, keyed by the prefix their variables take. Listed in the order they are made on
 * connecting
 */
export const QUERIES = {
	randomWord: { label: 'Random Word', path: API_CALLS.RandomWord, schema: RandomWord },
	randomWords: { label: 'Random Words', path: API_CALLS.RandomWords, schema: RandomWords },
	wotd: { label: 'Word Of The Day', path: API_CALLS.WordOfTheDay, schema: WordOfTheDay },
} as const

export type QueryType = keyof typeof QUERIES
export const QueryTypes = Object.keys(QUERIES) as QueryType[]

export type QueryResult<T extends QueryType> = z.output<(typeof QUERIES)[T]['schema']>

/** The most recent result of each query, absent until one succeeds */
export type WordnikData = { [T in QueryType]?: QueryResult<T> }

/** A one line explanation of why a query failed, for the log and the action error */
export function describeError(err: unknown): string {
	if (err instanceof z.ZodError) return `Unexpected response: ${z.prettifyError(err)}`
	if (isAxiosError(err)) return err.response ? `HTTP ${err.response.status}` : (err.code ?? err.message)
	return err instanceof Error ? err.message : String(err)
}

/**
 * Whether a query failed because it was no longer wanted, rather than because the API could not be reached. p-queue
 * rejects with an AbortError when the queue is cleared, and axios with a CanceledError when its signal aborts
 */
export function isAbort(err: unknown, signal?: AbortSignal): boolean {
	return signal?.aborted === true || isCancel(err) || (err instanceof Error && err.name === 'AbortError')
}
