const crypto = require('crypto');
const { verifyGitHubSignature } = require('../src/controllers/webhookController');

describe('GitHub Webhook HMAC SHA-256 Verification', () => {
  const secret = 'test_webhook_secret_key_12345';

  test('should accept valid HMAC SHA-256 signature', () => {
    const payload = JSON.stringify({
      action: 'opened',
      repository: { name: 'test-repo', owner: { login: 'octocat' } },
      number: 42
    });

    const signature = crypto
      .createHmac('sha256', secret)
      .update(Buffer.from(payload))
      .digest('hex');

    const req = {
      headers: {
        'x-hub-signature-256': `sha256=${signature}`
      },
      rawBody: Buffer.from(payload)
    };

    const isValid = verifyGitHubSignature(req, secret);
    expect(isValid).toBe(true);
  });

  test('should reject invalid or forged HMAC signature', () => {
    const payload = JSON.stringify({
      action: 'opened',
      repository: { name: 'malicious-repo', owner: { login: 'attacker' } }
    });

    const req = {
      headers: {
        'x-hub-signature-256': 'sha256=invalid_signature_hex_digest_value_here'
      },
      rawBody: Buffer.from(payload)
    };

    const isValid = verifyGitHubSignature(req, secret);
    expect(isValid).toBe(false);
  });

  test('should reject request missing x-hub-signature-256 header', () => {
    const req = {
      headers: {},
      rawBody: Buffer.from('{}')
    };

    const isValid = verifyGitHubSignature(req, secret);
    expect(isValid).toBe(false);
  });
});
