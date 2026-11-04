import type {
	CompanionVariableDefinitions,
	CompanionVariableValue,
	CompanionVariableValues,
} from '@companion-module/base'
import type WordnikInstance from './main.js'
import { flatten } from 'flat'
import { QUERIES, QueryTypes } from './wordnik.js'

/** Defined at runtime from whatever the API returns, so not known ahead */
export type VariablesSchema = CompanionVariableValues

export const sanitiseVariableId = (id: string, substitute: '' | '.' | '-' | '_' = '_'): string =>
	id.replaceAll(/[^a-zA-Z0-9-_.]/gm, substitute)

/** Define and set a variable for every leaf of every query result held, prefixed with the query's key */
export function UpdateVariableDefinitions(self: WordnikInstance): void {
	const definitions: CompanionVariableDefinitions<VariablesSchema> = {}
	const values: CompanionVariableValues = {}
	for (const type of QueryTypes) {
		// A query that has not yet succeeded has no variables
		const flat = flatten<unknown, Record<string, CompanionVariableValue>>(self.data[type] ?? {})
		for (const [key, value] of Object.entries(flat)) {
			const variableId = `${type}_${sanitiseVariableId(key)}`
			definitions[variableId] = { name: `${QUERIES[type].label}: ${key}` }
			values[variableId] = value
		}
	}
	self.setVariableDefinitions(definitions)
	self.setVariableValues(values)
}
