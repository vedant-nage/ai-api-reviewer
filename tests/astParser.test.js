const {
  parseCodeToAst,
  stripAstMetadata,
  extractRelevantCodeBlocks
} = require('../src/services/astParser');

describe('AST Optimization & Modern Syntax Support', () => {
  test('should parse modern TypeScript, JSX, and ES syntax successfully', () => {
    const tsxCode = `
      import React, { useState } from 'react';
      interface Props {
        title: string;
      }
      export const Component: React.FC<Props> = ({ title }) => {
        const [count, setCount] = useState<number>(0);
        const optional = title?.toLowerCase() ?? 'default';
        return <div className="card">{optional} - {count}</div>;
      };
    `;

    const ast = parseCodeToAst(tsxCode);
    expect(ast).not.toBeNull();
    expect(ast.type).toBe('File');
  });

  test('should strip unnecessary AST metadata (locations, comments, raw tokens)', () => {
    const code = `
      // Sensitive Auth Comment
      const login = async (req: any, res: any) => {
        /* Inline Comment */
        const { user } = req.body;
        return res.json({ user });
      };
    `;

    const rawAst = parseCodeToAst(code);
    expect(rawAst.loc).toBeDefined();

    const stripped = stripAstMetadata(rawAst);

    // Verify metadata properties are completely removed
    expect(stripped.loc).toBeUndefined();
    expect(stripped.start).toBeUndefined();
    expect(stripped.end).toBeUndefined();
    expect(stripped.comments).toBeUndefined();
    expect(stripped.leadingComments).toBeUndefined();
    expect(stripped.trailingComments).toBeUndefined();
    expect(stripped.tokens).toBeUndefined();

    // Verify AST structure is preserved
    expect(stripped.type).toBe('File');
    expect(stripped.program).toBeDefined();
  });

  test('should extract relevant controller and database routes from code', () => {
    const controllerCode = `
      const express = require('express');
      const router = express.Router();
      const User = require('../models/User');

      router.get('/users/:id', async (req, res) => {
        const user = await User.findById(req.params.id);
        res.json(user);
      });

      function unusedHelper() {
        const x = 1 + 2;
        return x;
      }
    `;

    const extracted = extractRelevantCodeBlocks(controllerCode, 5000);
    expect(extracted).toContain('findById');
    expect(extracted).toContain('router.get');
  });
});
