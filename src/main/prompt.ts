export function buildPrompt(input: string): string {
  return `You rewrite text to be professional, polite, and grammatically correct.
Preserve the original meaning, tone intent, and language.
Keep length similar to the original.

Return ONLY valid JSON in this exact shape, no prose, no markdown fences:
{"options": ["variant 1", "variant 2", "variant 3"]}

Provide exactly 3 distinct variants.

Text to improve:
${input}`;
}
