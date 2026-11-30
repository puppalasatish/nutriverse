import { describe, expect, it } from 'vitest';
import { data } from '../../test/fixtures.ts';
import { buildConcepts } from '../concepts.ts';
import { answerToMatches, buildSchema, buildSystemPrompt, parseLlmAnswer } from './llmPrompt.ts';

const concepts = buildConcepts(data);

describe('LLM prompt contract', () => {
  it('constrains the model to curated ids', () => {
    const schema = buildSchema(concepts);
    expect(schema.properties.topics.items.enum).toContain('better-sleep');
    expect(schema.properties.nutrients.items.enum).toContain('iron');
    expect(buildSystemPrompt(concepts)).toContain('better-sleep =');
  });

  it('parses chatty output and drops invented ids', () => {
    const raw = 'Sure! {"topics":["better-sleep","made-up","stress-mood","better-sleep"],"nutrients":["iron","unobtanium"],"urgent":false} Hope that helps';
    expect(parseLlmAnswer(raw, concepts)).toEqual({ topics: ['better-sleep', 'stress-mood'], nutrients: ['iron'], urgent: false });
  });

  it('returns null for non-JSON output', () => {
    expect(parseLlmAnswer('I think you need sleep', concepts)).toBeNull();
  });

  it('maps answers to ranked matches with decreasing confidence', () => {
    const matches = answerToMatches({ topics: ['better-sleep', 'stress-mood'], nutrients: [], urgent: false }, concepts, 'llm');
    expect(matches.map((x) => x.id)).toEqual(['better-sleep', 'stress-mood']);
    expect(matches[0]!.score).toBeGreaterThan(matches[1]!.score);
  });
});
