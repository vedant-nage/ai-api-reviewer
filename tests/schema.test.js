const { AnalysisResponseSchema, IssueSchema } = require('../src/schemas/analysisSchema');
const { parseAndValidateResponse } = require('../src/services/groqService');

describe('Zod Schema & Structured Groq LLM Response Validation', () => {
  test('should validate valid structured response', () => {
    const validPayload = {
      summary: 'Found SQL Injection vulnerability in authentication handler.',
      score: 45,
      issues: [
        {
          file: 'src/controllers/auth.js',
          line: 23,
          severity: 'critical',
          category: 'security',
          description: 'Unsanitized user input passed directly to database query.',
          suggestedFix: 'Use parameterized queries or ORM sanitization.'
        }
      ]
    };

    const result = AnalysisResponseSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
    expect(result.data.score).toBe(45);
    expect(result.data.issues.length).toBe(1);
    expect(result.data.issues[0].severity).toBe('critical');
  });

  test('should normalize invalid enum values safely', () => {
    const invalidPayload = {
      summary: 'Analysis summary',
      score: 80,
      issues: [
        {
          file: 'src/server.js',
          line: 12,
          severity: 'UNKNOWN_SEVERITY',
          category: 'UNKNOWN_CATEGORY',
          description: 'Missing security headers'
        }
      ]
    };

    const parsed = parseAndValidateResponse(JSON.stringify(invalidPayload), 'src/server.js');
    expect(parsed.score).toBe(80);
    expect(parsed.issues.length).toBe(1);
    expect(parsed.issues[0].severity).toBe('medium');
    expect(parsed.issues[0].category).toBe('security');
  });

  test('should parse JSON wrapped in markdown code fences and think tags', () => {
    const rawMarkdown = `
      <think>
      Analyzing file for IDOR vulnerabilities...
      Found broken access control in dashboardController.js
      </think>
      \`\`\`json
      {
        "summary": "Detected IDOR vulnerability.",
        "score": 60,
        "issues": [
          {
            "file": "src/controllers/dashboard.js",
            "line": 45,
            "severity": "high",
            "category": "security",
            "description": "Missing tenant ownership check.",
            "suggestedFix": "Verify user orgId."
          }
        ]
      }
      \`\`\`
    `;

    const parsed = parseAndValidateResponse(rawMarkdown, 'src/controllers/dashboard.js');
    expect(parsed.score).toBe(60);
    expect(parsed.issues.length).toBe(1);
    expect(parsed.issues[0].severity).toBe('high');
  });
});
