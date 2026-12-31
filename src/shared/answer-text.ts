import type { AnswerChoice, AnswerChoices } from './answer-choices';
import { blood } from './blood.ts';

function formatChoices(options: AnswerChoice[], numbered: boolean) {
  const rows = options.map(({ label, description }) => {
    const name = label.trim();
    const detail = description?.trim() ?? '';
    return [name, name.toLowerCase() === detail.toLowerCase() ? '' : detail];
  });
  return blood.text('text_choices', JSON.stringify(rows), Number(numbered));
}

export function choiceAnswerText(options: AnswerChoice[]) {
  return formatChoices(options, false);
}

export function writtenAnswer(options: AnswerChoice[], text: string) {
  const chosen = `${choiceAnswerText(options)}\n`;
  return text.startsWith(chosen) ? text.slice(chosen.length).trim() : '';
}

export function questionWithChoices(question: string, choices: AnswerChoices) {
  return `${question}\n\n${formatChoices(choices.options, true)}`;
}

export function splitQuestion(text: string) {
  const whole = text.trim();
  const question = blood.text('text_question', whole);
  return question
    ? { lead: whole.slice(0, -question.length).trimEnd(), question }
    : { lead: '', question: whole };
}
