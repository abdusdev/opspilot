export const QUESTION_LIMIT = 500;

/** The question as it will be sent, or null if there is nothing to send. */
export function cleanQuestion(text: string): string | null {
  const question = text.trim().replace(/\s+/g, ' ');
  return question && question.length <= QUESTION_LIMIT ? question : null;
}
