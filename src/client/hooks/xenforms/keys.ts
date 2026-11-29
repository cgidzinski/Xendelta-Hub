// XenForms query keys. Everything sits under ["xenforms"]; a form's key is a prefix of its responses and summary, so
// invalidating a form refreshes what hangs off it.
export const xenformsKeys = {
  all: ["xenforms"] as const,
  list: () => [...xenformsKeys.all, "list"] as const,
  form: (id: string) => [...xenformsKeys.all, "form", id] as const,
  responses: (id: string) => [...xenformsKeys.form(id), "responses"] as const,
  summary: (id: string) => [...xenformsKeys.form(id), "summary"] as const,
  publicForm: (token: string) => [...xenformsKeys.all, "public", token] as const,
  publicSummary: (token: string) => [...xenformsKeys.publicForm(token), "summary"] as const,
  ownResponse: (token: string, responseId: string) =>
    [...xenformsKeys.publicForm(token), "response", responseId] as const,
  /** The same, read through one private link; a prefix match on ownResponse refreshes it. */
  ownResponseWith: (token: string, responseId: string, editToken: string) =>
    [...xenformsKeys.ownResponse(token, responseId), editToken] as const,
  sharedLink: (token: string) => [...xenformsKeys.all, "shared", token] as const,
};
