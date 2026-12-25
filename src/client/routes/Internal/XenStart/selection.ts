/** What was clicked in edit mode, and so whose settings the sidebar shows. */
export interface Selection {
  /** A widget's id. */
  id: string;
  /** One of its links, when it is a group of them. */
  link?: string;
  /** Or the empty box a link is being added to. */
  addingLink?: number;
}
