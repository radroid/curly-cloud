import { resumeAnchor } from '@/content/resume'
import type { RequirementStatus, Step } from '@/lib/match/score'

/**
 * Public data behind "How well do we match?": the ways of working a company is compared on, where
 * Raj places himself, and what each role he'd take usually asks for.
 */

export const AXES = [
  { id: 'pace', label: 'Pace', low: 'Steady', high: 'Sprinting' },
  { id: 'direction', label: 'Direction', low: 'Guided', high: 'Self-directed' },
  { id: 'disagreement', label: 'Disagreement', low: 'Harmony first', high: 'Open debate' },
  { id: 'communication', label: 'Communication', low: 'Talk it through', high: 'Write it down' },
  { id: 'customers', label: 'Customers', low: 'Behind the scenes', high: 'In the room' },
  { id: 'shipping', label: 'Shipping', low: 'Prove it first', high: 'Ship and learn' },
  { id: 'place', label: 'Place', low: 'Remote', high: 'In the office' },
  { id: 'ai-use', label: 'AI at work', low: 'By choice', high: 'Everywhere' },
] as const

export type AxisId = (typeof AXES)[number]['id']

/** Raj's ideal, chosen by him on 2026-12-27. Only he changes these. He hasn't answered pace yet. */
export const RAJ_WAYS: Partial<Record<AxisId, Step>> = {
  direction: 5,
  disagreement: 4,
  communication: 3,
  customers: 4,
  shipping: 4,
  place: 1,
  'ai-use': 4,
}

/** The ways of working Raj has answered. Nobody is asked about the others: they couldn't count. */
export const SCORED_AXES = AXES.filter((a) => RAJ_WAYS[a.id] !== undefined)

export interface RoleRequirement {
  text: string
  must: boolean
  status: RequirementStatus
  /** Anchors of the resume lines that back it. */
  evidence: string[]
  note?: string
}

export interface MatchRole {
  id: string
  title: string
  hint: string
  requirements: RoleRequirement[]
}

const exp = (role: string, line: string): string => resumeAnchor('exp', role, line)
const build = (id: string, line: string): string => resumeAnchor('build', id, line)

const NOT_SAID = 'My resume doesn’t say. Ask me.'

/** Typical requirements, not a real posting. Judged against the resume alone, so anyone can check them. */
export const MATCH_ROLES: MatchRole[] = [
  {
    id: 'fde',
    title: 'Forward deployed engineer',
    hint: 'Builds with the customer, in their systems',
    requirements: [
      { text: 'Builds alongside customers, on their problem', must: true, status: 'direct', evidence: [exp('create-club', 'beverage-agents'), exp('create-club', 'client-apps')] },
      { text: 'Ships LLM applications: agents, retrieval, tool use', must: true, status: 'direct', evidence: [exp('eddy', 'mcp'), build('regdocs', 'corpus')] },
      { text: 'Works across the stack in Python and TypeScript', must: true, status: 'direct', evidence: [exp('create-club', 'client-apps'), exp('eddy', 'services')] },
      { text: 'Scopes a vague problem and says what it will cost', must: true, status: 'direct', evidence: [exp('create-club', 'imap-mcp'), exp('pinhous', 'recs-poc')] },
      { text: 'Measures quality before release', must: true, status: 'direct', evidence: [build('regdocs', 'evals'), exp('eddy', 'rag')] },
      { text: 'Rolls out inside large enterprises', must: true, status: 'partial', evidence: [exp('create-club', 'beverage-agents')], note: 'One global client, reached through a consultancy.' },
      { text: 'Connects CRMs and internal data', must: false, status: 'direct', evidence: [exp('aro', 'etl')] },
      { text: 'Travels to customer sites', must: false, status: 'unknown', evidence: [], note: NOT_SAID },
      { text: 'Trains customer teams', must: false, status: 'unknown', evidence: [], note: NOT_SAID },
    ],
  },
  {
    id: 'ai-engineer',
    title: 'AI engineer',
    hint: 'Retrieval, agents, evals and guardrails',
    requirements: [
      { text: 'Builds retrieval that holds up: chunking, search, reranking', must: true, status: 'direct', evidence: [build('regdocs', 'pipeline'), build('jobsearch', 'pipeline')] },
      { text: 'Builds agents and tools on LLM APIs', must: true, status: 'direct', evidence: [exp('eddy', 'mcp'), exp('create-club', 'beverage-agents')] },
      { text: 'Runs evals and acts on them', must: true, status: 'direct', evidence: [build('regdocs', 'evals'), exp('eddy', 'rag')] },
      { text: 'Adds guardrails and handles private data', must: true, status: 'direct', evidence: [build('regdocs', 'guardrails')] },
      { text: 'Fine-tunes or trains models', must: true, status: 'unknown', evidence: [], note: 'Nothing on my resume about this.' },
      { text: 'Serves models at large scale', must: false, status: 'unknown', evidence: [], note: 'Nothing on my resume about this.' },
      { text: 'Works in Python', must: false, status: 'direct', evidence: [exp('eddy', 'services'), build('jobsearch', 'vectors')] },
    ],
  },
  {
    id: 'product-engineer',
    title: 'Product engineer',
    hint: 'Owns a feature from idea to adoption',
    requirements: [
      { text: 'Owns a product end to end', must: true, status: 'direct', evidence: [exp('eddy', 'tracker'), resumeAnchor('community', 'open-invite', 'platform')] },
      { text: 'Builds in React, Next.js and TypeScript', must: true, status: 'direct', evidence: [exp('create-club', 'client-apps'), exp('eddy', 'tracker')] },
      { text: 'Drops an idea when the numbers say so', must: true, status: 'direct', evidence: [exp('pinhous', 'recs-poc')] },
      { text: 'Talks to users every week', must: true, status: 'partial', evidence: [exp('eddy', 'tracker')], note: 'Wide adoption across teams, but no weekly habit on record.' },
      { text: 'Runs A/B tests', must: false, status: 'unknown', evidence: [], note: NOT_SAID },
      { text: 'Has a designer’s eye', must: false, status: 'partial', evidence: [resumeAnchor('community', 'open-invite', 'platform')], note: 'Built the whole interface, with no formal design background.' },
    ],
  },
  {
    id: 'software-developer',
    title: 'Software developer',
    hint: 'Services, data and cloud',
    requirements: [
      { text: 'Builds and runs backend services', must: true, status: 'direct', evidence: [exp('eddy', 'services'), exp('aro', 'etl')] },
      { text: 'Automates cloud deployments', must: true, status: 'direct', evidence: [exp('pinhous', 'cicd')] },
      { text: 'Works with SQL databases', must: true, status: 'direct', evidence: [exp('eddy', 'tracker'), exp('create-club', 'client-apps')] },
      { text: 'Reviews code and mentors', must: true, status: 'direct', evidence: [exp('pinhous', 'team'), exp('eddy', 'claude-code')] },
      { text: 'Designs distributed systems', must: true, status: 'partial', evidence: [exp('pinhous', 'kafka'), exp('eddy', 'services')], note: 'Event-driven work, not at very large scale.' },
      { text: 'Has a computer science degree', must: false, status: 'gap', evidence: [resumeAnchor('education')], note: 'My degree is in mechanical (nuclear) engineering, plus a graduate certificate in AI.' },
      { text: 'Fixes the causes of incidents', must: false, status: 'direct', evidence: [exp('aro', 'docs')] },
    ],
  },
]

/** What a link to a resume line says, where the line's own title is too long for a phone. */
export const LINE_LABELS: Record<string, string> = {
  [exp('eddy', 'rag')]: 'Eddy: document search',
  [exp('eddy', 'tracker')]: 'Eddy: work tracker',
  [exp('eddy', 'mcp')]: 'Eddy: MCP server and agent',
  [exp('eddy', 'services')]: 'Eddy: device data',
  [exp('eddy', 'claude-code')]: 'Eddy: review guidelines',
  [exp('create-club', 'beverage-agents')]: 'Create Club: agents',
  [exp('create-club', 'imap-mcp')]: 'Mail prototype',
  [exp('create-club', 'client-apps')]: 'Create Club: client apps',
  [exp('pinhous', 'team')]: 'Pinhous: led the team',
  [exp('pinhous', 'kafka')]: 'Pinhous: Kafka',
  [exp('pinhous', 'cicd')]: 'Pinhous: deploys',
  [exp('pinhous', 'recs-poc')]: 'Pinhous: said no to a feature',
  [exp('aro', 'automation')]: 'ARO: document automation',
  [exp('aro', 'etl')]: 'ARO: CRM integrations',
  [exp('aro', 'docs')]: 'ARO: fewer repeat incidents',
  [exp('duit', 'signals')]: 'Duit: market signals',
  [exp('duit', 'pipelines')]: 'Duit: data pipelines',
  [resumeAnchor('community', 'open-invite', 'platform')]: 'Open Invite: platform',
  [resumeAnchor('community', 'open-invite', 'ops')]: 'Open Invite: operations',
  [build('regdocs', 'corpus')]: 'Regulatory assistant',
  [build('regdocs', 'pipeline')]: 'Regulatory assistant: retrieval',
  [build('regdocs', 'evals')]: 'Regulatory assistant: evals',
  [build('regdocs', 'guardrails')]: 'Regulatory assistant: guardrails',
  [build('jobsearch', 'vectors')]: 'Job search: vectors',
  [build('jobsearch', 'pipeline')]: 'Job search: ranking',
  [resumeAnchor('education')]: 'Education',
}
