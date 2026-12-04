test("recognizes errors thrown by a Grok module loaded before a reload", () => {
  let errors: unknown[] = [];
  jest.isolateModules(() => {
    const { GrokApiError, GrokStructuredOutputError } = jest.requireActual<typeof import("../src/lib/grok/client")>("../src/lib/grok/client");
    const { GrokLimitError } = jest.requireActual<typeof import("../src/lib/grok/usage")>("../src/lib/grok/usage");
    errors = [
      new GrokLimitError("Local request quota reached."),
      new GrokApiError("xAI rate limit reached.", 429, 123),
      new GrokStructuredOutputError("Malformed output.", 502, "invalid_json"),
    ];
  });
  const { GrokApiError, GrokStructuredOutputError } = jest.requireActual<typeof import("../src/lib/grok/client")>("../src/lib/grok/client");
  const { GrokLimitError } = jest.requireActual<typeof import("../src/lib/grok/usage")>("../src/lib/grok/usage");
  expect(errors[0]).toBeInstanceOf(GrokLimitError);
  expect(errors[1]).toBeInstanceOf(GrokApiError);
  expect(errors[1]).not.toBeInstanceOf(GrokStructuredOutputError);
  expect(errors[2]).toBeInstanceOf(GrokStructuredOutputError);
  expect(errors[2]).toBeInstanceOf(GrokApiError);
});
