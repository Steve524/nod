import type { AnswerChoice, AnswerChoices } from './answer-choices';
import { blood } from './blood.ts';

function formatChoices(options: AnswerChoice[], numbered: boolean) {
  const rows = options.map(({ label, description }) => {
    const name = label.trim();
    const detail = description?.trim() ?? '';
    return [name, name.toLowerCase() === detail.toLowerCase() ? '' : detail];
  });
  if (import.meta.env?.SSR === false)
    return rows
      .map(
        ([name, detail], index) =>
          (numbered ? String(index + 1) + '. ' : '') + name + (detail ? ': ' + detail : ''),
      )
      .join('\n');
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
  if (import.meta.env?.SSR === false) {
    const question = whole
      .split(/\n[ \t]*\n/)
      .at(-1)!
      .trim();
    const lead = whole.slice(0, whole.length - question.length).trimEnd();
    return lead &&
      !question.includes('\n') &&
      /[?？؟][*_"'”’)\]]*$/.test(question) &&
      !/^(```|~~~|[-*+] |\d+[.)] |[|>#])/.test(question) &&
      (lead.match(/^[ \t]*(```|~~~)/gm)?.length ?? 0) % 2 === 0
      ? { lead, question }
      : { lead: '', question: whole };
  }
  const question = blood.text('text_question', whole);
  return question
    ? { lead: whole.slice(0, -question.length).trimEnd(), question }
    : { lead: '', question: whole };
}
