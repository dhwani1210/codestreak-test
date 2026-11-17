import type { Answer, AnswerKey } from '@/rules/types';

/**
 * Grades an answer against its key. Kinds must match. Choices and lines compare by id/number.
 * Reviews compare verdict; a `request_changes` key also requires the same reasonId
 * (an `approve` key ignores reasonId).
 */
export function isCorrect(key: AnswerKey, answer: Answer): boolean {
  if (key.kind !== answer.kind) {
    return false;
  }

  switch (key.kind) {
    case 'choice':
      return answer.kind === 'choice' && key.choiceId === answer.choiceId;
    case 'line':
      return answer.kind === 'line' && key.line === answer.line;
    case 'review': {
      if (answer.kind !== 'review' || key.verdict !== answer.verdict) {
        return false;
      }
      if (key.verdict === 'request_changes') {
        return key.reasonId === answer.reasonId;
      }
      return true;
    }
  }
}
