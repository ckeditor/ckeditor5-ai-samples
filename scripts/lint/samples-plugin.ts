type Node = { type: string; loc?: unknown; [key: string]: unknown };

type Context = {
  report(problem: { node: Node; message: string }): void;
};

const reportAll = (message: string) => (context: Context) => (node: Node) => context.report({ node, message });

const rule = (selectors: Record<string, (context: Context) => (node: Node) => void>) => ({
  create: (context: Context) => Object.fromEntries(Object.entries(selectors).map(([selector, handler]) => [selector, handler(context)])),
});

export default {
  meta: { name: 'samples' },
  rules: {
    'no-inline-style': rule({
      'MemberExpression[property.name=/^(style|cssText)$/]': reportAll(
        'Put the look in a .css file: the classes of shared/frontend/workspace.css, or the .css file of the sample (AGENTS.md: rule 7).',
      ),
      'CallExpression[callee.property.name="setAttribute"][arguments.0.value="style"]': reportAll(
        'Put the look in a .css file: the classes of shared/frontend/workspace.css, or the .css file of the sample (AGENTS.md: rule 7).',
      ),
    }),
    'no-clever-syntax': rule({
      'AssignmentExpression[operator=/^(\\?\\?|\\|\\||&&)=$/]': reportAll(
        'Write a plain `if` instead of a logical assignment (AGENTS.md: rule 1).',
      ),
      'FunctionDeclaration[generator=true], FunctionExpression[generator=true]': reportAll(
        'Samples use no generators. Return an array or a promise (AGENTS.md: rule 1).',
      ),
      TaggedTemplateExpression: reportAll('Samples use no tagged templates (AGENTS.md: rule 1).'),
    }),
  },
};
