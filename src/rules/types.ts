export type QuestionType = 'predict_output' | 'tap_bug' | 'pick_fix' | 'breaking_input' | 'review_ai';

export type Answer =
  | { kind: 'choice'; choiceId: string }
  | { kind: 'line'; line: number }
  | { kind: 'review'; verdict: 'approve' | 'request_changes'; reasonId?: string };

export type AnswerKey = Answer;

export const ANSWER_KIND: Record<QuestionType, Answer['kind']> = {
  predict_output: 'choice',
  pick_fix: 'choice',
  breaking_input: 'choice',
  tap_bug: 'line',
  review_ai: 'review',
};
