export interface TemplateContext {
  readonly params: Record<string, string>;
  readonly query: Record<string, string>;
  readonly body: unknown;
  readonly headers: Record<string, string>;
}

export interface TemplateEnginePort {
  render(template: string, context: TemplateContext): string;
  renderHeaders(
    headers: Record<string, string>,
    context: TemplateContext,
  ): Record<string, string>;
}
