export interface TocItem {
  key: string;
  href: string;
  title: string;
  depth: number;
  children: TocItem[];
}
