import type WordnikInstance from './main.js'

export type FeedbackSchema = Record<string, never>

export function UpdateFeedbacks(self: WordnikInstance): void {
	self.setFeedbackDefinitions({})
}
