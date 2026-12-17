import assert from 'node:assert/strict';
import test from 'node:test';
import { ChecklistChecker, CheckTools } from '../../check-service/checker.js';
import { CheckServiceClient } from '../src/check-service.js';

const checker = new ChecklistChecker();

test('ChecklistChecker returns the rule, verdict, severity, and outside source', () => {
  const result = checker.check('payment-terms', 'The Customer shall pay each undisputed invoice within ninety (90) days of receipt.');

  assert.equal(result.checkId, 'payment-terms');
  assert.equal(result.verdict, 'deviation');
  assert.equal(result.severity, 'red');
  assert.equal(result.rule.id, '4.2');
  assert.equal(result.sources.length, 1);
  assert.match(result.sources[0].title, /^Directive 2011\/7\/EU/);
  assert.match(result.sources[0].url, /^https:\/\/eur-lex\.europa\.eu\//);
  assert.match(result.sources[0].quote, /period for payment/);
});

test('ChecklistChecker scores severity from the thresholds of the checklist', () => {
  const score = (checkId: string, text: string) => {
    const { verdict, severity } = checker.check(checkId, text);

    return `${verdict} ${severity}`;
  };

  assert.equal(score('payment-terms', 'within thirty (30) days'), 'aligned green');
  assert.equal(score('payment-terms', 'within forty-five (45) days'), 'deviation yellow');
  assert.equal(score('liability-cap', 'the Fees paid in the one (1) month preceding the claim'), 'deviation red');
  assert.equal(score('liability-cap', 'the Fees paid in the twelve (12) months preceding the claim'), 'aligned green');
  assert.equal(score('governing-law', 'governed by the laws of England and Wales'), 'aligned green');
  assert.equal(score('governing-law', 'governed by the laws of Ireland'), 'deviation yellow');
  assert.equal(score('payment-terms', 'The Customer pays on time.'), 'deviation yellow');
  assert.equal(score('breach-notification', ''), 'missing red');
  assert.throws(() => checker.check('unknown', ''), /no check "unknown"/);
});

test('CheckTools exposes runCheck and handles valid, empty, and invalid calls', async () => {
  const tools = new CheckTools(checker);

  assert.deepEqual(
    tools.tools.map(definition => definition.name),
    ['runCheck'],
  );

  const deviation = await tools.call('runCheck', {
    checkId: 'payment-terms',
    sectionText: 'within ninety (90) days',
  });
  const parsed = CheckServiceClient.parseResult(deviation);

  assert.equal(parsed?.verdict, 'deviation');
  assert.equal(parsed?.severity, 'red');

  const missing = await tools.call('runCheck', {
    checkId: 'breach-notification',
    sectionText: '',
  });
  const parsedMissing = CheckServiceClient.parseResult(missing);

  assert.equal(parsedMissing?.verdict, 'missing');
  assert.equal(parsedMissing?.severity, 'red');

  const unknownCheck = await tools.call('runCheck', { checkId: 'unknown', sectionText: '' });

  assert.equal(unknownCheck.isError, true);
  assert.equal(CheckServiceClient.parseResult(unknownCheck), null);

  const unknownTool = await tools.call('otherTool', {});

  assert.equal(unknownTool.isError, true);
});
