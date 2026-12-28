/**
 * Zod (v4) input and output schemas for the MCP tools. The SDK turns these into the JSON Schema
 * agents see in tools/list and validates tool input and `structuredContent` against them.
 */
import { z } from 'zod'
import { AXES } from '@/content/match'
import type { Limits } from '@/lib/env'

const SOURCE_KINDS = ['resume', 'profile', 'interview', 'note', 'correction'] as const
const PROVIDERS = ['anthropic', 'workers-ai'] as const
const VERDICTS = ['strong', 'promising', 'mixed', 'weak'] as const
const STATUSES = ['direct', 'partial', 'unknown', 'gap'] as const
const BANDS = ['strong', 'partial', 'low'] as const

// ── Inputs ───────────────────────────────────────────────────────────────────

export function askInput(limits: Pick<Limits, 'maxQuestionChars'>) {
  return {
    question: z
      .string()
      .trim()
      .min(1)
      .max(limits.maxQuestionChars)
      .describe('One question for Raj, e.g. "How do you decide whether a RAG change is safe to ship?"'),
    context: z
      .string()
      .trim()
      .max(2000)
      .optional()
      .describe('Optional framing, e.g. the role and company you are evaluating him for. Keep it short: role title plus key requirements.'),
  }
}

const step = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])

/** Strict, so a misspelled axis is an error the agent can fix rather than an answer quietly dropped. */
const teamStyle = z.strictObject(
  Object.fromEntries(AXES.map((a) => [a.id, step.optional().describe(`${a.label}: 1 = ${a.low}, 5 = ${a.high}.`)])),
)

export function fitInput(limits: Pick<Limits, 'maxJobDescriptionChars'>) {
  return {
    role_title: z.string().trim().min(1).max(200).describe('Role title, e.g. "Senior AI Engineer".'),
    job_description: z
      .string()
      .trim()
      .min(1)
      .max(limits.maxJobDescriptionChars)
      .describe('The full job description. Paste it as-is; requirements and responsibilities matter most.'),
    company: z.string().trim().max(200).optional().describe('Company name.'),
    culture_notes: z
      .string()
      .trim()
      .max(4000)
      .optional()
      .describe('Anything about the team or culture: values, pace, remote/office, how decisions get made.'),
    team_style: teamStyle
      .optional()
      .describe(
        'How the team works, 1 to 5 on each axis; neither end is better. Send only what you know: guesses make the match worse, not better. The match gets a culture score from four axes up.',
      ),
  }
}

export const resumeInput = {
  format: z.enum(['markdown', 'json']).default('markdown').describe('markdown (default) for reading, json for structured data.'),
}

export const evaluatePromptArgs = {
  role_title: z.string().describe('The role you are evaluating Raj for.'),
  job_description: z.string().optional().describe('The job description, if you have it.'),
  company: z.string().optional().describe('The hiring company.'),
}

// ── Outputs ──────────────────────────────────────────────────────────────────

export const mcpSourceSchema = z.object({
  n: z.number().int().describe('Citation number, as used in [n] markers.'),
  id: z.string(),
  kind: z.enum(SOURCE_KINDS),
  visibility: z.enum(['public', 'private']),
  title: z.string().describe('Citation label. For private interview answers this is the question only.'),
  topic: z.string().nullable(),
  section: z.string().nullable().describe('Resume section, public sources only.'),
  snippet: z.string().nullable().describe('Source text, public sources only. Private text never leaves the server.'),
  url: z.string().nullable().describe('Link to the exact line on the website, public sources only.'),
  cited: z.boolean().describe('Whether the answer cites this source.'),
})

export const askOutput = {
  answer: z.string().describe('First-person answer from the clone, with [n] citation markers.'),
  sources: z.array(mcpSourceSchema),
  cited: z.array(z.number().int()).describe('Source numbers the answer cites, in first-use order.'),
  guarded: z.boolean().describe('True if a safety guard cut the answer short.'),
  provider: z.enum(PROVIDERS),
  model: z.string(),
}

const fitDimensionSchema = z.object({
  score: z.number().min(1).max(5).describe('1 (poor) to 5 (excellent).'),
  summary: z.string(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  evidence: z.array(z.number().int()).describe('Source numbers backing this dimension.'),
})

export const fitOutput = {
  roleTitle: z.string(),
  company: z.string().nullable(),
  overall: z.object({ score: z.number().min(1).max(5), verdict: z.enum(VERDICTS), summary: z.string() }),
  technical: fitDimensionSchema,
  culture: fitDimensionSchema,
  match: z
    .object({
      overall: z.number().int().min(0).max(100).describe('Match percentage: 70% work and 30% culture, or work alone without a culture score.'),
      could: z.number().int().min(0).max(100).describe('What it becomes if every unknown requirement turns out to be met.'),
      work: z.number().int().min(0).max(100),
      culture: z.number().int().min(0).max(100).nullable().describe('From team_style. Null with fewer than four axes.'),
      axes: z.number().int().min(0).describe('How many team_style axes the culture score compares.'),
      band: z.enum(BANDS),
    })
    .nullable()
    .describe('Computed from `requirements`, not judged by the model. Null when the posting lists no requirements.'),
  requirements: z
    .array(
      z.object({
        text: z.string(),
        must: z.boolean().describe('A must-have counts double.'),
        status: z.enum(STATUSES).describe('direct: a source shows it. partial: related work. unknown: nothing either way. gap: a source shows he lacks it.'),
        evidence: z.array(z.number().int()),
        note: z.string(),
      }),
    )
    .describe('Each requirement in the posting, judged on its own.'),
  unknowns: z.array(z.string()).describe('Requirements with no evidence either way. Ask Raj.'),
  questionsForRaj: z.array(z.string()),
  sources: z.array(mcpSourceSchema),
  provider: z.enum(PROVIDERS),
  model: z.string(),
}

export const topicSchema = z.object({
  topic: z.string(),
  label: z.string(),
  blurb: z.string().nullable(),
  count: z.number().int().nullable().describe('Number of sources on the topic; null when coverage is unknown.'),
})

export const topicsOutput = {
  topics: z.array(topicSchema),
  source: z.enum(['live', 'static']).describe('live: counted from the knowledge base. static: the planned topic list, coverage unconfirmed.'),
  note: z.string(),
}

export const noteInput = {
  slug: z.string().trim().min(1).max(120).describe('The note’s slug, from list_notes.'),
}

export const notesOutput = {
  notes: z.array(z.object({ slug: z.string(), title: z.string(), kind: z.string(), date: z.string(), summary: z.string(), url: z.string() })),
}

export const profileOutput = {
  name: z.string(),
  role: z.string(),
  headline: z.string(),
  pitch: z.string(),
  location: z.string(),
  email: z.string(),
  links: z.array(z.object({ label: z.string(), href: z.string() })),
  summary: z.array(z.string()),
  currentRole: z.object({ company: z.string(), role: z.string(), period: z.string() }).nullable(),
  skills: z.array(z.object({ id: z.string(), label: z.string(), items: z.array(z.string()) })),
  topics: z.array(topicSchema),
  topicsSource: z.enum(['live', 'static']),
  howToReach: z.string(),
}

export type McpSource = z.infer<typeof mcpSourceSchema>
export type McpTopic = z.infer<typeof topicSchema>
