import { InstanceBase, InstanceStatus, type SomeCompanionConfigField } from '@companion-module/base'
import { GetConfigFields, type ModuleConfig } from './config.js'
import { UpdateVariableDefinitions, type VariablesSchema } from './variables.js'
import { UpgradeScripts } from './upgrades.js'
import { UpdateActions, type ActionSchema } from './actions.js'
import { UpdateFeedbacks, type FeedbackSchema } from './feedbacks.js'
import { StatusManager } from './status.js'
import type { API_CALLS } from './enums.js'
import type { QueryParams } from './interfaces.js'
import axios, { AxiosError, type AxiosInstance, type AxiosResponse } from 'axios'
import PQueue from 'p-queue'
import { ZodError } from 'zod'
import {
	QUERIES,
	QueryTypes,
	describeError,
	isAbort,
	type QueryResult,
	type QueryType,
	type WordnikData,
} from './wordnik.js'

const API_PATH = '/v4'
const SERVER = 'https://api.wordnik.com'
const TIMEOUT = 2000
const HEADERS = { 'Content-Type': 'application/json' }

export type ModuleTypes = {
	config: ModuleConfig
	secrets: undefined
	actions: ActionSchema
	feedbacks: FeedbackSchema
	variables: VariablesSchema
}

export { UpgradeScripts }

export default class WordnikInstance extends InstanceBase<ModuleTypes> {
	config!: ModuleConfig // Setup in init()
	#client!: AxiosInstance
	#controller = new AbortController()
	#queue = new PQueue({ concurrency: 1, interval: 1000, intervalCap: 1 })
	public data: WordnikData = {}
	public statusManager: StatusManager = new StatusManager(this)

	constructor(internal: unknown) {
		super(internal)
	}

	public async init(config: ModuleConfig): Promise<void> {
		this.config = config

		this.updateActions() // export actions
		this.updateFeedbacks() // export feedbacks
		this.updateVariableDefinitions() // export variable definitions
		this.configUpdated(config).catch(() => {})
	}
	// When module gets deleted
	public async destroy(): Promise<void> {
		this.log('debug', `destroy ${this.id}`)
		this.#queue.clear()
		this.#controller.abort('Destroying connection')
		this.statusManager.destroy()
	}

	public async configUpdated(config: ModuleConfig): Promise<void> {
		this.config = config
		process.title = this.label
		this.statusManager.updateStatus(InstanceStatus.Connecting)
		this.setupClient()
		this.initialQueries().catch(() => {})
	}

	private setupClient(): AxiosInstance {
		this.#queue.clear()
		return (this.#client = axios.create({
			baseURL: `${SERVER}${API_PATH}`,
			timeout: TIMEOUT,
			headers: HEADERS,
		}))
	}

	#combineSignal(signal?: AbortSignal): AbortSignal {
		return signal ? AbortSignal.any([this.#controller.signal, signal]) : this.#controller.signal
	}

	/**
	 * Queue a GET request to the API
	 * @param signal Drops the request from the queue, or cancels it in flight, once aborted
	 * @throws If the request fails
	 */
	async clientGet(
		path: API_CALLS | string,
		params: QueryParams,
		signal?: AbortSignal,
	): Promise<AxiosResponse<unknown>> {
		const combined = this.#combineSignal(signal)
		return await this.#queue.add(
			async () => {
				const response = await this.#client.get<unknown>(path, {
					params: { ...params, api_key: this.config.apiKey },
					signal: combined,
				})
				this.statusManager.updateStatus(InstanceStatus.Ok)
				if (this.config.verbose) this.log('debug', `Response to ${path}: ${JSON.stringify(response.data)}`)
				return response
			},
			{ priority: 1, signal: combined },
		)
	}

	/**
	 * Fetch and parse one query, keep the result, and republish the variables
	 * @param signal Drops the request from the queue, or cancels it in flight, once aborted
	 * @returns The parsed response
	 * @throws With the reason, if the request fails or the response is not the expected shape. The connection status
	 * also reports it, unless the request was aborted
	 */
	async query<T extends QueryType>(type: T, signal?: AbortSignal): Promise<QueryResult<T>> {
		const { label, path, schema } = QUERIES[type]
		try {
			const response = await this.clientGet(path, {}, signal)
			const result = schema.parse(response.data) as QueryResult<T>
			// TS can't correlate a write through a generic key with the mapped type, though it is the same type
			;(this.data as Record<T, QueryResult<T>>)[type] = result
			this.updateVariableDefinitions()
			return result
		} catch (err) {
			if (!isAbort(err, signal)) this.handleError(err)
			throw new Error(`${label} request failed: ${describeError(err)}`, { cause: err })
		}
	}

	public handleError(err: unknown): void {
		if (err instanceof AxiosError) {
			this.statusManager.updateStatus(InstanceStatus.ConnectionFailure, err.code)
			if (this.config.verbose) {
				this.log('error', JSON.stringify(err))
			} else {
				this.log('error', err.code ?? err.message)
			}
		} else if (err instanceof ZodError) {
			this.statusManager.updateStatus(InstanceStatus.UnknownWarning, err.issues[0].message)
			if (this.config.verbose) {
				this.log('warn', JSON.stringify(err))
			} else {
				this.log('warn', err.issues[0].message)
			}
		} else {
			this.statusManager.updateStatus(InstanceStatus.UnknownError)
			this.log('debug', `Unknown error: ${String(err)}`)
		}
	}

	/** Make each query in turn, stopping at the first to fail. query reports the failure */
	async initialQueries(): Promise<void> {
		for (const type of QueryTypes) {
			await this.query(type)
		}
	}

	// Return config fields for web config
	getConfigFields(): SomeCompanionConfigField[] {
		return GetConfigFields()
	}

	updateActions(): void {
		UpdateActions(this)
	}

	updateFeedbacks(): void {
		UpdateFeedbacks(this)
	}

	updateVariableDefinitions(): void {
		UpdateVariableDefinitions(this)
	}
}
