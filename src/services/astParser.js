const parser = require('@babel/parser');
const _traverse = require('@babel/traverse');
const traverse = _traverse.default || _traverse;

/**
 * Standard Babel parser configuration supporting modern JS/TS/JSX syntaxes.
 */
const BABEL_PARSER_PLUGINS = [
  'jsx',
  'typescript',
  'classProperties',
  'classPrivateProperties',
  'classPrivateMethods',
  'decorators-legacy',
  'asyncGenerators',
  'dynamicImport',
  'exportDefaultFrom',
  'nullishCoalescingOperator',
  'optionalChaining',
  'objectRestSpread',
  'topLevelAwait',
  'importMeta',
  'numericSeparator'
];

/**
 * Strips unnecessary AST metadata (locations, comments, raw tokens, extra)
 * to minimize token footprint before constructing LLM payloads.
 *
 * @param {Object} node - Babel AST Node
 * @returns {Object} Cleaned AST without metadata
 */
function stripAstMetadata(node) {
  if (!node || typeof node !== 'object') {
    return node;
  }

  if (Array.isArray(node)) {
    return node.map(stripAstMetadata).filter(item => item !== undefined && item !== null);
  }

  const cleaned = {};
  const metadataKeys = new Set([
    'loc',
    'start',
    'end',
    'range',
    'comments',
    'leadingComments',
    'trailingComments',
    'innerComments',
    'extra',
    'tokens',
    'raw',
    'directives'
  ]);

  for (const [key, value] of Object.entries(node)) {
    if (metadataKeys.has(key)) {
      continue;
    }

    if (value === null || value === undefined) {
      continue;
    }

    // Skip empty arrays and empty objects that do not convey semantics
    if (Array.isArray(value) && value.length === 0) {
      continue;
    }

    cleaned[key] = stripAstMetadata(value);
  }

  return cleaned;
}

/**
 * Safe parse wrapper using full modern JavaScript, TypeScript, and JSX plugins.
 *
 * @param {string} fileContent
 * @returns {Object|null}
 */
function parseCodeToAst(fileContent) {
  if (!fileContent || typeof fileContent !== 'string') {
    return null;
  }

  try {
    return parser.parse(fileContent, {
      sourceType: 'unambiguous',
      errorRecovery: true,
      plugins: BABEL_PARSER_PLUGINS
    });
  } catch (_err) {
    return null;
  }
}

const ROUTE_AND_DB_METHODS = new Set([
  'get', 'post', 'put', 'delete', 'patch', 'use', 'all', 'route',
  'find', 'findOne', 'findById', 'findByIdAndUpdate', 'findOneAndUpdate',
  'updateOne', 'updateMany', 'deleteOne', 'deleteMany', 'aggregate',
  'query', 'exec', 'save', 'create', 'insertMany', 'bulkWrite'
]);

const DANGEROUS_CALLS = new Set([
  'eval', 'Function', 'exec', 'execSync', 'spawn', 'spawnSync',
  'fork', 'pbkdf2', 'createCipheriv', 'createHmac', 'readFile', 'writeFile'
]);

/**
 * Extracts security-critical code blocks (routes, database calls, controllers, dangerous calls)
 * to ensure high-signal analysis while staying within token budgets.
 *
 * @param {string} fileContent
 * @param {number} maxCharLimit
 * @returns {string}
 */
function extractRelevantCodeBlocks(fileContent, maxCharLimit = 9000) {
  if (!fileContent || typeof fileContent !== 'string') {
    return '';
  }

  // If file is within reasonable size, preserve entire file for maximum context
  if (fileContent.length <= maxCharLimit) {
    return fileContent;
  }

  const ast = parseCodeToAst(fileContent);
  if (!ast) {
    return fileContent.slice(0, maxCharLimit);
  }

  const relevantSnippets = [];
  const visitedRanges = [];

  const isAlreadyEnclosed = (start, end) => {
    return visitedRanges.some(([s, e]) => start >= s && end <= e);
  };

  const addSnippet = (start, end) => {
    if (start != null && end != null && !isAlreadyEnclosed(start, end)) {
      visitedRanges.push([start, end]);
      relevantSnippets.push(fileContent.substring(start, end));
      return true;
    }
    return false;
  };

  try {
    traverse(ast, {
      CallExpression(path) {
        const callee = path.node.callee;
        let isRelevant = false;

        if (callee.type === 'MemberExpression' && callee.property && callee.property.name) {
          if (ROUTE_AND_DB_METHODS.has(callee.property.name)) {
            isRelevant = true;
          }
        } else if (callee.type === 'Identifier' && DANGEROUS_CALLS.has(callee.name)) {
          isRelevant = true;
        }

        if (isRelevant) {
          if (addSnippet(path.node.start, path.node.end)) {
            path.skip();
          }
        }
      },
      FunctionDeclaration(path) {
        if (addSnippet(path.node.start, path.node.end)) {
          path.skip();
        }
      },
      VariableDeclaration(path) {
        const isController = path.node.declarations.some(d =>
          d.id && /controller|handler|service|auth|login|register|user|api|scan|webhook|security|token|secret/i.test(d.id.name)
        );
        if (isController) {
          if (addSnippet(path.node.start, path.node.end)) {
            path.skip();
          }
        }
      },
      AssignmentExpression(path) {
        const left = path.node.left;
        if (left && left.type === 'MemberExpression' && left.property) {
          if (addSnippet(path.node.start, path.node.end)) {
            path.skip();
          }
        }
      },
      ClassMethod(path) {
        if (addSnippet(path.node.start, path.node.end)) {
          path.skip();
        }
      }
    });

    const combined = relevantSnippets.join('\n\n');
    return combined.length > 0
      ? (combined.length > maxCharLimit ? combined.slice(0, maxCharLimit) : combined)
      : fileContent.slice(0, maxCharLimit);
  } catch (_err) {
    return fileContent.slice(0, maxCharLimit);
  }
}

module.exports = {
  BABEL_PARSER_PLUGINS,
  stripAstMetadata,
  parseCodeToAst,
  extractRelevantCodeBlocks
};