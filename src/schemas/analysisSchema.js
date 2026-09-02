const { z } = require('zod');

/**
 * Zod schema defining individual issue findings from LLM code analysis.
 */
const IssueSchema = z.object({
  file: z.string().default(''),
  line: z.coerce.number().int().positive().default(1),
  severity: z.enum(['low', 'medium', 'high', 'critical']).catch('medium'),
  category: z.enum(['security', 'performance', 'style', 'bug']).catch('security'),
  description: z.string().min(1, 'Issue description is required'),
  suggestedFix: z.string().default('Review and remediate this issue.')
});

/**
 * Top-level Zod schema for structured LLM analysis response.
 */
const AnalysisResponseSchema = z.object({
  summary: z.string().default(''),
  score: z.coerce.number().min(0).max(100).default(100),
  issues: z.array(IssueSchema).default([])
});

module.exports = {
  IssueSchema,
  AnalysisResponseSchema
};
