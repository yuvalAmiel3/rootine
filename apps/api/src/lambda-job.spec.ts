import { scheduledJobName } from './lambda-job';

describe('scheduledJobName', () => {
  it('reads the job from a scheduler event', () => {
    expect(scheduledJobName({ job: 'demo-reset' })).toBe('demo-reset');
  });

  it('is null for a Function URL request, even one that smuggles a job into its body', () => {
    const httpEvent = {
      version: '2.0',
      rawPath: '/api/plants',
      headers: { 'x-origin-verify': 's3cret' },
      requestContext: { http: { method: 'POST' } },
      body: '{"job":"demo-reset"}',
    };
    expect(scheduledJobName(httpEvent)).toBeNull();
    expect(scheduledJobName({ ...httpEvent, job: 'demo-reset' })).toBeNull();
  });

  it('is null for events without a usable job', () => {
    expect(scheduledJobName({})).toBeNull();
    expect(scheduledJobName({ job: '' })).toBeNull();
    expect(scheduledJobName({ job: 42 })).toBeNull();
    expect(scheduledJobName(null)).toBeNull();
    expect(scheduledJobName('demo-reset')).toBeNull();
  });
});
