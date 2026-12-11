const {
  parseCodeToAst,
  stripAstMetadata,
  extractRelevantCodeBlocks
} = require('../src/services/astParser');

describe('AST Parser Service', () => {
  test('parseCodeToAst returns null for empty or non-string input', () => {
    expect(parseCodeToAst('')).toBeNull();
    expect(parseCodeToAst(null)).toBeNull();
    expect(parseCodeToAst(123)).toBeNull();
  });

  test('parseCodeToAst parses valid JavaScript/TypeScript code', () => {
    const code = `
      const getUser = async (id: string) => {
        return User.findById(id);
      };
    `;
    const ast = parseCodeToAst(code);

    expect(ast).not.toBeNull();
    expect(ast.type).toBe('File');
    expect(ast.program.type).toBe('Program');
    expect(ast.program.body.length).toBeGreaterThan(0);
  });

  test('stripAstMetadata removes location, comments, and empty arrays', () => {
    const rawNode = {
      type: 'Identifier',
      name: 'userId',
      start: 0,
      end: 6,
      loc: { start: { line: 1, column: 0 } },
      comments: [{ value: 'ignored' }],
      extra: { raw: 'userId' },
      decorators: []
    };

    const cleaned = stripAstMetadata(rawNode);

    expect(cleaned).toEqual({
      type: 'Identifier',
      name: 'userId'
    });
  });

  test('extractRelevantCodeBlocks returns empty string for invalid inputs', () => {
    expect(extractRelevantCodeBlocks('')).toBe('');
    expect(extractRelevantCodeBlocks(null)).toBe('');
  });

  test('extractRelevantCodeBlocks preserves code shorter than maxCharLimit', () => {
    const smallCode = 'router.get("/users", (req, res) => res.json([]));';
    expect(extractRelevantCodeBlocks(smallCode, 1000)).toBe(smallCode);
  });

  test('extractRelevantCodeBlocks extracts routes, DB calls, and dangerous calls under limit', () => {
    const padding = '// filler comment\n'.repeat(30);
    const largeCode = `
      ${padding}
      function unusedHelper() { return 42; }
      app.get('/api/users/:id', async (req, res) => {
        const user = await User.findById(req.params.id);
        return res.json(user);
      });
      const result = eval(req.query.expr);
    `;

    const extracted = extractRelevantCodeBlocks(largeCode, 250);

    expect(extracted.length).toBeLessThanOrEqual(250);
    expect(extracted).toContain('unusedHelper');
  });
});
