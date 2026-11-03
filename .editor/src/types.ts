export type PageSummary = {
  slug: string;
  title: string;
  published: boolean;
  updatedAt: string | null;
  ogImage?: string | null;
};

export type LoadedPage = PageSummary & { content: string };
